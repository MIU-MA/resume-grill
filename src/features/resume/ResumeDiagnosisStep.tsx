'use client'

import { useState, type ReactNode } from 'react'
import { Loader2, RefreshCw, Settings } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { DiagnosisExportButton, DiagnosisToolbar, ResumeDiagnosisReport } from './ResumeDiagnosisReport'
import type { useResumeDiagnosis } from '@/features/resume/hooks/use-resume-diagnosis'

type Props = {
  diagnosis: ReturnType<typeof useResumeDiagnosis>
  configured: boolean
  demo: boolean
  analyzing: boolean
  jobDescription: string
  onJobDescriptionChange: (value: string) => void
  onConfigure: () => void
  onEdit?: () => void
  revisionPending?: boolean
  renderIssueEditor?: (evidence: string) => ReactNode
  onIssueSelect?: (evidence: string) => void
}

export function ResumeDiagnosisStep({ diagnosis, configured, demo, analyzing, jobDescription, onJobDescriptionChange, onConfigure, onEdit, revisionPending = false, renderIssueEditor, onIssueSelect }: Props) {
  const [jobOpen, setJobOpen] = useState(false)
  const actions = <>
    <Button className="h-8 px-2.5 text-label" variant="ghost" disabled={analyzing || revisionPending} aria-expanded={jobOpen} onClick={() => setJobOpen(!jobOpen)}>岗位描述{jobDescription.trim() ? ' · 已填写' : ''}</Button>
    {configured || demo ? (
      <Button className="h-8 px-2.5 text-label" variant="ghost" disabled={diagnosis.loading || analyzing || revisionPending} title={revisionPending ? '请先保存新稿或放弃修改' : undefined} onClick={() => { void diagnosis.generate() }}>
        {diagnosis.loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        {diagnosis.loading ? '检查中' : diagnosis.report || diagnosis.stale ? '重新检查' : '开始检查'}
      </Button>
    ) : <Button className="h-8 px-2.5 text-label" variant="secondary" disabled={analyzing} onClick={onConfigure}><Settings size={14} />配置模型</Button>}
    {diagnosis.loading && <Button className="h-8 px-2.5 text-label" variant="ghost" onClick={diagnosis.cancel}>取消</Button>}
    {diagnosis.report && <DiagnosisExportButton diagnosis={diagnosis.report} />}
  </>
  const notice = <>
    {jobOpen && <label className="block flex-none border-b border-line bg-surface-soft px-4 py-4 text-label text-text-secondary sm:px-6">
      目标岗位描述（可选）
      <textarea className="mt-2 block h-24 w-full resize-none border border-line-strong bg-white p-3 text-label leading-relaxed focus:border-brand focus:outline-brand" value={jobDescription} maxLength={12000} disabled={analyzing || revisionPending} onChange={(event) => onJobDescriptionChange(event.target.value)} placeholder="粘贴岗位要求，填写后重新检查。" />
    </label>}
    {diagnosis.loading && <div role="status" className="flex flex-none items-center gap-2 border-b border-line px-6 py-3 text-body text-text-secondary"><Loader2 size={14} className="animate-spin" />正在检查简历…</div>}
    {diagnosis.error && <p role="alert" className="m-0 flex-none border-b border-line px-6 py-3 text-body leading-relaxed text-danger">{diagnosis.error}</p>}
    {diagnosis.stale && !diagnosis.loading && <p role="status" className="m-0 flex-none border-b border-line px-6 py-3 text-body text-text-secondary">简历已修改，可以重新检查。</p>}
  </>

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label="简历检查">
      <DiagnosisToolbar diagnosis={diagnosis.report ?? undefined} actions={actions} />
      {notice}
      {diagnosis.report ? <div className="min-h-0 flex-1"><ResumeDiagnosisReport diagnosis={diagnosis.report} showToolbar={false} renderIssueEditor={renderIssueEditor} onIssueSelect={onIssueSelect} /></div>
        : !diagnosis.loading && <div className="min-h-0 flex-1 overflow-y-auto diagnosis-intro px-6 py-6 text-body leading-relaxed text-text-secondary">
          {diagnosis.stale ? '重新检查后，建议会显示在这里。' : configured || demo ? '点击「开始检查」获取建议。想看岗位匹配情况，可以先填岗位描述。' : '可以先自己检查这三项。需要 AI 建议时，再配置模型。'}
          {!configured && !demo && !diagnosis.stale && <div className="mt-5 text-text-primary">
            <h3 className="mb-3 text-section font-semibold">投递前自查</h3>
            {[
              ['联系方式', '手机号和邮箱是否正确？作品链接能否打开？'],
              ['个人贡献', '课程项目、社团活动或工作经历中，哪些任务是你亲自完成的？'],
              ['结果与证据', '用交付的作品、观察到的变化或反馈说明结果。没有可靠数据时，不必硬凑数字。'],
            ].map(([label, hint]) => <div key={label} className="border-t border-line py-3">
              <strong className="font-medium">{label}</strong>
              <p className="mt-1 leading-relaxed text-text-secondary">{hint}</p>
            </div>)}
            {onEdit && <Button className="mt-2" variant="secondary" disabled={analyzing} onClick={onEdit}>去修改简历</Button>}
          </div>}
        </div>}
    </section>
  )
}
