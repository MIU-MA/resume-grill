'use client'

import { useEffect, useRef, useState } from 'react'
import { BossBatchPanel } from './BossBatchPanel'
import { BossBrowserConnection } from './BossBrowserConnection'
import { BossGreetingDrafts, type GreetingFeedback } from './BossGreetingDrafts'
import { BossJobDetails } from './BossJobDetails'
import { BossLivePreview } from './BossLivePreview'
import { Button } from '@/components/ui/Button'
import { listResumeDocuments, type ResumeDocument } from '@/features/resume/lib/resume-library'
import { bossRequest, restoreBossConnection, type BossConnection, type BossStatus } from './lib/boss-client'
import { loadBossGreetingTemplate, loadBossWorkspace, saveBossGreetingTemplate, saveBossWorkspace, type BossDraft } from './lib/boss-workspace-storage'
import { describeBossImages } from './lib/boss-images'
import { renderResumePdfImages } from '@/features/resume/lib/pdf-images'
import { BOSS_BATCH_LIMIT, type BossJobRead } from '@/domain/boss-search'
import type { BossInspection } from '@/domain/boss-inspection'
import { getLlmSettings } from '@/lib/settings'
import { bossGreetingTemplateSchema, type prepareBossApplications } from './lib/boss-preparation'

export function BossWorkbench() {
  const [connection, setConnection] = useState<BossConnection | null>(null)
  const [status, setStatus] = useState<BossStatus | null>(null)
  const [resumes, setResumes] = useState<ResumeDocument[]>([])
  const [resumeId, setResumeId] = useState('')
  const [target, setTarget] = useState('')
  const [read, setRead] = useState<Extract<BossJobRead, { state: 'ready' }> | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [drafts, setDrafts] = useState<BossDraft[]>([])
  const [template, setTemplate] = useState('')
  const [templateMessage, setTemplateMessage] = useState<{ text: string; failed?: boolean } | null>(null)
  const [draftFeedback, setDraftFeedback] = useState<GreetingFeedback | null>(null)
  const batchPanel = useRef<HTMLDivElement>(null)
  const focusBatch = useRef(false)
  const [images, setImages] = useState<File[]>([])
  const [urls, setUrls] = useState<string[]>([])
  const [commandBusy, setBusy] = useState(false)
  const [batchBusy, setBatchBusy] = useState(false)
  const busy = commandBusy || batchBusy
  const [error, setError] = useState('')
  const [preparationError, setPreparationError] = useState('')
  const [connectionError, setConnectionError] = useState('')
  const [notice, setNotice] = useState('')
  const [ready, setReady] = useState(false)
  const resume = resumes.find(item => item.id === resumeId)
  const resumeText = resume?.review?.rawText ?? resume?.extracted.text ?? ''

  useEffect(() => {
    let active = true
    void Promise.all([listResumeDocuments(), loadBossWorkspace(), loadBossGreetingTemplate()]).then(([documents, saved, greetingTemplate]) => {
      if (!active) return
      setResumes(documents)
      setTemplate(greetingTemplate ?? '')
      const source = documents.find(item => item.id === saved?.resumeId)
      setResumeId(source?.id ?? documents[0]?.id ?? '')
      if (saved) {
        setTarget(saved.target)
        if (source?.updatedAt === saved.resumeUpdatedAt && (source.review?.rawText ?? source.extracted.text) === saved.resumeText) { setDrafts(saved.drafts); setImages(saved.images) }
        else setNotice('简历版本已变化，请重新准备招呼语。')
      }
      setReady(true)
    }).catch(() => { if (active) setError('简历或草稿读取失败，请重新打开页面。') })
    try { setConnection(restoreBossConnection()) } catch { setError('本机连接已失效，请使用服务新输出的链接。') }
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!focusBatch.current || !drafts.length) return
    focusBatch.current = false
    batchPanel.current?.focus()
  }, [drafts])
  useEffect(() => {
    const next = images.map(file => URL.createObjectURL(file)); setUrls(next)
    return () => next.forEach(url => URL.revokeObjectURL(url))
  }, [images])
  useEffect(() => {
    if (!connection) return
    let active = true, timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try { const value = await bossRequest<BossStatus>(connection, '/status'); if (active) { setStatus(value); setConnectionError(value.error || '') } }
      catch (failure) { if (active) { setStatus(null); setConnectionError(failure instanceof Error ? failure.message : '无法连接本机服务') } }
      if (active) timer = setTimeout(poll, 3000)
    }
    void poll()
    return () => { active = false; clearTimeout(timer) }
  }, [connection])

  const run = async (action: () => Promise<void>, onError = setError) => {
    setBusy(true); setError(''); setNotice('')
    try { await action() } catch (failure) { onError(failure instanceof Error ? failure.message : '操作失败') } finally { setBusy(false) }
  }
  const request = <T,>(path: string, body?: unknown) => {
    if (!connection) throw new Error('先连接本机浏览器服务。')
    return bossRequest<T>(connection, path, body)
  }
  const invalidate = () => { setDrafts([]); setNotice(''); setDraftFeedback(null); setPreparationError('') }
  const readJobs = (query?: string) => run(async () => {
    setRead(null); setSelected([]); invalidate()
    const result = query
      ? await request<BossJobRead>('/search', { query })
      : await request<BossJobRead>('/jobs')
    if (!result.state) throw new Error('请重启本机 BOSS 服务，再打开终端新输出的工作台链接。')
    if (result.state === 'ready') {
      if (query && query !== result.query) {
        setNotice('BOSS 正在切换搜索结果，列表出现后可点「读取岗位」。')
        return
      }
      setRead(result)
      setSelected(result.jobs.length <= BOSS_BATCH_LIMIT ? result.jobs.map(job => job.url) : [])
      return
    }
    if (result.state === 'login' || result.state === 'verification' || result.state === 'unsupported') throw new Error(result.message)
    setNotice(result.message)
  })
  const prepare = () => run(async () => {
    if (!read) return
    setPreparationError('')
    const greeting = bossGreetingTemplateSchema.safeParse(template)
    if (!greeting.success) throw new Error(greeting.error.issues[0].message)
    let attachments = images
    if (!attachments.length && resume?.originalFile && (resume.originalFile.type === 'application/pdf' || /\.pdf$/i.test(resume.originalFile.name))) {
      attachments = await renderResumePdfImages(resume.originalFile)
      setImages(attachments)
    }
    const metadata = await describeBossImages(attachments)
    const result = await request<ReturnType<typeof prepareBossApplications>>('/prepare', { readId: read.readId, target, resumeText, selectedUrls: selected, images: metadata, greetingTemplate: greeting.data })
    focusBatch.current = result.prepared.length > 0
    setDrafts(result.prepared)
    setDraftFeedback(null)
    setNotice(result.prepared.length ? `已准备 ${result.prepared.length} 个岗位、${attachments.length} 张简历图片。` : '所选岗位未匹配当前方向。请调整关键词或重新选择岗位。')
  }, setPreparationError)
  const saveTemplate = () => run(async () => {
    const value = bossGreetingTemplateSchema.safeParse(template)
    if (!value.success) {
      setTemplateMessage({ text: value.error.issues[0].message, failed: true })
      return
    }
    try {
      await saveBossGreetingTemplate(value.data)
      setTemplateMessage({ text: value.data ? '已保存为默认草稿模板。' : '已恢复系统草稿模板。' })
    } catch {
      setTemplateMessage({ text: '模板保存失败。本次准备仍可使用上面的文字。', failed: true })
    }
  })
  const saveDrafts = () => run(async () => {
    if (!resume) return
    await saveBossWorkspace({ target, resumeId, resumeUpdatedAt: resume.updatedAt, resumeText, drafts, images, savedAt: Date.now() })
    setNotice('已保存准备草稿。尚未发送，不计入投递记录。')
  })
  const editGreeting = (url: string, greeting: string, generated?: { evidence: string; jobDescription: string }) => {
    setDrafts(items => items.map(item => item.url === url ? {
      ...item, greeting,
      ...(generated && { evidence: generated.evidence, description: generated.jobDescription, descriptionSource: 'detail' as const,
        checks: [generated.evidence ? '已按完整 JD 生成，请核对消息内容。' : '完整 JD 中暂未找到可引用的简历经历。'] }),
      steps: item.steps.map(step => step.type === 'greeting' ? { ...step, text: greeting } : step),
    } : item))
  }
  const generateGreeting = (draft: BossDraft) => run(async () => {
    setDraftFeedback({ url: draft.url, message: '正在读取 JD 并生成招呼语…' })
    try {
      let jobDescription = draft.descriptionSource === 'detail' ? draft.description : undefined
      if (!jobDescription && read) {
        const detail = await request<BossInspection>('/inspect-job', { readId: read.readId, url: draft.url })
        if (detail.matched && !detail.blockers.length) jobDescription = detail.description
        else throw new Error(detail.blockers[0] || '未能核对该岗位的完整 JD。')
      }
      if (!jobDescription) throw new Error('请先重新读取该岗位。')
      const response = await fetch('/api/boss/greeting', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(55_000),
        body: JSON.stringify({ company: draft.company, title: draft.title, jobDescription, resumeText, llm: getLlmSettings() ?? undefined }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '生成招呼语失败。')
      editGreeting(draft.url, result.greeting, { evidence: result.evidence, jobDescription })
      setDraftFeedback({ url: draft.url, message: '草稿已更新，可以继续编辑或复制。' })
    } catch (failure) {
      setDraftFeedback({ url: draft.url, message: failure instanceof Error && failure.name !== 'TimeoutError' ? failure.message : '生成招呼语超时，请重试。', failed: true })
    }
  })
  const copyGreeting = async (draft: BossDraft) => {
    try {
      await navigator.clipboard.writeText(draft.greeting)
      setDraftFeedback({ url: draft.url, message: '已复制招呼语。' })
    } catch {
      setDraftFeedback({ url: draft.url, message: '复制失败，可以选中草稿文字手动复制。', failed: true })
    }
  }
  const inputClass = 'w-full border border-line bg-surface px-3 py-2 text-body disabled:opacity-50'
  return <div className="boss-workspace flex min-h-0 flex-1 flex-col overflow-y-auto">
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 md:p-6">
      <BossBrowserConnection connection={connection} status={status} busy={busy} onConnection={value => { setConnection(value); setStatus(null); setConnectionError('') }} onStatus={setStatus} onCommand={run} />
      {(error || connectionError) && <p role="alert" className="border border-line bg-danger-soft p-3 text-body text-danger">{error || connectionError}</p>}
      {!read && notice && <p role="status" className="text-body text-text-secondary">{notice}</p>}
      <section className="grid gap-4 border border-line p-4 md:grid-cols-2">
        <h2 className="md:col-span-2">选择简历和目标岗位</h2>
        <label className="space-y-2 text-label"><span>投递简历</span><select className={inputClass} value={resumeId} disabled={!ready || busy} onChange={event => { setResumeId(event.target.value); setImages([]); invalidate() }}>{!resumes.length && <option value="">先到简历库新建或导入</option>}{resumes.map(item => <option key={item.id} value={item.id}>{item.sourceFile}</option>)}</select></label>
        <label className="space-y-2 text-label"><span>岗位关键词</span><input className={inputClass} value={target} maxLength={120} disabled={busy} placeholder="例如：全栈开发、产品经理" onChange={event => { setTarget(event.target.value); setRead(null); setSelected([]); invalidate() }} /></label>
        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <Button disabled={busy || !status?.ready || !target.trim()} onClick={() => void readJobs(target.trim())}>官网搜索</Button>
          <Button variant="secondary" disabled={busy || !status?.ready} onClick={() => void readJobs()}>读取岗位</Button>
        </div>
      </section>
      {connection && <BossLivePreview connection={connection} connected={!!status?.ready} />}
      {read && <section className="border border-line"><h2 className="border-b border-line px-4 py-3 text-section font-medium">选择岗位 · {read.jobs.length}</h2><div className="max-h-72 divide-y divide-line overflow-y-auto">{read.jobs.map(job => <label key={job.url} className="flex items-start gap-3 p-3 text-body"><input type="checkbox" className="mt-1" checked={selected.includes(job.url)} disabled={busy} onChange={event => { setSelected(items => event.target.checked ? [...items, job.url] : items.filter(url => url !== job.url)); invalidate() }} /><span className="flex-1">{job.title}<span className="ml-3 text-label text-text-secondary">{job.company}</span></span><a href={job.url} target="_blank" rel="noreferrer" className="text-label underline">查看官网</a></label>)}</div></section>}
      {read && <BossJobDetails connection={connection} readId={read.readId} jobs={read.jobs.filter(job => selected.includes(job.url))} disabled={busy || !status?.ready} onBusy={setBusy} onChanged={() => setDrafts([])} />}
      <section className="space-y-4 border border-line p-4">
        <h2>准备投递材料</h2>
        <label className="block text-label">简历图片（选填）<input className="mt-2 block w-full text-label" type="file" accept="image/png,image/jpeg" multiple disabled={busy} onChange={event => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          void run(async () => { await describeBossImages(files); setImages(files); invalidate() })
        }} /></label>
        <p className="text-label text-text-secondary">PDF 简历会自动转成图片。也可以自己上传，最多 3 张。</p>
        {urls.length > 0 && <div className="flex gap-3 overflow-x-auto">{urls.map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer"><img src={url} alt={images[index]?.name ?? '简历图片'} className="h-48 w-auto border border-line object-contain" /></a>)}</div>}
        <details className="space-y-3 text-label">
          <summary className="cursor-pointer font-medium">默认草稿模板</summary>
          <label className="block space-y-2"><span>招呼语模板</span>
            <textarea value={template} maxLength={600} disabled={!ready || busy} className={inputClass} rows={2}
              placeholder="你好，想了解一下{岗位}这个机会，方便聊两句吗？"
              onChange={event => { setTemplate(event.target.value); setTemplateMessage(null) }} />
          </label>
          <p className="text-text-secondary">可填写 { '{公司}、{岗位}' }。用于准备草稿，BOSS 账号默认招呼在官网设置。</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" disabled={!ready || busy} onClick={() => void saveTemplate()}>保存为默认</Button>
            {templateMessage && <span role={templateMessage.failed ? 'alert' : 'status'} className={templateMessage.failed ? 'text-danger' : undefined}>{templateMessage.text}</span>}
          </div>
        </details>
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={busy || !read || !resumeText || !target.trim() || !selected.length || selected.length > BOSS_BATCH_LIMIT || !status?.ready} onClick={() => void prepare()}>准备投递</Button>
          {read && <span className="text-label text-text-secondary">已选 {selected.length} / {BOSS_BATCH_LIMIT} 个岗位。准备后核对本批投递。</span>}
        </div>
        {read && (selected.length === 0 || selected.length > BOSS_BATCH_LIMIT) && <p className="text-label text-text-secondary">请在上方勾选 1–{BOSS_BATCH_LIMIT} 个岗位。</p>}
        {preparationError && <p role="alert" className="text-body text-danger">{preparationError}</p>}
        {read && notice && <p role="status" className="text-body text-text-secondary">{notice}</p>}
      </section>
      <div ref={batchPanel} tabIndex={-1} aria-label="核对本批投递">
        <BossBatchPanel connection={connection} connected={!!status?.ready} drafts={drafts} images={images} onRunning={setBatchBusy} disabled={busy} />
      </div>
      {drafts.length > 0 && <BossGreetingDrafts drafts={drafts} connection={connection}
        connected={!!status?.ready} browserName={status?.backend === 'ego' ? 'ego' : 'Chrome'} busy={busy}
        canGenerate={draft => !!resumeText && (draft.descriptionSource === 'detail' && !!draft.description || !!read && !!status?.ready)}
        feedback={draftFeedback} onEdit={editGreeting} onGenerate={draft => void generateGreeting(draft)} onCopy={draft => void copyGreeting(draft)}
        onSave={() => void saveDrafts()} onBusy={setBusy} />}
    </div>
  </div>
}
