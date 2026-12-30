import { normalizeResumeDocumentText, resumeDocumentParagraphs } from './resume-docx'
import { RESUME_PAGE, type PdfTextBlock, type ResumePdfArtifact } from './resume-pdf'
import { resumePhotoBox } from './resume-photo'

export type ResumePreflightInput = {
  text: string
  baseText?: string
  artifact: ResumePdfArtifact | null
  pagesWithoutText?: number[]
}

export type ResumePreflightIssue = {
  code: 'contact' | 'links' | 'name' | 'sections' | 'empty-section' | 'shortened' | 'scan'
    | 'omitted' | 'bounds' | 'overlap' | 'orphan' | 'blank-page' | 'sparse-page' | 'gap'
  title: string
  detail: string
  page?: number
}

const aliases = [
  ['教育经历', '教育背景', 'education'],
  ['工作经历', '工作经验', 'experience', 'work experience', 'employment'],
  ['项目经历', '项目经验', '项目介绍', 'projects'],
  ['专业技能', '技能清单', '相关技能', '技术技能', '技术能力', '技能特长', '专业能力', 'skills', 'technical skills'],
  ['个人简介', '个人总结', 'summary', 'profile'],
  ['证书', '资格证书', 'certifications'],
  ['获奖经历', '荣誉奖项', 'awards'],
]
function sectionKey(label: string) {
  const key = label.trim().toLowerCase().replace(/^#{1,3}\s+|[：:]$/g, '')
  return aliases.find(group => group.includes(key))?.[0] ?? key
}
const contactPatterns = [
  { label: '邮箱', pattern: /[\w.+-]{1,64}@[\w.-]+\.[a-z]{2,}/gi },
  { label: '电话', pattern: /(?<!\d)(?:\+?86[ -]?)?1[3-9]\d[ -]?\d{4}[ -]?\d{4}(?!\d)|(?:电话|手机|tel|phone)\s*[：:]?\s*\+?(?:[\d() -]){7,20}\d|\+\d{1,3}[ ()-]+(?:[\d() -]){6,18}\d/gi },
]
const urlPattern = /(?:https?:\/\/|www\.|(?:github|gitee|linkedin)\.com\/)[^\s|｜，。；、）)]+/gi
const count = (value: string, pattern: RegExp) => new Set(value.normalize('NFKC').toLowerCase().match(pattern)).size
const brief = (labels: string[]) => labels.slice(0, 3).join('、') + (labels.length > 3 ? '等' : '')

function checkContent(base: string, text: string, issues: ResumePreflightIssue[]) {
  const contacts = contactPatterns.map(({ label, pattern }) => ({ label, before: count(base, pattern), after: count(text, pattern) }))
  const removed = contacts.filter(({ before, after }) => before > after).map(({ label }) => label)
  if (removed.length) {
    issues.push({ code: 'contact', title: '请核对' + removed.join('和'), detail: '比原稿少了联系方式。请确认是否有意删除，或检查格式是否正确。' })
  } else if (!contacts.some(contact => contact.after)) {
    issues.push({ code: 'contact', title: '未识别到电话或邮箱', detail: '建议在姓名下方留一种有效联系方式，方便招聘方联系。' })
  }
  if (count(base, urlPattern) > count(text, urlPattern)) {
    issues.push({ code: 'links', title: '网址比原稿少', detail: '核对作品集、个人主页等链接。只写链接名称可能无法打开网页。' })
  }
  const before = resumeDocumentParagraphs(base.trim())
  const after = resumeDocumentParagraphs(text.trim()).filter(line => line.kind !== 'blank')
  if (before[0]?.kind === 'name' && after[0]?.kind !== 'name' && !text.includes(before[0].text.trim())) {
    issues.push({ code: 'name', title: '原稿中的姓名可能已移除', detail: '请核对简历首行，确认姓名显示正确。' })
  }
  const present = new Set(after.filter(p => p.kind === 'heading').map(p => sectionKey(p.text)))
  const removedSections = [...new Set(before.filter(p => p.kind === 'heading' && !present.has(sectionKey(p.text))).map(p => p.text.trim()))]
  const empty = after.filter((p, index) => p.kind === 'heading' && (!after[index + 1] || after[index + 1].kind === 'heading'))
  if (removedSections.length) {
    issues.push({ code: 'sections', title: '部分标题已更改或移除', detail: '请确认「' + brief(removedSections) + '」下的内容是否需要保留。' })
  }
  if (empty.length) issues.push({ code: 'empty-section', title: '部分标题下缺少正文', detail: '请补充「' + brief(empty.map(p => p.text.trim())) + '」的内容，或删除空标题。' })
  const initialLength = base.replace(/\s/g, '').length
  const reduction = initialLength - text.replace(/\s/g, '').length
  if (!removedSections.length && reduction >= 80 && reduction > initialLength * .35) {
    issues.push({ code: 'shortened', title: '正文比原稿少了 ' + reduction + ' 字', detail: '请对照原稿，确认经历或成果没有被误删。' })
  }
}

