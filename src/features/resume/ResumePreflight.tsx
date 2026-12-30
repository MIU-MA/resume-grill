'use client'

import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, ChevronRight, Loader2, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { checkResumePreflight, type ResumePreflightInput } from './lib/resume-preflight'

export function ResumePreflight({ text, baseText, artifact, pagesWithoutText, compact, onFit }: ResumePreflightInput & { compact?: boolean; onFit?: () => void }) {
  const [open, setOpen] = useState(false)
  const issues = useMemo(() => artifact?.inputText === text
    ? checkResumePreflight({ text, baseText, artifact, pagesWithoutText })
    : null, [text, baseText, artifact, pagesWithoutText])
  if (!text.trim()) return null
  if (!issues || !artifact) return <span className="inline-flex items-center gap-1 text-meta text-text-tertiary"><Loader2 size={13} className="animate-spin" />检查中</span>

  const warning = issues.length > 0
  const label = warning ? '导出检查 · ' + issues.length + ' 项待核对' : '导出检查通过'
  const Icon = warning ? TriangleAlert : CheckCircle2
  const close = () => setOpen(false)
  return <>
    <button type="button" aria-haspopup="dialog" aria-label={label} title="查看导出前检查" onClick={() => setOpen(true)}
      className={'inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-1.5 py-1.5 text-label font-medium hover:bg-surface-hover ' + (warning ? 'text-warning' : 'text-success')}>
      <Icon size={14} aria-hidden />
      {compact ? warning ? '待核对 ' + issues.length + ' 项' : '检查通过' : label}
      <ChevronRight size={13} aria-hidden />
    </button>
    {open && createPortal(<Dialog open onClose={close} label="导出前检查" panelClassName="flex max-h-[85dvh] w-[min(480px,calc(100%-32px))] flex-col border border-line-strong bg-surface shadow-card">
      <header className="flex flex-none items-center justify-between border-b border-line py-3 pl-5 pr-3">
        <strong className="text-section text-text-primary">导出前检查</strong>
        <Button variant="ghost" aria-label="关闭导出检查" className="h-8 w-8 p-0" onClick={close}><X size={16} /></Button>
      </header>
      <div className="min-h-0 overflow-y-auto px-5 py-4 text-body">
        <p className={'m-0 flex items-center gap-2 font-medium ' + (warning ? 'text-warning' : 'text-success')}>
          <Icon size={17} aria-hidden />{warning ? issues.length + ' 项建议核对' : '未发现明显问题'}
          <span className="ml-auto text-meta font-normal text-text-tertiary">{artifact.pageCount} 页</span>
        </p>
        {warning ? <ul className="m-0 mt-2 list-none divide-y divide-line p-0">
          {issues.map(issue => <li key={issue.code + '-' + issue.page} className="py-3">
            <strong className="font-medium text-text-primary">{issue.page && <span className="mr-2 text-label text-info">第 {issue.page} 页</span>}{issue.title}</strong>
            <p className="m-0 mt-1 text-label leading-relaxed text-text-secondary">{issue.detail}</p>
          </li>)}
        </ul> : <p className="mb-3 mt-2 text-label leading-relaxed text-text-secondary">已检查联系方式、空标题、文字边界和重叠情况。请再确认电话、邮箱和网址准确无误。</p>}
        <p className="m-0 bg-surface-soft px-3 py-2 text-label leading-relaxed text-text-secondary">
          {artifact.template === 'original' ? '原排版仅检查能定位到的文字。请对照原 PDF 核对图片和未识别的内容。' :
            '检查依据当前正文和 PDF 排版位置。' + (baseText ? '原稿对照以导入时读到的文字为准。' : '')}
        </p>
      </div>
      <div className="flex flex-none justify-end border-t border-line px-5 py-3">
        {onFit && artifact.pageCount > 1 && !artifact.style?.fitOnePage && artifact.template !== 'original' &&
          <Button className="mr-2" variant="secondary" onClick={() => { close(); onFit() }}>一键适配一页</Button>}
        <Button onClick={close}>{warning ? '返回核对' : '完成'}</Button>
      </div>
    </Dialog>, document.body)}
  </>
}
