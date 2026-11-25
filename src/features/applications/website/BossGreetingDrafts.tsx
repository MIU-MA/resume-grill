'use client'

import { Button } from '@/components/ui/Button'
import { BossDraftFill } from './BossDraftFill'
import type { BossConnection } from './lib/boss-client'
import type { BossDraft } from './lib/boss-workspace-storage'

export type GreetingFeedback = { url: string; message: string; failed?: boolean }

export function BossGreetingDrafts({ drafts, connection, connected, browserName, busy, canGenerate, feedback, onEdit, onGenerate, onCopy, onSave, onBusy }: {
  drafts: BossDraft[]
  connection: BossConnection | null
  connected: boolean
  browserName: string
  busy: boolean
  canGenerate: (draft: BossDraft) => boolean
  feedback: GreetingFeedback | null
  onEdit: (url: string, text: string) => void
  onGenerate: (draft: BossDraft) => void
  onCopy: (draft: BossDraft) => void
  onSave: () => void
  onBusy: (busy: boolean) => void
}) {
  return <section className="space-y-4 border border-line p-4" aria-label="招呼语草稿">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-section font-medium">招呼语草稿 · {drafts.length}</h2>
      <Button variant="secondary" disabled={busy} onClick={onSave}>保存草稿</Button>
    </div>
    <p className="text-body text-text-secondary">可以复制到 BOSS，或填入已有会话。AI 生成会将简历文字和完整 JD 发给你设置的模型。</p>
    {drafts.map(draft => <article key={draft.url} className="space-y-2 border-t border-line pt-4">
      <div className="flex justify-between gap-3">
        <h3 className="text-body font-medium">{draft.company} · {draft.title}</h3>
        <a className="text-label underline" href={draft.url} target="_blank" rel="noreferrer">打开岗位</a>
      </div>
      <textarea aria-label={`${draft.title}招呼语`} className="min-h-24 w-full border border-line bg-surface px-3 py-2 text-body" maxLength={1000} disabled={busy} value={draft.greeting} onChange={event => onEdit(draft.url, event.target.value)} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={busy || !canGenerate(draft)} onClick={() => onGenerate(draft)}>按 JD 生成招呼语</Button>
        <Button variant="secondary" disabled={busy || !draft.greeting.trim()} onClick={() => onCopy(draft)}>复制招呼语</Button>
        {!canGenerate(draft) && <p className="text-label text-text-secondary">重新读取该岗位后可生成。</p>}
      </div>
      {feedback?.url === draft.url && <p role={feedback.failed ? 'alert' : 'status'} className={feedback.failed ? 'text-body text-danger' : 'text-body text-text-secondary'}>{feedback.message}</p>}
      <details className="text-label text-text-secondary">
        <summary className="cursor-pointer">引用依据与待核对项</summary>
        <p className="my-2 whitespace-pre-wrap">{draft.evidence || '未找到对应经历。'}</p>
        {draft.checks.map(check => <p key={check}>{check}</p>)}
      </details>
      <details className="text-label">
        <summary className="cursor-pointer">手动填写已有会话</summary>
        <BossDraftFill browserName={browserName} connection={connection} connected={connected} disabled={busy}
          company={draft.company} title={draft.title} url={draft.url} text={draft.greeting} onBusy={onBusy} />
      </details>
    </article>)}
  </section>
}
