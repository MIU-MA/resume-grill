'use client'

import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { applicationTemplate, type CareerPage, type MailSender } from '@/domain/mail-schema'
import { draftIssues, manualListing, websiteLinks, type Draft, type DraftField } from './lib/draft-state'
import type { JobPreparationIntent } from '@/domain/job-preparation'
import { JobPreparationPanel } from '../jobs/JobPreparationPanel'
import { PastedCareerForm } from '../jobs/PastedCareerForm'
import { useConfirmation } from '@/hooks/use-confirmation'

export function DraftEditor({ draft, sender, template, connected, busy, focusRequest, attachmentLabel, onPrepare, onUpdate, onRemove, onExtract, onSupplement, onConnect, onApplied, onWebsiteAutomation, onTailor, onOriginalResume, tailoredStatus }: {
  draft: Draft; sender?: MailSender | null; connected: boolean; busy: boolean
  template?: { subject: string; body: string } | null
  focusRequest: { field: DraftField; time: number } | null
  onUpdate: (change: Partial<Draft>) => void; onRemove: () => void
  onExtract: () => Promise<void>; onSupplement: (page: CareerPage) => void; onConnect: () => void; onApplied: (url: string) => void
  attachmentLabel: string; onPrepare: (intent: JobPreparationIntent) => void
  onWebsiteAutomation?: (url?: string) => void
  onTailor?: () => void; onOriginalResume?: () => void; tailoredStatus?: 'current' | 'outdated'
}) {
  const root = useRef<HTMLDivElement>(null)
  const confirmation = useConfirmation()
  const [sourceOpen, setSourceOpen] = useState(false)
  const [sourceFailure, setSourceFailure] = useState<{ url: string; message: string } | null>(null)
  const [pasteSource, setPasteSource] = useState(false)
  const [emailMode, setEmailMode] = useState(false)
  const links = websiteLinks(draft)
  const [applicationUrl, setApplicationUrl] = useState(links[0]?.url ?? '')
  const listing = manualListing(draft)
  const websiteMode = (!!listing || links.length > 0) && !emailMode
  const issues = draftIssues(draft).filter(issue => !websiteMode || ['company', 'role', 'sourceUrl'].includes(issue.field))
  const sourcePage: CareerPage | undefined = draft.extraction?.url === draft.sourceUrl ? draft.extraction : undefined
  const focusField = (field: DraftField) => {
    if (field === 'sourceUrl') setSourceOpen(true)
    requestAnimationFrame(() => root.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${field}"]`)?.focus())
  }
  useEffect(() => { if (focusRequest) focusField(focusRequest.field) }, [focusRequest])
  const selectedApplication = links.some(link => link.url === applicationUrl) ? applicationUrl : links[0]?.url ?? listing

  return <div ref={root} className="mail-editor mx-auto max-w-[860px] space-y-4 p-5 sm:p-6">
    {confirmation.dialog}
    <div className="flex items-center justify-between gap-3"><div><h2 className="m-0 text-section font-semibold">{draft.company || draft.recipient || '新邮件'}{draft.role ? ` / ${draft.role}` : ''}</h2><p className="mb-0 mt-1 text-meta text-text-tertiary">{websiteMode ? '在招聘官网完成申请后，回来记录进度。' : '核对收件人和邮件内容，发送前会统一预览。'}</p></div><Button variant="ghost" disabled={busy} className="h-7 shrink-0 px-2 text-label" onClick={onRemove}><Trash2 size={13} />移除</Button></div>
    {issues.length > 0 && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-line py-3 text-body"><span className="text-text-tertiary">待补充</span>{issues.map(issue => <button className="text-accent underline underline-offset-4" key={issue.field} onClick={() => focusField(issue.field)}>{issue.label}</button>)}</div>}
    {websiteMode && <div className="border border-line bg-surface-soft p-4 text-body">
      <div className="mb-2 font-medium">官网申请</div>
      <p className="my-2 text-body leading-relaxed text-text-secondary">{listing ? '请在原招聘页确认岗位仍开放，按官网说明申请。完成后可在这里登记，登记只更新本地记录。' : '可用浏览器扩展填写资料并附上简历，核对后在官网提交。'}</p>
      {links.length > 1 && <label className="mail-label mb-3">申请入口<select className="mail-input" value={selectedApplication} onChange={event => setApplicationUrl(event.target.value)}>{links.map(link => <option key={link.url} value={link.url}>{link.label || link.url}</option>)}</select></label>}
      <div className="flex flex-wrap items-center gap-3">{!listing && onWebsiteAutomation && <Button className="h-8 px-3 text-label" disabled={busy || issues.length > 0} onClick={() => onWebsiteAutomation(selectedApplication)}>自动填写官网</Button>}<a href={selectedApplication} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent underline">{listing ? '打开原招聘页' : '打开申请页面'}<ExternalLink size={13} /></a><Button variant="secondary" className="h-8 px-3 text-label" disabled={issues.length > 0 || !selectedApplication || busy} onClick={() => selectedApplication && onApplied(selectedApplication)}>我已完成官网申请</Button></div>
      <button className="mt-3 text-label text-text-tertiary underline" onClick={() => { setEmailMode(true); focusField('recipient') }}>已有招聘邮箱，改为邮件投递</button>
    </div>}
    {sourcePage?.notes?.length ? <details className="text-body leading-relaxed text-text-secondary"><summary className="cursor-pointer text-text-tertiary">查看网页读取说明</summary>{sourcePage.notes.map(note => <p className="my-2" key={note}>{note}</p>)}</details> : null}
    <div className="space-y-3 border-y border-line py-4">
        <div className="grid grid-cols-2 gap-3"><label className="mail-label">公司{!websiteMode && '（选填）'}<input name="company" className="mail-input" maxLength={120} placeholder="公司名称" value={draft.company} onChange={event => onUpdate({ company: event.target.value })} /></label><label className="mail-label">岗位{!websiteMode && '（选填）'}<input name="role" className="mail-input" maxLength={120} placeholder="岗位名称 / 编号" value={draft.role} onChange={event => onUpdate({ role: event.target.value })} /></label></div>
        {emailMode && (listing || links.length > 0) && <button type="button" className="text-label text-info underline" onClick={() => setEmailMode(false)}>返回官网申请</button>}
        {!websiteMode && <>
          <label className="mail-label">收件邮箱<input name="recipient" className="mail-input" type="email" placeholder="官网公开的招聘邮箱" value={draft.recipient} onChange={event => onUpdate({ recipient: event.target.value })} /></label>
          {!!sourcePage?.emails.length && <details className="text-body"><summary className="cursor-pointer text-text-secondary">从页面中的 {sourcePage.emails.length} 个邮箱选择</summary><div className="mt-2 max-h-40 space-y-2 overflow-y-auto">{sourcePage.emails.map(candidate => <button className="block w-full border border-line bg-surface-soft p-2 text-left hover:border-line-strong" key={candidate.email} onClick={() => onUpdate({ recipient: candidate.email })}><span className="break-all font-medium">{candidate.email}</span><span className="mt-1 block text-label leading-relaxed text-text-tertiary">{candidate.context}</span></button>)}</div><p className="mb-0 mt-2 text-text-tertiary">请核对上下文，避免选中客服等其他邮箱。</p></details>}
          {sourcePage && !sourcePage.emails.length && !links.length && <p className="m-0 text-meta leading-relaxed text-text-tertiary">未读到招聘邮箱或在线申请入口。请打开招聘页核对投递方式。</p>}
        </>}
      <details open={sourceOpen} onToggle={event => setSourceOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer text-label text-text-tertiary">来源链接{draft.sourceUrl ? ' · 查看或修改' : ' · 选填'}</summary>
        <label className="mail-label mt-3">官网招聘页（选填）<div className="flex gap-2"><input name="sourceUrl" className="mail-input min-w-0 flex-1" type="url" placeholder="https://公司官网/招聘详情" value={draft.sourceUrl} onChange={event => { onUpdate({ sourceUrl: event.target.value }); setPasteSource(false) }} /><Button variant="secondary" className="h-9 shrink-0 px-3 text-label" loading={busy} disabled={!draft.sourceUrl} onClick={() => {
          if (!connected) { onConnect(); return }
          const url = draft.sourceUrl
          void onExtract().then(() => { setSourceFailure(null); setPasteSource(false) }).catch(cause => { setSourceFailure({ url, message: cause instanceof Error ? cause.message : '读取失败' }); setSourceOpen(true) })
        }}>{connected ? '重新识别' : '连接后识别'}</Button></div></label>
        {sourceFailure?.url === draft.sourceUrl && <p role="alert" className="mb-1 mt-2 text-body text-danger">{sourceFailure.message}</p>}
        {!pasteSource && <button className="mt-2 text-label text-accent underline disabled:opacity-40" disabled={busy || !draft.sourceUrl} onClick={() => setPasteSource(true)}>粘贴正文补充</button>}
        {pasteSource && <PastedCareerForm key={draft.sourceUrl} url={draft.sourceUrl} disabled={busy} onCancel={() => setPasteSource(false)} onImported={page => { onSupplement(page); setPasteSource(false); setSourceFailure(null) }} />}
      </details>
    </div>
    <JobPreparationPanel jobDescription={draft.jobDescription ?? ''} attachmentLabel={attachmentLabel} busy={busy} onChange={jobDescription => onUpdate({ jobDescription })} onPrepare={onPrepare} />
    {!websiteMode && onTailor && <div className="flex flex-wrap items-center gap-3 text-body"><Button variant="secondary" disabled={busy || !draft.jobDescription?.trim()} onClick={onTailor}>{tailoredStatus ? '重新生成岗位版' : '按 JD 修改简历'}</Button>{tailoredStatus && <><span className={tailoredStatus === 'outdated' ? 'text-warning' : 'text-text-secondary'}>{tailoredStatus === 'outdated' ? '岗位信息已改动，发送前请更新简历或改用原版。' : '这封邮件使用已确认的岗位版 PDF。'}</span><button className="text-text-secondary underline" disabled={busy} onClick={onOriginalResume}>改用原简历</button></>}</div>}
    {!websiteMode && <div className="pt-1">
      <div className="mb-3 flex items-center justify-between gap-2"><span className="text-label font-medium">邮件内容</span><button className="text-label text-text-secondary underline disabled:opacity-40" disabled={!template && !sender?.name} onClick={async () => {
        if (!draft.automatic && (draft.body || draft.subject) && !await confirmation.confirm({ title: '替换邮件内容？', message: '当前主题和正文会被默认模板覆盖。', confirmLabel: '替换主题和正文' })) return
        const content = template ?? applicationTemplate(sender!.name, draft.company, draft.role)
        onUpdate({ ...content, automatic: true })
      }}>重新套用模板</button></div>
      {!sender && draft.automatic && <p className="text-meta text-text-tertiary">设置默认发件人后会自动填好邮件，也可以先自行编辑。</p>}
      <label className="mail-label">主题<input name="subject" className="mail-input" maxLength={200} placeholder="应聘岗位-姓名" value={draft.subject} onChange={event => onUpdate({ subject: event.target.value })} /></label>
      <label className="mail-label mt-3">正文<textarea name="body" className="mail-input min-h-[180px] resize-y leading-[1.8]" maxLength={12000} placeholder="说明应聘岗位，可补充一两句相关经历。" value={draft.body} onChange={event => onUpdate({ body: event.target.value })} /></label>
    </div>}
  </div>
}
