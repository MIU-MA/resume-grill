import type { ResumeStyle } from '@/domain/resume-style'
import type { ResumeTemplateId } from '@/domain/resume-template'
import { resumePdfTypography } from './resume-pdf-fit'

export type WordTemplate = Exclude<ResumeTemplateId, 'original'>
export const twips = (points: number) => Math.round(points * 20)

// Match the PDF template proportions while keeping the Word styles editable.
const designs = {
  classic:   { body: 10.5, name: 24, heading: 11.5, gap: 15, accent: '2B3038', centered: true },
  modern:    { body: 10.5, name: 26, heading: 11.5, gap: 15, accent: '305E87', centered: false },
  sidebar:   { body: 10.5, name: 24, heading: 11.5, gap: 15, accent: '7A6147', centered: false },
  compact:   { body: 9.5, name: 20, heading: 10.5, gap: 9, accent: '2B3038', centered: false },
  meowth:    { body: 10, name: 29, heading: 12, gap: 17, accent: '96402E', centered: false },
  brilliant: { body: 10, name: 32, heading: 13, gap: 16, accent: '1F63A3', centered: false },
  persian:   { body: 10.2, name: 27, heading: 12, gap: 17, accent: '292B30', centered: true },
  typst:     { body: 10.5, name: 25, heading: 12, gap: 16, accent: '1F5291', centered: true },
} satisfies Record<WordTemplate, object>

type ParagraphStyle = {
  id: string; size: number; line: number; color: string
  before?: number; after?: number; bold?: boolean; keep?: boolean
  fonts?: string
  align?: 'left' | 'right' | 'center'; border?: string
}

function paragraphStyle({ id, size, line, color, before = 0, after = 0, bold, keep, align = 'left', border = '', fonts = '' }: ParagraphStyle) {
  const normal = id === 'Normal'
  const halfPoints = Math.round(size * 2)
  const name = id === 'Heading1' ? 'heading 1' : id
  return `<w:style w:type="paragraph" ${normal ? 'w:default="1" ' : ''}w:styleId="${id}">` +
    `<w:name w:val="${name}"/>` + (normal ? '' : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>') +
    '<w:qFormat/><w:pPr>' + (keep ? '<w:keepNext/><w:keepLines/>' : '') +
    '<w:widowControl/>' + border + '<w:autoSpaceDE w:val="0"/><w:autoSpaceDN w:val="0"/><w:snapToGrid w:val="0"/>' +
    `<w:spacing w:before="${twips(before)}" w:after="${twips(after)}" w:line="${twips(line)}" w:lineRule="exact"/>` +
    `<w:jc w:val="${align}"/>` + (id === 'Heading1' ? '<w:outlineLvl w:val="0"/>' : '') +
    '</w:pPr><w:rPr>' + fonts + (bold ? '<w:b/><w:bCs/>' : '') +
    `<w:color w:val="${color}"/><w:sz w:val="${halfPoints}"/><w:szCs w:val="${halfPoints}"/></w:rPr></w:style>`
}

function inlineRule(template: WordTemplate) {
  return template === 'meowth' || template === 'brilliant' || template === 'typst'
}

function headingBorder(template: WordTemplate, accent: string) {
  if (inlineRule(template) || template === 'modern' || template === 'sidebar') return ''
  const color = template === 'classic' ? 'B3BABF' : accent
  return `<w:pBdr><w:bottom w:val="single" w:sz="5" w:space="2" w:color="${color}"/></w:pBdr>`
}

export function wordTypography(template: WordTemplate, style: ResumeStyle) {
  const theme = designs[template]
  const { size, space, leading, fontScale } = resumePdfTypography({ style }, theme.body)
  const accent = /^#[\da-f]{6}$/i.test(style.accent) ? style.accent.slice(1).toUpperCase() : theme.accent
  const serif = style.fontFamily === 'serif'
  const latin = serif ? 'Times New Roman' : 'Arial'
  const fonts = `<w:rFonts w:ascii="${latin}" w:hAnsi="${latin}" w:eastAsia="${serif ? 'SimSun' : 'Microsoft YaHei'}" w:cs="${latin}"/>`
  const compact = template === 'compact'
  const sidebar = template === 'sidebar'
  const designed = ['meowth', 'brilliant', 'persian', 'typst'].includes(template)
  const align = theme.centered ? 'center' : 'left'
  const ink = designed ? '292B30' : '2B3038'
  const muted = '61666E'
  const line = style.fontSize * style.lineHeight
  const entryLeading = leading(theme.body + .5, template === 'typst' ? 17 : template === 'persian' ? 16.5 : 16)
  // Word adds the bottom border and its clearance outside the line box.
  const borderSpace = template === 'classic' || compact || template === 'persian' ? 2 + 5 / 8 : 0
  const afterHeading = Math.max(0, space(template === 'persian' ? 8 : compact ? 5 : designed ? 6 : 7) - borderSpace)
  const headingGap = space(theme.gap)
  const styles: ParagraphStyle[] = [
    { id: 'Normal', fonts, size: style.fontSize, line, color: ink, after: space(compact ? 1 : 2) },
    { id: 'ResumeName', size: size(theme.name), line: leading(theme.name, designed ? theme.name + 9 : compact ? 27 : 34),
      color: designed ? ink : accent, bold: true, keep: true, after: space(compact ? 3 : designed ? 5 : 6), align },
    { id: 'Contact', size: size(9.5), line: leading(9.5, compact ? 13 : 15), color: template === 'brilliant' ? accent : muted,
      after: space(designed || compact ? 1 : 2), align },
    { id: 'Heading1', size: size(theme.heading), line: leading(theme.heading, compact ? 16 : designed ? 19 : 20),
      color: accent, bold: true, keep: !sidebar,
      before: sidebar ? 0 : headingGap, after: sidebar ? 0 : afterHeading, border: headingBorder(template, accent) },
    { id: 'EntryTitle', size: size(theme.body + (designed ? .5 : 0)), line: designed ? entryLeading : line,
      color: ink, bold: true, keep: true, before: space(sidebar ? 0 : designed ? 2 : 3), after: space(designed ? 5 : 4) },
    { id: 'EntryDetail', keep: true, size: size(theme.body + .5), line: entryLeading, color: ink, before: space(2), after: space(5) },
    { id: 'EntryRole', keep: true, size: style.fontSize, line, color: template === 'brilliant' ? accent : muted, after: space(5) },
    { id: 'EntryDate', keep: true, size: size(9.2), line, color: muted, before: space(2), align: template === 'typst' ? 'left' : 'right' },
    { id: 'ResumeSpace', size: 1, line: Math.max(1, space(compact ? 2 : designed ? 4 : 3)), color: ink },
  ]
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:docDefaults><w:rPrDefault><w:rPr>${fonts}<w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault></w:docDefaults>` +
    styles.map(paragraphStyle).join('') +
    `<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${accent}"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`
  const headerHeight = (id: string) => {
    const format = styles.find(style => style.id === id)!
    return format.line + (format.after ?? 0)
  }
  return { styles: xml, designed, space, fontScale, accent, headingGap, afterHeading, inline: inlineRule(template), headerHeight }
}
