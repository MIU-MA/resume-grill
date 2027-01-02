'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Eye, FileText, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PdfPages } from './PdfPages'
import { changedRevisionRanges, editableRevisionRange, findRevisionTargets, mapRevisionTarget } from './lib/revision-ranges'
import type { ResumePdfArtifact, PdfTextBlock } from './lib/resume-pdf'
import { downloadResumeFile } from './lib/resume-revision'
import type { ResumeTemplateId } from '@/domain/resume-template'

type Selection = { start: number; end: number; snapshot: string; original: string }
type Props = {
  baseText: string
  text: string
  artifact: ResumePdfArtifact | null
  previous: ResumePdfArtifact | null
  loading: boolean
  error: string | null
  disabled: boolean
  request?: { evidence: string; time: number } | null
  onChange: (text: string) => void
  onRetry: () => void
  onLoadOriginal?: () => Promise<File | undefined>
  layout?: ResumeTemplateId
}

export function ResumeDocumentEditor({ baseText, text, artifact, previous, loading, error, disabled, request, onChange, onRetry, onLoadOriginal, layout }: Props) {
  const [view, setView] = useState<'draft' | 'original'>('draft')
  const [original, setOriginal] = useState<File | null>(null)
  const [originalError, setOriginalError] = useState('')
  const [originalLoading, setOriginalLoading] = useState(false)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [matches, setMatches] = useState<ReturnType<typeof findRevisionTargets>>([])
  const [notice, setNotice] = useState('')
  const editor = useRef<HTMLTextAreaElement>(null)
  const latest = useRef(text)
  latest.current = text
  const active = selection?.snapshot === text ? selection : null
  const selectedStart = active?.start
  const shown = artifact ?? previous
  const changedRanges = useMemo(() => changedRevisionRanges(baseText, text), [baseText, text])
  const originalAction = useRef(false)

  useEffect(() => {
    if (!request) return
    const current = latest.current
    const targets = findRevisionTargets(baseText, request.evidence).flatMap(target => {
      const mapped = mapRevisionTarget(baseText, current, target)
      const range = mapped ? editableRevisionRange(current, mapped) : null
      return range ? [{ ...range, text: current.slice(range.start, range.end), line: target.line }] : []
    })
    setView('draft')
    setMatches(targets.length > 1 ? targets : [])
    setNotice(targets.length ? '' : '没找到对应段落，可以直接点击预览中的文字修改。')
    setSelection(targets.length === 1 ? { start: targets[0].start, end: targets[0].end, snapshot: current, original: targets[0].text } : null)
  }, [request, baseText])
  useEffect(() => { if (selectedStart !== undefined) editor.current?.focus({ preventScroll: true }) }, [selectedStart])

  const select = (block: Pick<PdfTextBlock, 'start' | 'end'>) => {
    const range = editableRevisionRange(text, block)
    setSelection({ ...range, snapshot: text, original: text.slice(range.start, range.end) })
    setMatches([])
    setNotice('')
  }
  const change = (replacement: string) => {
    if (!active || disabled) return
    const next = text.slice(0, active.start) + replacement + text.slice(active.end)
    setSelection({ ...active, end: active.start + replacement.length, snapshot: next })
    onChange(next)
  }
  const showOriginal = async () => {
    setView('original')
    if (original || !onLoadOriginal || originalAction.current) return
    originalAction.current = true
    setOriginalLoading(true)
    setOriginalError('')
    try {
      const file = await onLoadOriginal()
      if (!file) throw new Error('这份简历没有保存原文件。')
      setOriginal(file)
    } catch (cause) { setOriginalError(cause instanceof Error ? cause.message : '原文件读取失败。') }
    finally { originalAction.current = false; setOriginalLoading(false) }
  }

  return <section className="resume-document-editor flex h-full min-h-0 min-w-0 flex-col border-l border-line bg-surface-soft" aria-label="简历 PDF 编辑与预览">
    <header className="preview-tools">
      <strong><Eye size={15} />简历预览</strong>
      <span className="preview-tip">{view === 'original' ? '只读' : layout === 'original' ? '点文字修改，保留原排版' : '点文字修改，自动换行'}</span>
      <div className="edit-modes">
      <button type="button" aria-pressed={view === 'draft'} onClick={() => setView('draft')} className={`text-label ${view === 'draft' ? 'font-semibold text-text-primary' : 'text-text-tertiary'}`}>新稿</button>
      {onLoadOriginal && <button type="button" aria-pressed={view === 'original'} onClick={() => { void showOriginal() }} className={`text-label ${view === 'original' ? 'font-semibold text-text-primary' : 'text-text-tertiary'}`}>原文件</button>}
      </div>
      {view === 'draft' && <span role="status" className="flex items-center gap-1 text-meta text-text-tertiary">{loading ? <><Loader2 size={12} className="animate-spin" />更新中</> : artifact ? `${artifact.pageCount} 页` : ''}</span>}
    </header>
    {view === 'draft' && <>
      {notice && <p role="status" className="m-0 px-4 py-2 text-body text-text-secondary">{notice}</p>}
      {matches.length > 0 && <div className="max-h-40 flex-none overflow-y-auto border-b border-line p-3 text-body"><p className="mt-0">这段话出现了多次，选一处修改。</p>{matches.map(target => <button key={target.start} type="button" disabled={disabled} className="mb-2 block w-full border border-line bg-surface p-2 text-left" onClick={() => select(target)}>第 {target.line} 行 · {target.text}</button>)}</div>}
      {active && <div className="flex-none border-b border-line bg-surface p-3">
        <div className="mb-2 flex items-center justify-between"><span className="text-meta font-medium">编辑选中段落</span><Button variant="ghost" className="h-7 px-2 text-label" onClick={() => setSelection(null)}><Check size={12} />完成</Button></div>
        <textarea ref={editor} aria-label="修改选中段落" disabled={disabled} value={text.slice(active.start, active.end)} onChange={event => change(event.target.value)} className="block max-h-52 min-h-24 w-full resize-y border border-line-strong bg-white p-3 text-label leading-relaxed focus:border-brand focus:outline-brand" />
        <button type="button" disabled={disabled || text.slice(active.start, active.end) === active.original} className="mt-2 flex items-center gap-1 text-label text-text-secondary disabled:opacity-40" onClick={() => change(active.original)}><RotateCcw size={12} />撤销本次修改</button>
      </div>}
    </>}
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden preview-body">
      {view === 'draft' ? <>
        {error && <p role="alert" className="border border-danger bg-danger-soft p-3 text-body text-danger">{error}{shown && ' 下方仍是上一次成功生成的预览。' }<button type="button" className="ml-2 underline" onClick={onRetry}>重试预览</button></p>}
        {shown ? <PdfPages file={shown.file} artifact={shown} disabled={disabled || !artifact} selectedStart={active?.start} changedRanges={artifact ? changedRanges : undefined} onSelect={select} /> : !error && <p role="status" className="text-meta text-text-tertiary">{text.trim() ? '正在生成 PDF 预览…' : '填写简历内容后显示预览。'}</p>}
      </> : original ? original.name.toLowerCase().endsWith('.pdf') ? <PdfPages file={original} /> : <div className="border border-line bg-surface p-4 text-body leading-relaxed"><FileText size={18} /><p>{original.name}</p><p>下载后可查看原文，切回「新稿」可预览 PDF。</p><Button variant="secondary" className="text-label" onClick={() => downloadResumeFile(original)}>下载原文件</Button></div>
        : <p role={originalError ? 'alert' : 'status'} className={`text-body ${originalError ? 'text-danger' : 'text-text-secondary'}`}>{originalLoading ? '正在读取原文件…' : originalError || '暂无原文件。'}{originalError && <button className="ml-2 underline" onClick={() => { void showOriginal() }}>重试</button>}</p>}
    </div>
  </section>
}
