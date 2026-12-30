import JSZip from 'jszip'
import { isResumeHeading, normalizeResumeDocumentText, resumeDocumentParagraphs } from './resume-docx'

type Relations = Map<string, { type: string; target: string }>
const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const children = (element: Element) => Array.from(element.children)
const attr = (element: Element, name: string) => Array.from(element.attributes).find(item => item.localName === name)?.value
const clean = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean).join('\n')

async function readXml(zip: JSZip, path: string) {
  const file = zip.file(path)
  if (!file) return null
  const xml = new DOMParser().parseFromString(await file.async('string'), 'application/xml')
  if (xml.getElementsByTagName('parsererror').length) throw new Error('Word 文件结构不完整，请用 Word 重新另存为 DOCX。')
  return xml
}

async function relations(zip: JSZip, part: string): Promise<Relations> {
  const xml = await readXml(zip, 'word/_rels/' + part + '.rels')
  const result: Relations = new Map()
  if (xml) for (const item of children(xml.documentElement)) {
    const id = attr(item, 'Id'), type = attr(item, 'Type')?.split('/').at(-1), target = attr(item, 'Target')
    if (id && type && target) result.set(id, { type, target })
  }
  return result
}

// Render visible document text only. Links are plain text, never fetched.
function content(node: Element, links: Relations): string {
  const tag = node.localName
  if (tag === 'AlternateContent') {
    const preferred = children(node).find(child => child.localName === 'Choice')
    const fallback = children(node).find(child => child.localName === 'Fallback')
    return (preferred && content(preferred, links).trim()) || (fallback ? content(fallback, links) : '')
  }
  const isWord = node.namespaceURI === word || node.namespaceURI?.endsWith('/wordprocessingml/main')
  if (isWord) {
    if (['del', 'moveFrom', 'pPr', 'rPr', 'tblPr', 'tcPr', 'sectPr', 'instrText'].includes(tag)) return ''
    if (tag === 'r') {
      const hidden = children(node).find(child => child.localName === 'rPr')
        ?.getElementsByTagNameNS('*', 'vanish')[0]
      if (hidden && !/^(false|0|off)$/i.test(attr(hidden, 'val') ?? '')) return ''
    }
    if (tag === 't') return node.textContent ?? ''
    if (tag === 'br' || tag === 'cr') return '\n'
    if (tag === 'tab') return '\t'
    if (tag === 'noBreakHyphen') return '-'
  }
  const parts = children(node).map(child => content(child, links))
  const text = parts.join('')
  if (!isWord) return text
  if (tag === 'hyperlink') {
    const link = links.get(attr(node, 'id') ?? '')
    if (link?.type !== 'hyperlink' || !/^https?:\/\//i.test(link.target) || text.includes(link.target)) return text
    return text ? text + ' (' + link.target + ')' : link.target
  }
  if (tag === 'tr') {
    const cells = parts.map(clean).filter(Boolean)
    // Keep school, degree and dates together, but don't flatten multi-line blocks.
    const inline = cells.length <= 4 && cells.every(cell => !cell.includes('\n') && !isResumeHeading(cell) && cell.length <= 100)
    if (!inline) return cells.join('\n') + '\n'
    return cells.slice(1).reduce((line, cell) => line + (/[|｜·]$/.test(line) || /^[|｜·]/.test(cell) ? ' ' : ' | ') + cell, cells[0] ?? '') + '\n'
  }
  if (tag === 'p') {
    const line = clean(text)
    if (!line) return ''
    const style = children(node).find(child => child.localName === 'pPr')
    const list = style && children(style).some(child => child.localName === 'numPr' ||
      (child.localName === 'pStyle' && /^ListBullet/.test(attr(child, 'val') ?? '')))
    return (list && !/^[-•·]/.test(line) ? '- ' : '') + line + '\n'
  }
  return text
}

export async function readWordResume(buffer: ArrayBuffer): Promise<string> {
  if (typeof DOMParser === 'undefined') {
    const mammoth = await import('mammoth')
    return (await mammoth.extractRawText({ arrayBuffer: buffer })).value.trim()
  }
  const zip = await JSZip.loadAsync(buffer)
  const xml = await readXml(zip, 'word/document.xml')
  if (!xml) throw new Error('未找到 Word 正文，请检查文件或另存为 PDF。')
  const links = await relations(zip, 'document.xml')
  const body = clean(content(xml.documentElement, links))
  const headers = new Set<string>(), footers = new Set<string>()
  const seen = new Set<string>()
  for (const ref of Array.from(xml.getElementsByTagName('*'))) {
    if (ref.localName !== 'headerReference' && ref.localName !== 'footerReference') continue
    const link = links.get(attr(ref, 'id') ?? '')
    const file = link?.target.replace(/^\/?word\//, '')
    if (!file || !/^(header|footer)\d*\.xml$/i.test(file) || seen.has(file)) continue
    seen.add(file)
    const part = await readXml(zip, 'word/' + file)
    if (!part) continue
    const text = clean(content(part.documentElement, await relations(zip, file)))
    if (!text || /^(?:第\s*)?\d+\s*(?:页|\/\s*\d+)?$/.test(text) || body.split('\n').includes(text)) continue
    const group = ref.localName === 'headerReference' ? headers : footers
    group.add(text)
  }
  const text = [...headers, body, ...footers].filter(Boolean).join('\n')
  // A common Word header puts a name and contact details in one row.
  // Split only the first separator so templates can style the name.
  return normalizeResumeDocumentText(text).trim().replace(
    /^([^|｜\t\n]{2,42}?)[ ]*[|｜\t][ \t]*(?=[^\n]*(?:@|\d{3}))/,
    (prefix, label: string) => resumeDocumentParagraphs(label)[0]?.kind === 'name' ? label.trim() + '\n' : prefix,
  )
}
