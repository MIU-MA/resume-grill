import type { ResumeStyle } from '@/domain/resume-style'
import type { ResumePdfArtifact } from './resume-pdf'
import { rgb, type RGB, type PDFFont } from 'pdf-lib'

export type ResumePdfFit = { style: ResumeStyle; measureOnly?: boolean }

/** Use real glyph metrics at each step. Unsuccessful fitting preserves the
 * requested typography and paginates instead of rendering illegibly small text. */
export function fitResumeToOnePage(style: ResumeStyle, measure: (fit: ResumePdfFit) => ResumePdfArtifact['pages']): ResumeStyle {
  const fits = (candidate: ResumeStyle) => measure({ style: candidate, measureOnly: true }).length === 1
  if (!style.fitOnePage || fits(style)) return style
  const compact = { ...style, margin: 24, lineHeight: 1.2 }
  const minimum = { ...compact, fontSize: 8.5 }
  if (!fits(minimum)) return style
  // First reclaim spacing and margins, then look for the largest readable size.
  for (const factor of [.25, .5, .75, 1]) {
    const margin = Math.round(style.margin - (style.margin - compact.margin) * factor)
    const lineHeight = Math.round((style.lineHeight - (style.lineHeight - compact.lineHeight) * factor) * 100) / 100
    const candidate = { ...style, margin, lineHeight }
    if (fits(candidate)) return candidate
  }
  let best = minimum
  let upper = style.fontSize
  while (upper - best.fontSize > .25) {
    const fontSize = Math.round((upper + best.fontSize) * 2) / 4
    const candidate = { ...compact, fontSize }
    if (fits(candidate)) best = candidate
    else upper = fontSize
  }
  return best
}

export function resumePdfTypography({ style }: ResumePdfFit, bodySize: number) {
  const fontScale = style.fontSize / bodySize
  const size = (base: number) => Math.max(8, base * fontScale)
  const space = (base: number) => base * fontScale * Math.max(.48, (style.lineHeight - 1) * 2)
  const leading = (baseSize: number, baseLeading: number) => baseSize === bodySize
    ? style.fontSize * style.lineHeight
    : Math.max(size(baseSize) * 1.2, size(baseSize) + space(baseLeading - baseSize))
  const accent = (fallback: RGB) => style.accent
    ? rgb(parseInt(style.accent.slice(1, 3), 16) / 255, parseInt(style.accent.slice(3, 5), 16) / 255, parseInt(style.accent.slice(5), 16) / 255)
    : fallback
  return { size, space, leading, accent, fontScale }
}

// Trial layouts share the same embedded font. Glyph advances scale linearly,
// so repeated line prefixes need only one layout pass at a reference size.
const widths = new WeakMap<PDFFont, Map<string, number>>()

/** Tabs expand for drawing only. The original offsets still select precisely
 * the text on each page when a paragraph spans a page break. */
export function wrapPdfText(text: string, font: PDFFont, size: number, width: number) {
  const cache = widths.get(font) ?? new Map<string, number>()
  widths.set(font, cache)
  const measure = (value: string) => {
    let advance = cache.get(value)
    if (advance === undefined) {
      advance = font.widthOfTextAtSize(value, 1000)
      if (cache.size < 10000 && value.length < 180) cache.set(value, advance)
    }
    return advance * (size / 1000)
  }
  const lines: { value: string; start: number; width: number }[] = []
  let line = '', start = 0, end = 0
  const flush = () => {
    lines.push({ value: line, start, width: measure(line) })
    start = end
    line = ''
  }
  for (const token of text.match(/[A-Za-z0-9]+(?:[._+/@:-][A-Za-z0-9]+)*|./gu) ?? []) {
    const visible = token === '\t' ? '    ' : token
    if (line && measure(line + visible) > width) flush()
    if (measure(visible) <= width) {
      line += visible
      end += token.length
      continue
    }
    for (const character of token) {
      if (line && measure(line + character) > width) flush()
      line += character
      end += character.length
    }
  }
  flush()
  return lines
}
