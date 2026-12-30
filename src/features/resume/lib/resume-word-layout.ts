import type { ResumeStyle } from '@/domain/resume-style'
import { resumeEntries, resumeEntryColumns, resumeLayoutParagraphs, type ResumeEntry, type ResumeLayoutParagraph } from './resume-pdf-entries'
import { wordTextRuns } from './resume-word-links'
import { twips, wordTypography, type WordTemplate } from './resume-word-typography'

type Photo = { position: 'left' | 'right'; xml: string }
type Cell = { xml: string; left?: number; right?: number; top?: number; divider?: boolean }

const cellPadding = (top = 0, left = 0, right = 0) =>
  `<w:top w:w="${top}" w:type="dxa"/><w:left w:w="${left}" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="${right}" w:type="dxa"/>`

// A fixed grid sets horizontal geometry only. Word can wrap and paginate every
// paragraph, including long projects in the right-hand cell of the sidebar.
function table(widths: number[], rows: Cell[][], keepRow = false) {
  const width = widths.reduce((sum, value) => sum + value, 0)
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(side => `<w:${side} w:val="nil"/>`).join('')
  const grid = widths.map(value => `<w:gridCol w:w="${value}"/>`).join('')
  const content = rows.map(row => {
    const cells = row.map(({ xml, left, right, top, divider }, index) => {
      const border = divider ? '<w:tcBorders><w:right w:val="single" w:sz="4" w:color="CFCBC4"/></w:tcBorders>' : ''
      return `<w:tc><w:tcPr><w:tcW w:w="${widths[index]}" w:type="dxa"/>${border}` +
        `<w:tcMar>${cellPadding(top, left, right)}</w:tcMar><w:vAlign w:val="top"/></w:tcPr>${xml || '<w:p/>'}</w:tc>`
    }).join('')
    return `<w:tr>${keepRow ? '<w:trPr><w:cantSplit/></w:trPr>' : ''}${cells}</w:tr>`
  }).join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:jc w:val="left"/><w:tblBorders>${borders}</w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar>${cellPadding()}</w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${content}</w:tbl>`
}

function photoHeader(photo: Photo, width: number, header: string) {
  const photoCell = { xml: '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>' +
    `<w:jc w:val="${photo.position}"/></w:pPr>${photo.xml}</w:p>` }
  if (!header) return table([width], [[photoCell]])
  const slot = twips(80)
  const cells = [photoCell, { xml: header }]
  const widths = [slot, width - slot]
  if (photo.position === 'right') { cells.reverse(); widths.reverse() }
  return table(widths, [cells])
}

export function renderWordLayout(text: string, template: WordTemplate, style: ResumeStyle, photo?: Photo, links = new Map<string, string>()) {
  const { styles, designed, space, fontScale } = wordTypography(template, style)
  const width = 11906 - 2 * twips(style.margin)
  const paragraphs = resumeLayoutParagraphs(text)
  const entries = designed ? resumeEntries(paragraphs) : new Map<number, ResumeEntry>()
  const firstHeading = paragraphs.findIndex(item => item.kind === 'heading')
  const p = (value: string, id: string) =>
    `<w:p><w:pPr><w:pStyle w:val="${id}"/></w:pPr>${wordTextRuns(value, links)}</w:p>`

  function entryRow(entry: ResumeEntry) {
    const dateLeft = template === 'typst'
    const dateWidth = entry.date ? twips((dateLeft ? 116 : 132) * fontScale) : 0
    const gap = twips(space(14))
    const available = width - dateWidth - (entry.date ? gap : 0)
    // A Word cell boundary replaces the inline separator. Keep punctuation
    // within the cell, including separators in a combined school/degree title.
    const cellLabel = (value: string) => value.replace(/(?:\s+[|｜·])?\s+$/, '')
    const title = entry.title.end === entry.date?.start
      ? { ...entry.title, text: cellLabel(entry.title.text) } : entry.title
    const parts = template === 'meowth' ? resumeEntryColumns(title) : [title]
    const columns = available - gap * (parts.length - 1) >= twips(style.fontSize * 6) * parts.length ? parts : [title]
    const cellWidth = Math.floor((available - gap * (columns.length - 1)) / columns.length)
    const widths = columns.map((_, index) => index < columns.length - 1 ? cellWidth + gap : available - index * (cellWidth + gap))
    const cells: Cell[] = columns.map((part, index) => ({
      xml: p(index < columns.length - 1 ? cellLabel(part.text) : part.text, index ? 'EntryDetail' : 'EntryTitle'),
      right: index < columns.length - 1 ? gap : 0,
    }))
    if (entry.role) cells[0].xml += p(entry.role.text, 'EntryRole')
    if (entry.date) {
      const date = { xml: p(entry.date.text, 'EntryDate'), left: dateLeft ? 0 : gap, right: dateLeft ? gap : 0 }
      if (dateLeft) { widths.unshift(dateWidth + gap); cells.unshift(date) }
      else { widths.push(dateWidth + gap); cells.push(date) }
    }
    return cells.length > 1 ? table(widths, [cells], true) : cells[0].xml
  }

  function standardLine(item: ResumeLayoutParagraph, index: number, section: string) {
    if (item.kind === 'blank') return p(item.text, 'ResumeSpace')
    const previous = paragraphs[index - 1]?.kind
    const title = (previous === 'heading' || previous === 'blank') && /工作|实习|项目|教育|experience|internship|projects?|education/i.test(section)
      && item.text.length < 96 && !/^\s*(?:[-•·*]|\d{4}|负责|参与|主导|协助|使用|开发|熟悉|掌握|精通|通过)/.test(item.text)
    return p(item.text, title ? 'EntryTitle' : 'Normal')
  }

  // Put only introductory lines beside the image. Without section headings
  // use a short header so a long unstructured CV can still use the full width.
  const headerEnd = firstHeading >= 0 ? firstHeading : photo ? Math.min(3, paragraphs.length) : 0
  const header = paragraphs.slice(0, headerEnd).map(item =>
    p(item.text, item.kind === 'name' ? 'ResumeName' : item.kind === 'blank' ? 'ResumeSpace' : firstHeading < 0 ? 'Normal' : 'Contact'),
  ).join('')
  const body = [photo ? photoHeader(photo, width, header) : header]

  if (template === 'sidebar' && firstHeading >= 0) {
    const rows: Cell[][] = []
    for (let index = firstHeading; index < paragraphs.length;) {
      const section = paragraphs[index++].text
      const content: string[] = []
      while (index < paragraphs.length && paragraphs[index].kind !== 'heading') {
        content.push(standardLine(paragraphs[index], index, section))
        index++
      }
      const top = twips(space(15))
      rows.push([{ xml: p(section, 'Heading1'), top, right: twips(4), divider: true }, { xml: content.join(''), top, left: twips(12) }])
    }
    body.push(table([twips(78), width - twips(78)], rows))
  } else {
    let section = ''
    for (let index = headerEnd; index < paragraphs.length; index++) {
      const item = paragraphs[index]
      const entry = entries.get(index)
      if (item.kind === 'heading') {
        section = item.text
        body.push(p(section, 'Heading1'))
      } else if (item.kind === 'name') body.push(p(item.text, 'ResumeName'))
      else if (entry) {
        body.push(entryRow(entry))
        // An inline date shares a source paragraph with its title.
        const end = Math.max(entry.title.end, entry.date?.end ?? 0, entry.role?.end ?? 0)
        while (paragraphs[index + 1]?.end <= end) index++
      } else if (designed) body.push(p(item.text, item.kind === 'blank' ? 'ResumeSpace' : 'Normal'))
      else body.push(standardLine(item, index, section))
    }
  }
  return { body: body.join(''), styles }
}
