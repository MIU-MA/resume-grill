'use client'

import { isResumeHeading } from './resume-docx'
import { getPdfJs } from './pdfjs'

export type ExtractedText = {
  text: string
  pageCount: number
  charCount: number
  pagesWithoutText?: number[]
}

export async function extractTextFromFile(file: File): Promise<ExtractedText> {
  const name = file.name.toLowerCase()
  if (!file.size) throw new Error('文件为空，请重新选择简历。')
  if (file.size > 10 * 1024 * 1024) throw new Error('简历文件不能超过 10 MB，请压缩后重新导入。')
  if (name.endsWith('.doc')) throw new Error('暂不支持旧版 .doc 格式，请用 Word 另存为 .docx 或导出为 PDF。')
  if (!/\.(pdf|docx|txt|md)$/.test(name)) throw new Error('请选择 PDF、DOCX、TXT 或 Markdown 格式的简历。')
  if (name.endsWith('.pdf')) return extractPdf(file)
  if (name.endsWith('.txt') || name.endsWith('.md')) {
    const text = await file.text()
    return { text, pageCount: 1, charCount: text.length }
  }
  if (name.endsWith('.docx')) {
    const { readWordResume } = await import('./read-word-resume')
    const text = await readWordResume(await file.arrayBuffer())
    if (!text) throw new Error('Word 中没有可读取的文字。如果简历是图片，请先识别文字，再粘贴到工作台。')
    return { text, pageCount: 1, charCount: text.length }
  }
  throw new Error('无法读取此简历文件，请重新选择。')
}

async function extractPdf(file: File): Promise<ExtractedText> {
  const pdfjsLib = await getPdfJs()
  const buffer = await file.arrayBuffer()
  const task = pdfjsLib.getDocument({
    data: buffer, cMapUrl: '/generated/cmaps/', cMapPacked: true,
    standardFontDataUrl: '/generated/standard_fonts/', wasmUrl: '/generated/wasm/',
  })
  try {
    const doc = await task.promise
    const parts: string[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      parts.push(reconstructPdfPage(content.items))
    }
    const text = parts.join('\n').trim()
    if (!text) throw new Error('PDF 中没有可读取的文字。请先识别扫描件中的文字，再粘贴或导入可复制文字的 PDF。')
    const pagesWithoutText = parts.flatMap((part, index) => part.trim() ? [] : [index + 1])
    return { text, pageCount: doc.numPages, charCount: text.length, ...(pagesWithoutText.length ? { pagesWithoutText } : {}) }
  } finally {
    await task.destroy().catch(() => {})
  }
}

type PositionedTextItem = {
  str: string
  width?: number
  height?: number
  transform?: number[]
}

type VisualLine = {
  text: string
  x: number
  y: number
  lastY: number
  height: number
  bullet: boolean
}

export function reconstructPdfPage(items: Array<PositionedTextItem | unknown>): string {
  const positioned = items.flatMap((item) => {
    if (!item || typeof item !== 'object' || !('str' in item) || typeof item.str !== 'string') return []
    const value = item as PositionedTextItem
    const transform = value.transform
    if (!transform || transform.length < 6 || !value.str.trim()) return []
    return [{
      str: value.str.trim(),
      x: transform[4] ?? 0,
      y: transform[5] ?? 0,
      width: value.width ?? 0,
      height: Math.abs(value.height ?? transform[3] ?? 10),
    }]
  }).sort((a, b) => Math.abs(a.y - b.y) > 2 ? b.y - a.y : a.x - b.x)

  const lines: typeof positioned[] = []
  for (const item of positioned) {
    const line = lines.find((candidate) => {
      const anchor = candidate[0]
      return anchor && Math.abs(anchor.y - item.y) <= Math.max(2, Math.min(anchor.height, item.height) * 0.35)
    })
    if (line) line.push(item)
    else lines.push([item])
  }

  const rows = lines.sort((a, b) => b[0].y - a[0].y).map(line => line.sort((a, b) => a.x - b.x))
  return readingOrder(rows).flatMap(column => mergeWrappedVisualLines(column.flatMap(splitVisualLine)))
    .map((line) => line.text)
    .filter(Boolean)
    .join('\n')
}

type Row = Array<{ str: string; x: number; y: number; width: number; height: number }>

// Require two independent sections. A date aligned at the far right of a job
// or a template with only section headings in its margin is still one column.
function readingOrder(rows: Row[]): Row[][] {
  const anchors: number[] = []
  for (const row of rows) for (const item of row) {
    if (isResumeHeading(item.str) && !anchors.some(x => Math.abs(x - item.x) < 12)) anchors.push(item.x)
  }
  const left = Math.min(...anchors)
  for (const x of anchors.sort((a, b) => a - b).slice(0, 12)) {
    if (x - left < 105) continue
    const boundary = x - 12
    const groups: Row[][] = []
    let a: Row[] = [], b: Row[] = [], band: Row[] = [], found = false
    const independent = (side: Row[]) => side.length >= 4 &&
      side.some(row => isResumeHeading(row.map(item => item.str).join(''))) &&
      side.filter(row => !isResumeHeading(row.map(item => item.str).join(''))).length >= 2
    const flush = () => {
      if (!a.length && !b.length) return
      const overlap = a.length && b.length && Math.min(a[0][0].y, b[0][0].y) -
        Math.max(a.at(-1)![0].y, b.at(-1)![0].y)
      if (overlap > 32 && independent(a) && independent(b)) {
        groups.push(a, b)
        found = true
      } else {
        groups.push(band)
      }
      a = []; b = []; band = []
    }
    for (const row of rows) {
      if (row.some(item => item.x < boundary && item.x + item.width > boundary)) {
        flush()
        groups.push([row])
        continue
      }
      band.push(row)
      const l = row.filter(item => item.x < boundary)
      const r = row.slice(l.length)
      if (l.length) a.push(l)
      if (r.length) b.push(r)
    }
    flush()
    if (found) return groups
  }
  return [rows]
}