// Block offsets refer to the raw input, even across CRLF, columns and page breaks.
function missingRange(artifact: ResumePdfArtifact) {
  const blocks = artifact.pages.flatMap(p => p.blocks).filter(b => b.kind !== 'blank' && b.height > 0).sort((a, b) => a.start - b.start)
  let cursor = 0
  for (const { start, end } of blocks) {
    if (start > cursor && normalizeResumeDocumentText(artifact.inputText.slice(cursor, start)).trim()) return true
    cursor = Math.max(cursor, end)
  }
  return !!normalizeResumeDocumentText(artifact.inputText.slice(cursor)).trim()
}

// Sidebar headings, dates and other table cells can share the same baseline.
function hasOverlap(blocks: Pick<PdfTextBlock, 'top' | 'height' | 'left' | 'width'>[]) {
  const sorted = blocks.filter(b => b.width != null && b.left != null).sort((a, b) => a.top - b.top)
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]
    for (let j = i + 1; j < sorted.length && sorted[j].top < a.top + a.height; j++) {
      const b = sorted[j]
      const x = Math.min(a.left! + a.width!, b.left! + b.width!) - Math.max(a.left!, b.left!)
      const y = Math.min(a.top + a.height, b.top + b.height) - b.top
      if (x > 1 && y > Math.max(1, .2 * Math.min(a.height, b.height))) return true
    }
  }
  return false
}

function hasWideGap(blocks: PdfTextBlock[], height: number) {
  let bottom = 0
  for (const block of [...blocks].sort((a, b) => a.top - b.top)) {
    if (block.top - bottom > height * .25) return true
    bottom = Math.max(bottom, block.top + block.height)
  }
  return false
}

function checkLayout(artifact: ResumePdfArtifact, issues: ResumePreflightIssue[]) {
  // Original PDFs can contain graphics, scans and paragraphs without editable targets.
  // Only reflowed templates promise a complete mapping of input ranges to blocks.
  const original = artifact.template === 'original'
  if (!original && (artifact.pages.length !== artifact.pageCount || missingRange(artifact))) {
    issues.push({ code: 'omitted', title: '部分正文未匹配到排版位置', detail: '请切换模板后重新预览，核对正文完整再下载。' })
  }
  artifact.pages.forEach(({ blocks, width = RESUME_PAGE.width, height = RESUME_PAGE.height }, index) => {
    const page = index + 1
    const visible = blocks.filter(b => b.kind !== 'blank' && b.height > 0)
    const outside = visible.find(b => b.top < -1 || b.top + b.height > height + 1 ||
      (b.left != null && (b.left < -1 || b.left + (b.width ?? 0) > width + 1)))
    if (outside) issues.push({ code: 'bounds', page, title: '文字可能超出页面', detail: '请检查页边，尝试减小字号或换用其他模板。' })
    const margin = artifact.appliedStyle?.margin ?? RESUME_PAGE.margin
    const photo = !original && page === 1 && artifact.photo ? resumePhotoBox(artifact.photo, width, margin) : null
    if (hasOverlap(photo ? [...visible, { ...photo, top: margin }] : visible)) {
      issues.push({ code: 'overlap', page, title: '内容可能重叠', detail: '请放大查看相邻段落' + (photo ? '和照片' : '') + '，尝试调整行距或更换模板。' })
    }
    if (original) return
    const last = visible.at(-1)
    if (!last) {
      issues.push({ code: 'blank-page', page, title: '这页没有正文', detail: '检查是否有多余的空行或分隔符。' })
    } else if (last.kind === 'heading' && page < artifact.pageCount) {
      issues.push({ code: 'orphan', page, title: '标题单独落在页尾', detail: '调整前面的段落或行距，让「' + artifact.inputText.slice(last.start, last.end).trim() + '」和正文排在同一页。' })
    } else if (page > 1 && page === artifact.pageCount && visible.every(b => b.top + b.height < height * .22)) {
      issues.push({ code: 'sparse-page', page, title: '末页只有少量内容', detail: '可尝试一键适配一页，或在「排版」里调整字号、行距和页边距。' })
    } else if (hasWideGap(visible, height)) {
      issues.push({ code: 'gap', page, title: '正文前有大段空白', detail: '请检查连续空行，或尝试减小段落间距。' })
    }
  })
}

export function checkResumePreflight({ text, baseText, artifact, pagesWithoutText }: ResumePreflightInput): ResumePreflightIssue[] {
  const issues: ResumePreflightIssue[] = []
  if (pagesWithoutText?.length) {
    issues.push({ code: 'scan', title: '原稿部分页面未读到文字', detail: '请查看原文件第 ' + brief(pagesWithoutText.map(String)) + ' 页。扫描图片里的内容需要手动补全后才能重新排版。' })
  }
  checkContent(baseText ?? '', text, issues)
  if (artifact?.inputText === text) checkLayout(artifact, issues)
  return issues
}
