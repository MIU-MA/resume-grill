'use client'

import { useState } from 'react'
import { APPLICATION_STAGES, type ApplicationProgress, type ApplicationStage } from '@/domain/application-progress'
import { useConfirmation } from '@/hooks/use-confirmation'
import { useProgressDraft } from './hooks/use-progress-draft'
import { Button } from '@/components/ui/Button'
import { INTERVIEW_KINDS, type InterviewKind } from '@/domain/interview-strategy'

export function ApplicationProgressEditor({ entryId, value, disabled, onSave }: { entryId: string; value?: ApplicationProgress; disabled?: boolean; onSave: (changes: Partial<ApplicationProgress>) => Promise<void> }) {
  const { draft, change: update, clear, dirty } = useProgressDraft(entryId, value)
  const confirmation = useConfirmation()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const change = (patch: Parameters<typeof update>[0]) => { update(patch); setMessage('') }
  const discard = async () => {
    if (!await confirmation.confirm({ title: '放弃未保存的进展？', message: '本次填写的进展、日程和备注将恢复到上次保存的内容。', confirmLabel: '放弃修改' })) return
    clear()
    setMessage('')
  }
  const field = (key: 'contact' | 'interviewAt' | 'nextAction' | 'followUpAt', label: string, type = 'text') => <label className="mail-label">{label}<input className="mail-input" type={type} maxLength={300} value={draft[key]} onChange={e => change({ [key]: e.target.value })} /></label>
  return <><form className="space-y-5" onSubmit={event => {
    event.preventDefault()
    if (saving || disabled) return
    setSaving(true); setMessage('')
    const { stage, contact, interviewAt, nextAction, followUpAt, note } = draft
    void onSave({ stage, contact, interviewAt, nextAction, followUpAt, note, interviewKind: draft.interviewKind ?? 'technical' }).then(() => { clear(); setMessage('已保存。') }).catch(() => setMessage('保存失败，填写内容还在，请重试。')).finally(() => setSaving(false))
  }}>
    <fieldset disabled={disabled || saving} className="m-0 min-w-0 space-y-5 border-0 p-0">
      <div className="grid gap-4 sm:grid-cols-2"><label className="mail-label">求职进展<select className="mail-input" value={draft.stage} onChange={e => change({ stage: e.target.value as ApplicationStage })}>{Object.entries(APPLICATION_STAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
      <label className="mail-label">下一轮面试类型<select className="mail-input" value={draft.interviewKind ?? 'technical'} onChange={event => change({ interviewKind: event.target.value as InterviewKind })}>{Object.entries(INTERVIEW_KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><span className="text-meta text-text-tertiary">保存后，从此岗位准备面试时采用对应策略。</span></label>
      <details open={!!(draft.contact || draft.interviewAt || draft.followUpAt || draft.nextAction)} className="border-y border-line py-3"><summary className="cursor-pointer text-label text-text-secondary">联系人、面试和跟进安排（选填）</summary><div className="mt-4 space-y-4">
        {field('contact', '联系人')}
      <div className="grid gap-4 sm:grid-cols-2">{field('interviewAt', '下次面试时间（选填）', 'datetime-local')}{field('followUpAt', '跟进时间（选填）', 'datetime-local')}</div>
      {field('nextAction', '下一步（选填）')}
      </div></details>
      <label className="mail-label">备注（选填）<textarea className="mail-input min-h-24" maxLength={12000} value={draft.note} onChange={e => change({ note: e.target.value })} placeholder="例如：HR 已回复，等部门确认面试时间。" /></label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary">{saving ? '保存中…' : '保存进展'}</Button>
        {dirty && <Button type="button" variant="link" onClick={() => { void discard() }}>放弃修改</Button>}
      </div>
      {dirty && !message && !saving && <p className="text-label text-text-secondary">修改已暂存，切换岗位后可继续填写。保存进展后更新日程。</p>}
    </fieldset>
    {message && <p role="status" className="text-body text-text-secondary">{message}</p>}
    {!!value?.events.length && <section className="border-t border-line pt-4"><h3 className="mb-2 mt-0 text-label font-medium">进展记录</h3><ol className="space-y-2 pl-5 text-body text-text-secondary">{[...value.events].reverse().map((item, index) => <li key={index}>{new Date(item.at).toLocaleString('zh-CN')} · {APPLICATION_STAGES[item.stage]}</li>)}</ol></section>}
  </form>{confirmation.dialog}</>
}
