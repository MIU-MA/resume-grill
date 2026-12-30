import type { ResumeStyle } from '@/domain/resume-style'
import { resumeEntries, resumeEntryCells, resumeLayoutParagraphs, type ResumeEntry, type ResumeLayoutParagraph } from './resume-pdf-entries'
import { wordTextRuns } from './resume-word-links'
import { twips, wordTypography, type WordTemplate } from './resume-word-typography'

type Photo = { position: 'left' | 'right'; xml: string; width: number; height: number }
type Cell = { xml: string; left?: number; right?: number; span?: number }

const cellPadding = (top = 0, left = 0, right = 0) =>
  `<w:top w:w="${top}" w:type="dxa"/><w:left w:w="${left}" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="${right}" w:type="dxa"/>`

// A fixed grid sets horizontal geometry only. Word can wrap and paginate every
// paragraph, including long projects in the right-hand cell of the sidebar.
function table(widths: number[], rows: Cell[][], keepRow = false) {
  const width = widths.reduce((sum, value) => sum + value, 0)
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(side => `<w:${side} w:val="nil"/>`).join('')
  const grid = widths.map(value => `<w:gridCol w:w="${value}"/>`).join('')
  const content = rows.map(row => {
    const cells = row.map(({ xml, left, right, span }, index) => {
      const merge = span ? `<w:gridSpan w:val="${span}"/>` : ''
      return `<w:tc><w:tcPr><w:tcW w:w="${span ? width : widths[index]}" w:type="dxa"/>${merge}` +
        `<w:tcMar>${cellPadding(0, left, right)}</w:tcMar><w:vAlign w:val="top"/></w:tcPr>${xml || '<w:p/>'}</w:tc>`
    }).join('')
    return `<w:tr>${keepRow ? '<w:trPr><w:cantSplit/></w:trPr>' : ''}${cells}</w:tr>`
  }).join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:jc w:val="left"/><w:tblBorders>${borders}</w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar>${cellPadding()}</w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${content}</w:tbl>`
}

function photoHeader(photo: Photo, width: number, header: string) {
  const inset = twips((62 - photo.width) / 2)
  const top = twips((83 - photo.height) / 2)
  const photoCell = { [photo.position]: inset, xml: `<w:p><w:pPr><w:spacing w:before="${top}" w:after="${top}" w:line="240" w:lineRule="auto"/>` +
    `<w:jc w:val="${photo.position}"/></w:pPr>${photo.xml}</w:p>` }
  if (!header) return table([width], [[photoCell]])
  const slot = twips(80)
  const cells = [photoCell, { xml: header }]
  const widths = [slot, width - slot]
  if (photo.position === 'right') { cells.reverse(); widths.reverse() }
  return table(widths, [cells])
}

export function renderWordLayout(text: string, template: WordTemplate, style: ResumeStyle, photo?: Photo, links = new Map<string, string>()) {
  const { styles, designed, space, fontScale, headingGap, afterHeading, inline, accent, headerHeight } = wordTypography(template, style)
  const width = 11906 - 2 * twips(style.margin)
  const paragraphs = resumeLayoutParagraphs(text)
  const entries = designed ? resumeEntries(paragraphs) : new Map<number, ResumeEntry>()
  const firstHeading = paragraphs.findIndex(item => item.kind === 'heading')
  const p = (value: string, id: string, properties = '', tail = '', marker = '') =>
    `<w:p><w:pPr><w:pStyle w:val="${id}"/>${properties}</w:pPr>${marker}${wordTextRuns(value, links)}${tail}</w:p>`

  function heading(item: ResumeLayoutParagraph, index: number) {
    const first = index === firstHeading
    const previous = paragraphs[index - 1]
    const next = paragraphs[index + 1]
    // Word collapses adjoining paragraph spacing. The PDF adds both gaps.
    let before = first && designed && template !== 'persian' ? space(21) : headingGap
    if (first && photo) before += space(4) - 4
    else if (first && !index && designed) before = 0
    else if (previous && previous.kind !== 'blank') before += space(template === 'compact' || (first && designed) ? 1 : 2)
    let after = afterHeading
    if (!designed && next && standardTitle(next, index + 1, item.text)) after += space(3)
    let properties = '', tail = '', marker = ''
    // A raised, underlined tab follows the editable heading as its length
    // changes. A long heading gets a bottom border rather than a wrapped tab.
    if (template === 'modern') {
      // Shade only the first tab so the marker stops at the text, not at
      // the outer edges of the paragraph's vertical spacing.
      properties = '<w:tabs><w:tab w:val="left" w:pos="50"/><w:tab w:val="left" w:pos="180"/></w:tabs>'
      marker = `<w:r><w:rPr><w:shd w:val="clear" w:fill="${accent}"/></w:rPr><w:tab/></w:r><w:r><w:tab/></w:r>`
    } else if (inline && (item.text.length + 2) * twips(13 * fontScale) < width) {
      properties = `<w:tabs><w:tab w:val="right" w:pos="${width - 12}"/></w:tabs>`
      tail = '<w:r><w:t xml:space="preserve">　</w:t></w:r>' +
        `<w:r><w:rPr><w:color w:val="${accent}"/><w:position w:val="${Math.round(10 * fontScale)}"/><w:u w:val="single"/></w:rPr><w:tab/></w:r>`
    } else if (inline || (first && template === 'persian' && (index || photo))) {
      const top = inline ? '' : '<w:top w:val="single" w:sz="9" w:space="8" w:color="292B30"/>'
      properties = `<w:pBdr>${top}<w:bottom w:val="single" w:sz="5" w:space="2" w:color="${accent}"/></w:pBdr>`
      if (top) before = Math.max(0, before - 9)
    }
    properties += `<w:spacing w:before="${twips(Math.max(0, before))}" w:after="${twips(after)}"/>`
    return p(item.text, 'Heading1', properties, tail, marker)
  }

  function entryRow(entry: ResumeEntry) {
    const dateLeft = template === 'typst'
    const dateWidth = entry.date ? twips((dateLeft ? 116 : 132) * fontScale) : 0
    const gap = twips(space(14))
    const available = width - dateWidth - (entry.date ? gap : 0)
    const columns = resumeEntryCells(entry, template === 'meowth', available / 20, gap / 20, style.fontSize)
    const cellWidth = Math.floor((available - gap * (columns.length - 1)) / columns.length)
    const widths = columns.map((_, index) => index < columns.length - 1 ? cellWidth + gap : available - index * (cellWidth + gap))
    const titleSpacing = entry.role ? '<w:spacing w:after="0"/>' : ''
    const cells: Cell[] = columns.map((part, index) => ({
      xml: p(part.text, index ? 'EntryDetail' : 'EntryTitle', titleSpacing),
      right: index < columns.length - 1 ? gap : 0,
    }))
    const separateRole = columns.length > 1
    if (entry.role && !separateRole) cells[0].xml += p(entry.role.text, 'EntryRole')
    if (entry.date) {
      const date = { xml: p(entry.date.text, 'EntryDate', titleSpacing), left: dateLeft ? 0 : gap, right: dateLeft ? gap : 0 }
      if (dateLeft) { widths.unshift(dateWidth + gap); cells.unshift(date) }
      else { widths.push(dateWidth + gap); cells.push(date) }
    }
    // A standalone role spans the whole title area below the columns.
    if (entry.role && separateRole) {
      const role = { xml: p(entry.role.text, 'EntryRole'), span: cells.length, right: width - available }
      return table(widths, [cells, [role]], true)
    }
    return cells.length > 1 ? table(widths, [cells], true) : cells[0].xml
  }

  function standardTitle(item: ResumeLayoutParagraph, index: number, section: string) {
    const previous = paragraphs[index - 1]?.kind
    return item.kind === 'body' && (previous === 'heading' || previous === 'blank') && /工作|实习|项目|教育|experience|internship|projects?|education/i.test(section)
      && item.text.length < 96 && !/^\s*(?:[-•·*]|\d{4}|负责|参与|主导|协助|使用|开发|熟悉|掌握|精通|通过)/.test(item.text)
  }

  function standardLine(item: ResumeLayoutParagraph, index: number, section: string, top = 0) {
    const title = standardTitle(item, index, section)
    const id = item.kind === 'blank' ? 'ResumeSpace' : title ? 'EntryTitle' : 'Normal'
    if (template === 'sidebar' && title && paragraphs[index - 1]?.kind === 'blank') top += twips(space(3))
    return p(item.text, id, top ? `<w:spacing w:before="${top}"/>` : '')
  }

  // Put only introductory lines beside the image. Without section headings
  // use a short header so a long unstructured CV can still use the full width.
  const headerEnd = firstHeading >= 0 ? firstHeading : photo ? Math.min(3, paragraphs.length) : 0
  const header: string[] = [], intro: string[] = []
  let introHeight = 0
  for (const item of paragraphs.slice(0, headerEnd)) {
    const id = item.kind === 'name' ? 'ResumeName' : item.kind === 'blank' ? 'ResumeSpace' : firstHeading < 0 ? 'Normal' : 'Contact'
    const target = photo && introHeight < 83 ? header : intro
    target.push(p(item.text, id))
    introHeight += headerHeight(id)
  }
  const body = photo ? [photoHeader(photo, width, header.join('')), ...intro] : intro

  if (template === 'sidebar' && firstHeading >= 0) {
    const rows: Cell[][] = []
    for (let index = firstHeading; index < paragraphs.length;) {
      const section = paragraphs[index++].text
      const content: string[] = []
      // Table cell padding repeats on continuation pages. Give the first
      // paragraph the gap instead so a split row can resume at the margin.
      const top = twips(space(15))
      while (index < paragraphs.length && paragraphs[index].kind !== 'heading') {
        content.push(standardLine(paragraphs[index], index, section, content.length ? 0 : top))
        index++
      }
      // Word can suppress paragraph borders inside tables. A bar tab draws
      // the divider only alongside this heading, even if the row spans pages.
      const divider = `<w:tabs><w:tab w:val="bar" w:pos="${twips(77)}"/></w:tabs>`
      const label = p(section, 'Heading1', divider + `<w:spacing w:before="${top}"/>`)
      rows.push([{ xml: label, right: twips(4) }, { xml: content.join(''), left: twips(12) }])
    }
    body.push(table([twips(78), width - twips(78)], rows))
  } else {
    let section = ''
    for (let index = headerEnd; index < paragraphs.length; index++) {
      const item = paragraphs[index]
      const entry = entries.get(index)
      if (item.kind === 'heading') {
        section = item.text
        body.push(heading(item, index))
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