function splitVisualLine(line: Array<{ str: string; x: number; y: number; width: number; height: number }>): VisualLine[] {
  const segments: VisualLine[] = []
  let current = ''
  let currentX = 0
  let currentY = 0
  let currentHeight = 10
  let previousEnd = 0
  let previousCharWidth = 6

  line.forEach((item, index) => {
    const charWidth = item.width > 0 ? item.width / Math.max(item.str.length, 1) : previousCharWidth
    const gap = index === 0 ? 0 : item.x - previousEnd
    // A margin heading and its body can share a baseline even in a narrow sidebar.
    const afterHeading = gap > Math.max(12, currentHeight) && isResumeHeading(current)
    if (index > 0 && (afterHeading || gap > Math.max(40, previousCharWidth * 7))) {
      pushVisualSegment(segments, current, currentX, currentY, currentHeight)
      current = item.str
      currentX = item.x
      currentY = item.y
      currentHeight = item.height
    } else {
      if (!current) {
        currentX = item.x
        currentY = item.y
        currentHeight = item.height
      }
      const separator = index > 0 && gap > Math.max(1.5, previousCharWidth * 0.45) ? ' ' : ''
      current += `${separator}${item.str}`
    }
    previousEnd = item.x + item.width
    previousCharWidth = charWidth
  })
  pushVisualSegment(segments, current, currentX, currentY, currentHeight)
  return segments
}

function pushVisualSegment(segments: VisualLine[], value: string, x: number, y: number, height: number) {
  const text = normalizeVisualBullet(value.trim())
  if (!text) return
  segments.push({ text, x, y, lastY: y, height, bullet: text.startsWith('- ') })
}

function normalizeVisualBullet(value: string): string {
  return value
    .replace(/^[•◦○▪■]\s*/, '- ')
    .replace(/^[oO]\s+(?=\S)/, '- ')
}

function mergeWrappedVisualLines(lines: VisualLine[]): VisualLine[] {
  const merged: VisualLine[] = []
  for (const line of lines) {
    const previous = merged.at(-1)
    if (previous && shouldMergeWrappedLine(previous, line)) {
      previous.text = joinWrappedText(previous.text, line.text)
      previous.lastY = line.y
      previous.height = Math.max(previous.height, line.height)
      continue
    }
    merged.push({ ...line })
  }
  return merged
}

const dateRange = /\b(?:19|20)\d{2}(?:[./年-]\d{1,2}月?)?\s*(?:[-–—~至]|to)\s*(?:(?:19|20)\d{2}(?:[./年-]\d{1,2}月?)?|至?今|present)$/i
const contactLine = /^(?:作品集|个人主页|个人网站|邮箱|电话|手机|portfolio|website|github|linkedin)(?:\s|[:：])|^(?:https?:\/\/|www\.)|^[^\s@]+@[^\s@]+/i

function shouldMergeWrappedLine(previous: VisualLine, current: VisualLine): boolean {
  const verticalGap = previous.lastY - current.y
  if (verticalGap <= 0.5 || verticalGap > Math.max(18, Math.max(previous.height, current.height) * 1.9)) return false
  if (current.bullet || isResumeHeading(current.text) || isResumeHeading(previous.text)) return false
  // Dated entries and contact lines often exceed the length of a short title.
  if (dateRange.test(previous.text) || dateRange.test(current.text) || contactLine.test(current.text)) return false

  if (!previous.bullet && previous.text.length <= 20 && !/[，,：:；;。.!！?？]$/.test(previous.text)) return false

  if (previous.bullet) {
    return current.x >= previous.x - 2 && current.x - previous.x <= 32
  }

  const previousLooksIncomplete = !/[。.!！?？；;：:]$/.test(previous.text)
  return previousLooksIncomplete && Math.abs(current.x - previous.x) <= 8
}

function joinWrappedText(previous: string, current: string): string {
  const left = previous.trimEnd()
  const right = current.trimStart()
  if (!left || !right) return `${left}${right}`
  const last = left.at(-1) ?? ''
  const first = right[0] ?? ''
  const needsSpace = /[A-Za-z0-9)]/.test(last) && /[A-Za-z0-9(]/.test(first)
    || /[\p{Script=Han}]/u.test(last) && /[A-Za-z0-9]/.test(first)
    || /[A-Za-z0-9]/.test(last) && /[\p{Script=Han}]/u.test(first)
  return `${left}${needsSpace ? ' ' : ''}${right}`
}
