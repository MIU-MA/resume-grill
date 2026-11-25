'use client'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import type { BossBatchPreview, BrowserRunSummary } from '@/domain/browser-application'
import { BOSS_BATCH_LIMIT } from '@/domain/boss-search'
import type { BossDraft } from './lib/boss-workspace-storage'
import { bossRequest, type BossConnection } from './lib/boss-client'
import { encodeBossImages } from './lib/boss-images'
import { useBossRun } from './hooks/use-boss-run'
import { saveBossBatch } from '../history/lib/boss-batch-storage'
const ACTIVE = 'boss-browser:live-batch:v1'
const BATCH_STATUS = { running: '执行中', paused: '已暂停', finished: '已结束', failed: '执行失败' } as const
export function BossBatchPanel({ connection, connected, drafts, images, onRunning, disabled = false }: { connection: BossConnection | null; connected: boolean; drafts: BossDraft[]; images: File[]; onRunning: (busy: boolean) => void; disabled?: boolean }) {
  const [preview, setPreview] = useState<BossBatchPreview | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [pending, setPending] = useState(false)
  const [recent, setRecent] = useState<BrowserRunSummary[] | null>(null)
  const [commandError, setCommandError] = useState('')
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const tracker = useBossRun(connection, ACTIVE, '/boss-batch', saveBossBatch)
  const { run, id: runId, saved, reload } = tracker
  const error = tracker.error || commandError
  const version = useRef(0), lock = useRef(false)
  const running = run?.state === 'running'
  const remaining = run?.tasks.filter(task => task.state === 'queued' && task.steps.every(step => step.state === 'pending')).length ?? 0
  useEffect(() => { setRecent(null) }, [connection])
  useEffect(() => { const current = ++version.current; setPreview(null); setConfirmed(false); return () => { version.current = current + 1 } }, [drafts, images, connection])
  useEffect(() => { onRunning(pending || running); return () => onRunning(false) }, [pending, running, onRunning])
  useEffect(() => {
    if (!preview) return
    reviewHeading.current?.focus()
    const timer = setTimeout(() => { setPreview(null); setConfirmed(false) }, Math.max(0, preview.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [preview])
  const work = async (action: () => Promise<void>) => {
    if (lock.current || !connection) return
    lock.current = true; setPending(true); setCommandError('')
    try { await action() } catch (failure) { setCommandError(failure instanceof Error ? failure.message : '批次操作失败') }
    finally { lock.current = false; setPending(false) }
  }
  const showRecent = () => work(async () => {
    if (!connection) return
    const current = version.current
    const batches = await bossRequest<BrowserRunSummary[]>(connection, '/boss-batches')
    if (version.current === current) setRecent(batches)
  })
  const openBatch = (id: string) => {
    setRecent(null); setCommandError(''); tracker.open(id)
  }
  const clearBatch = () => {
    openBatch(''); setPreview(null); setConfirmed(false)
  }
  const prepare = () => work(async () => {
    if (!connection) return
    const current = version.current
    const payload = await encodeBossImages(images)
    const jobs = drafts.map(({ url, company, title }) => ({ url, company, title, greeting: 'BOSS 账号默认招呼' }))
    const value = await bossRequest<BossBatchPreview>(connection, '/boss-batch/preview', { id: crypto.randomUUID(), jobs, images: payload })
    if (version.current === current) { if (run) openBatch(''); setPreview(value); setConfirmed(false) }
  })
  const start = () => work(async () => {
    if (!connection || !preview || !confirmed) return
    if (preview.greetingMode !== 'platform') throw new Error('请更新本机执行器，旧版本会额外发送自定义招呼语，本次未执行。')
    setPreview(null); setConfirmed(false)
    await tracker.submit(preview.batchId, () => bossRequest(connection, '/boss-batch/confirm', { id: preview.id, confirmed: true, defaultGreetingAccepted: true }))
  })
  return <section className="space-y-4 border border-line p-4" aria-label="BOSS 批量投递">
    <div><h2 className="text-section font-semibold">批量投递</h2><p className="mt-2 text-body text-text-secondary">首次沟通使用你在 BOSS 设置的默认招呼，工作台接着发送简历图片。可以先在 BOSS 核对默认招呼。</p></div>
    <div className="flex flex-wrap items-center gap-3">
      {!running && !preview && <Button disabled={disabled || (!!runId && !run) || !connection || !connected || pending || !drafts.length || drafts.length > BOSS_BATCH_LIMIT} onClick={() => void prepare()}>核对本批投递（{drafts.length} 个岗位）</Button>}
      {!running && !preview && <Button variant="secondary" disabled={!connection || disabled || pending} onClick={() => recent ? setRecent(null) : void showRecent()}>{recent ? '收起最近批次' : '查看最近批次'}</Button>}
      {!connection && <p className="text-label text-text-secondary">打开本机服务输出的工作台链接后，即可查看历史批次。</p>}
    </div>
    {recent && !preview && <div className="divide-y divide-line border-y border-line" aria-label="最近批次">
      {!recent.length && <p className="py-3 text-body text-text-secondary">本机还没有投递批次。</p>}
      {recent.map(batch => <button key={batch.id} type="button" disabled={pending || running || !!preview} onClick={() => openBatch(batch.id)} className="flex w-full flex-wrap items-center justify-between gap-2 px-2 py-3 text-left hover:bg-surface-subtle">
        <span className="text-body">{batch.companies.join('、') || 'BOSS 投递'}</span>
        <span className="text-meta text-text-secondary">{new Date(batch.createdAt).toLocaleString('zh-CN')} · {BATCH_STATUS[batch.state]} · 已核验 {batch.verified}/{batch.total}</span>
      </button>)}
    </div>}
    {drafts.length > BOSS_BATCH_LIMIT && <p className="text-label text-text-secondary">每批最多 {BOSS_BATCH_LIMIT} 个岗位，请减少所选岗位。</p>}
    {preview && <div className="space-y-4"><h3 ref={reviewHeading} tabIndex={-1} className="text-body font-medium">将联系 {preview.jobs.length} 个岗位 · 每个岗位 {preview.images.length} 张简历图片</h3><p className="text-label text-text-secondary">图片：{preview.images.map(image => image.name).join('、') || '本批只发送招呼语'}</p><div className="max-h-96 space-y-4 overflow-y-auto border-y border-line py-3">{preview.jobs.map(job => <article key={job.url}><p className="text-body font-medium">{job.company} · {job.title}</p><p className="mt-2 text-body text-text-secondary">使用 BOSS 账号默认招呼；不发送自定义草稿。</p></article>)}</div>{preview.skipped.map(job => <p key={job.url} className="text-label text-text-secondary">已排除 {job.title}：{job.reason}</p>)}<p className="text-body text-text-secondary">BOSS 的默认招呼可能包含你之前设置的岗位、到岗时间和实习时长，请先在官网确认模板内容。程序不会再追加第二条文字。</p><label className="flex items-start gap-2 text-body"><input type="checkbox" disabled={pending} checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /><span>我已核对整批岗位、账号默认招呼和图片，授权联系这些招聘方，程序不追加自定义招呼语。</span></label><Button disabled={pending || !confirmed || !connected} onClick={() => void start()}>确认并开始批量投递</Button></div>}
    {run && <div className="space-y-3"><p role="status" className="text-body font-medium">{running ? '批次执行中' : run.state === 'finished' ? '批次已结束' : run.state === 'paused' ? '批次已暂停，请核对结果' : `批次失败：${run.error ?? ''}`}{saved ? ' · 结果已写入本机记录' : ''}</p>{run.tasks.map(task => <article key={task.url} className="border-t border-line pt-3"><p className="text-body">{task.company} · {task.title} · {task.state === 'verified' ? '已投递并核验' : task.state === 'uncertain' ? '待核对，不自动重发' : task.state === 'failed' ? '失败' : task.state === 'running' ? '执行中' : '未执行'}</p><p className="mt-1 text-label text-text-secondary">{task.steps.map(step => `${step.kind === 'contact' ? '建立沟通' : step.kind === 'greeting' ? step.source === 'platform' ? '官网招呼' : '招呼语' : '图片'}：${step.state === 'verified' ? '已核验' : step.state === 'pending' ? '待执行' : '待核对'}`).join(' · ')}</p>{task.error && <p className="mt-1 text-body text-danger">{task.error}</p>}</article>)}{running && <Button variant="secondary" disabled={pending} onClick={() => void work(async () => { if (connection) await bossRequest(connection, `/boss-batch/${run.id}/stop`, {}) })}>完成当前步骤后暂停</Button>}{!running && remaining > 0 && <Button variant="secondary" disabled={pending || disabled || !connected} onClick={() => void work(async () => { if (!connection) return; const value = await bossRequest<BossBatchPreview>(connection, `/boss-batch/${run.id}/remaining`, {}); clearBatch(); setPreview(value) })}>继续未执行的 {remaining} 个岗位</Button>}{!running && <Button variant="secondary" onClick={clearBatch}>准备下一批（自动排除已联系岗位）</Button>}</div>}
    {error && <p role="alert" className="text-body text-danger">{error}</p>}
    {error && runId && <div className="flex flex-wrap gap-3">
      <Button variant="link" disabled={!connection || pending} onClick={reload}>重新读取执行状态</Button>
      {!run && <Button variant="secondary" disabled={pending} onClick={clearBatch}>关闭批次详情</Button>}
    </div>}
  </section>
}
