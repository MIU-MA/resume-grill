import { isResumeHeading } from './resume-docx'
import { matchHeading } from '@/domain/resume-structure'

// Work on source lines so blank lines, repeated sections and bullet breaks survive moves.
export function resumeOutline(text: string) {
  const result: { title: string; start: number; pinned: boolean; end: number }[] = []
  let offset = 0
  for (const line of text.split('\n')) {
    const label = line.trim()
    const heading = matchHeading(label)
    if (label && (heading || isResumeHeading(label) || !result.length)) {
      const title = heading?.title ?? (isResumeHeading(label) ? label : '个人概况')
      if (result.length) result[result.length - 1].end = offset
      result.push({ title, start: offset, pinned: !result.length && (!heading && !isResumeHeading(label) || heading?.kind === 'general'), end: text.length })
    }
    offset += line.length + 1
  }
  return result
}

export function moveResumeSection(text: string, from: number, to: number) {
  const sections = resumeOutline(text)
  if (!sections[from] || !sections[to] || sections[from].pinned || sections[to].pinned || from === to) return text
  const bodies = sections.map(s => text.slice(s.start, s.end).replace(/(?:\n[ \t]*)+$/, ''))
  const separators = sections.map((s, i) => text.slice(s.start + bodies[i].length, s.end))
  bodies.splice(to, 0, bodies.splice(from, 1)[0])
  return text.slice(0, sections[0].start) + bodies.map((body, i) => body + separators[i]).join('')
}

export function addResumeContent(text: string, title: string, body: string) {
  if (!body.trim()) return text
  const existing = resumeOutline(text).find(s => s.title === title)
  if (!existing) return [text.trimEnd(), title + '\n' + body.trim()].filter(Boolean).join('\n\n')
  const before = text.slice(0, existing.end)
  return before.trimEnd() + '\n' + body.trim() + text.slice(before.trimEnd().length)
}
