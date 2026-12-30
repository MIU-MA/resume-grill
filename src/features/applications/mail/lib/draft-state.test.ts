import { describe, expect, it } from 'vitest'
import { mailDraftSchema, MAX_ATTACHMENT_BYTES } from '@/domain/mail-schema'
import { applyCareerPage, draftIssues, draftPayload, manualListing, markWebsiteApplication, preparationAttachment, selectedMailDrafts, updateDraft, validResumeAttachment, websiteLinks, type Draft } from './draft-state'

const sourceUrl = 'https://example.com/careers/frontend'
const applyUrl = 'https://example.com/apply/frontend'
function draft(changes: Partial<Draft> = {}): Draft {
  return { id: 'cece31ad-abeb-4e78-a67f-6b249e148f84', company: '示例公司', role: '前端工程师', sourceUrl, recipient: 'jobs@example.com', subject: '应聘前端工程师-张三', body: '您好，附件是我的简历。', sourceConfirmed: false, ...changes }
}
function websiteDraft(changes: Partial<Draft> = {}): Draft {
  return draft({ recipient: '', subject: '', body: '', extraction: { url: sourceUrl, title: '前端工程师', company: '示例公司', role: '前端工程师', emails: [], recommendedEmail: '', notes: [], links: [{ kind: 'apply', label: '在线申请', url: applyUrl, sourceUrl }] }, ...changes })
}

describe('投递清单状态', () => {
  it('名单可不提供官网链接，填写了链接仍须合法且发送必须确认', () => {
    expect(draftIssues(draft({ sourceUrl: '' }))).toEqual([])
    for (const sourceUrl of ['http://example.com', 'https://name:password@example.com', 'https://example.com:8080']) expect(draftIssues(draft({ sourceUrl }))).toContainEqual({ field: 'sourceUrl', label: '检查官网链接' })
    expect(mailDraftSchema.safeParse({ ...draftPayload(draft()), sourceConfirmed: false }).success).toBe(false)
  })

  it('预览只包含勾选且完整的邮件，缺项、官网申请和已取消选择的条目保留', () => {
    const ready = draft({ sourceUrl: '' })
    const incomplete = draft({ id: '35a5ca17-1ef7-4c97-9dd3-8ee541664f66', recipient: '' })
    const unselected = draft({ id: 'b8e05074-34e8-49e9-830a-bd3e3c6a7f55' })
    const website = websiteDraft({ id: '452a9742-e40d-46d1-92e8-9b77fb8556f0' })
    const input = [ready, incomplete, unselected, website]
    expect(selectedMailDrafts(input, [ready.id, incomplete.id, website.id])).toEqual([ready])
    expect(selectedMailDrafts(input, [])).toEqual([])
    expect(input).toHaveLength(4)
  })

  it('对缺失字段和有内容但格式错误的字段给出可定位提示', () => {
    expect(draftIssues(draft({ company: '', recipient: 'not-email', body: '' }))).toEqual([
      { field: 'recipient', label: '检查招聘邮箱' }, { field: 'body', label: '缺邮件正文' },
    ])
    expect(draftIssues(draft())).toEqual([])
  })

  it('只采用当前招聘页提取的有效在线申请地址', () => {
    const current = websiteDraft()
    expect(websiteLinks(current).map(link => link.url)).toEqual([applyUrl])
    expect(websiteLinks({ ...current, sourceUrl: 'https://example.com/careers/another' })).toEqual([])
    expect(websiteLinks({ ...current, recipient: 'jobs@example.com' })).toEqual([])
    expect(websiteLinks(websiteDraft({ extraction: { ...current.extraction!, links: [
      { kind: 'entry', url: applyUrl, label: '首页', sourceUrl },
      { kind: 'apply', url: 'javascript:alert(1)', label: '申请', sourceUrl },
      { kind: 'apply', url: 'https://name:password@example.com/apply', label: '申请', sourceUrl },
    ] } }))).toEqual([])
  })

  it('不会因为缺少邮箱就把普通官网链接当作申请入口', () => {
    expect(websiteLinks(draft({ recipient: '' }))).toEqual([])
    expect(() => markWebsiteApplication(draft({ recipient: '' }), sourceUrl, 1)).toThrow()
  })

  it('没有申请表的收录职位只可手动登记原始页面，不能加入自动填表或邮件发送', () => {
    const current = websiteDraft({ fromCatalog: true, extraction: { ...websiteDraft().extraction!, links: [] } })
    expect(manualListing(current)).toBe(sourceUrl)
    expect(websiteLinks(current)).toEqual([])
    expect(selectedMailDrafts([current], [current.id])).toEqual([])
    expect(markWebsiteApplication(current, sourceUrl, 123)).toMatchObject({ channel: 'website', applicationUrl: sourceUrl })
    expect(() => markWebsiteApplication(current, applyUrl, 123)).toThrow()
    expect(() => markWebsiteApplication({ ...current, role: '' }, sourceUrl, 123)).toThrow()
    expect(() => markWebsiteApplication({ ...current, fromCatalog: false }, sourceUrl, 123)).toThrow()
    expect(manualListing({ ...current, recipient: 'contact@example.com' })).toBeUndefined()
    expect(manualListing({ ...current, sourceUrl: applyUrl })).toBeUndefined()
    expect(manualListing(websiteDraft({ fromCatalog: true }))).toBeUndefined()
  })

  it('编辑链接时保留手动输入的岗位要求，并作废原页面的申请依据', () => {
    const edited = updateDraft(websiteDraft({ fromCatalog: true }), { jobDescription: '手写补充要求' })
    const changed = updateDraft(edited, { sourceUrl: applyUrl })
    expect(changed).toMatchObject({ jobDescription: '手写补充要求', jobDescriptionEdited: true, fromCatalog: false })
    expect(changed.extraction).toBeUndefined()
  })

  it('官网手动标记不产生 SMTP 状态，保留原草稿内容以供撤销', () => {
    const current = websiteDraft()
    const record = markWebsiteApplication(current, applyUrl, 1234)
    expect(record).toMatchObject({ ...current, channel: 'website', applicationUrl: applyUrl, appliedAt: 1234 })
    expect(record).not.toHaveProperty('status')
    expect(record).not.toHaveProperty('messageId')
    expect(current).not.toHaveProperty('appliedAt')
  })

  it('缺公司、缺岗位或无依据的申请地址不能手动标记', () => {
    expect(() => markWebsiteApplication(websiteDraft({ company: '' }), applyUrl, 1)).toThrow()
    expect(() => markWebsiteApplication(websiteDraft({ role: '' }), applyUrl, 1)).toThrow()
    expect(() => markWebsiteApplication(websiteDraft(), 'https://elsewhere.example/apply', 1)).toThrow()
  })

  it('发送负载不携带网页提取信息或官网手动记录字段', () => {
    const record = markWebsiteApplication(websiteDraft({ jobDescription: '熟悉 React 和 TypeScript', jobDescriptionEdited: true }), applyUrl, 1234)
    expect(Object.keys(draftPayload(record)).sort()).toEqual(['id', 'company', 'role', 'sourceUrl', 'recipient', 'subject', 'body', 'sourceConfirmed'].sort())
  })

  it('重新读取更新自动获取的岗位要求，并保留用户修改或主动清空的内容', () => {
    const page = { ...websiteDraft().extraction!, jobDescription: '熟悉 TypeScript' }
    const imported = applyCareerPage(draft(), page)
    expect(imported.jobDescription).toBe('熟悉 TypeScript')
    expect(applyCareerPage(imported, { ...page, jobDescription: '熟悉 React' }).jobDescription).toBe('熟悉 React')
    const edited = updateDraft(imported, { jobDescription: '熟悉 React，独立负责项目' })
    expect(applyCareerPage(edited, page).jobDescription).toBe('熟悉 React，独立负责项目')
    expect(applyCareerPage(updateDraft(imported, { jobDescription: '' }), page).jobDescription).toBe('')
  })

  it('切换来源链接会清除旧岗位要求，不把上一个岗位的要求带入新链接', () => {
    const imported = applyCareerPage(draft(), { ...websiteDraft().extraction!, jobDescription: '旧岗位要求' })
    expect(updateDraft(imported, { company: '修改公司' }).jobDescription).toBe('旧岗位要求')
    const changed = updateDraft(imported, { sourceUrl: 'https://example.com/another' })
    expect(changed.jobDescription).toBe('')
    expect(changed.extraction).toBeUndefined()
    expect(changed.jobDescriptionEdited).toBe(false)
  })
})

