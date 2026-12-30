/** Font sizes and page margins are in PDF points. Empty accent uses the template color. */
export type ResumeStyle = {
  fontFamily: 'sans' | 'serif'
  fontSize: number
  lineHeight: number
  margin: number
  accent: string
  fitOnePage: boolean
}

export const DEFAULT_RESUME_STYLE: ResumeStyle = {
  fontFamily: 'sans', fontSize: 10.5, lineHeight: 1.5, margin: 42, accent: '', fitOnePage: false,
}

function bounded(value: number | undefined, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
}

export function normalizeResumeStyle(style?: Partial<ResumeStyle> | null): ResumeStyle {
  return {
    fontFamily: style?.fontFamily === 'serif' ? 'serif' : 'sans',
    fontSize: bounded(style?.fontSize, 9, 13, DEFAULT_RESUME_STYLE.fontSize),
    lineHeight: bounded(style?.lineHeight, 1.2, 2, DEFAULT_RESUME_STYLE.lineHeight),
    margin: bounded(style?.margin, 24, 66, DEFAULT_RESUME_STYLE.margin),
    accent: typeof style?.accent === 'string' && /^#[a-f0-9]{6}$/i.test(style.accent) ? style.accent.toLowerCase() : '',
    fitOnePage: style?.fitOnePage === true,
  }
}

export function sameResumeStyle(a?: Partial<ResumeStyle> | null, b?: Partial<ResumeStyle> | null) {
  const left = normalizeResumeStyle(a)
  const right = normalizeResumeStyle(b)
  return left.fontFamily === right.fontFamily && left.fontSize === right.fontSize && left.lineHeight === right.lineHeight && left.margin === right.margin
    && left.accent === right.accent && left.fitOnePage === right.fitOnePage
}