describe('简历附件复用', () => {
  it('历史岗位优先复用保存的文件版本，缺失时明确退回当前附件', () => {
    const original = new File(['发送时版本'], 'resume.txt')
    const current = new File(['修改后版本'], 'resume.txt')
    const source = { id: 'document-old', updatedAt: 123 }
    expect(preparationAttachment({ jobDescription: 'React', attachment: original, attachmentSource: source, attachmentUse: 'mail' }, current, { id: 'document-new', updatedAt: 456 })).toEqual({ file: original, source, use: 'mail', saved: true })
    expect(preparationAttachment({ jobDescription: 'React' }, current)).toMatchObject({ file: current, saved: false })
    expect(preparationAttachment({ jobDescription: 'React', attachment: new File([], 'missing.txt') }, current)).toMatchObject({ file: current, saved: false })
    expect(preparationAttachment(undefined, null)).toMatchObject({ file: null, saved: false })
  })

  it('仅接受规则允许的真实、非空文件', () => {
    expect(validResumeAttachment(new File(['原文件'], 'resume.PDF'))).toBe(true)
    expect(validResumeAttachment(new File(['原文件'], 'resume.docx'))).toBe(true)
    expect(validResumeAttachment(new File(['原文件'], 'resume.txt'))).toBe(true)
    expect(validResumeAttachment(new File([], 'resume.pdf'))).toBe(false)
    expect(validResumeAttachment(new File(['原文件'], 'resume.md'))).toBe(false)
    expect(validResumeAttachment({ name: 'resume.pdf', size: 123 })).toBe(false)
    expect(validResumeAttachment(new Blob(['原文件']))).toBe(false)
  })

  it('拒绝超出邮件限制的附件', () => {
    expect(validResumeAttachment(new File([new Uint8Array(MAX_ATTACHMENT_BYTES + 1)], 'resume.pdf'))).toBe(false)
  })
})
