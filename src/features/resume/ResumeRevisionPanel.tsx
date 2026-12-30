'use client'

import { useState, type ReactNode } from 'react'
import { Download, Eye, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PdfPages } from './PdfPages'
import type { ResumePdfArtifact } from './lib/resume-pdf'

export function ResumeRevisionToolbar({ check, text, conflict, saving, draftStatus, pdfReady, error, onPreview, onSave, onDiscard }: {
  check?: ReactNode; text: string; conflict: boolean; saving: boolean; draftStatus: 'saving' | 'saved' | 'error'
  pdfReady: boolean; error: string | null; onPreview: () => void; onSave: () => void; onDiscard: () => void
}) {
  return <div className="draft-actions flex-none border-t border-line bg-surface px-4 py-2.5 sm:px-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {check}
      <span className={conflict || draftStatus === 'error' ? 'text-meta text-danger' : 'text-meta text-text-secondary'} role="status">{conflict ? '原文已在别处更新。先备份当前修改，再重新打开简历。' : draftStatus === 'error' ? '暂存失败，请保留此页并重试保存。' : draftStatus === 'saving' ? '正在暂存…' : '已暂存到此浏览器 · 保存新稿会保留原文件'}</span>
      <div className="flex flex-wrap items-center gap-1">
        <Button variant="ghost" className="h-8 px-2.5 text-text-secondary text-label" disabled={saving} onClick={onDiscard}>放弃修改</Button>
        <Button variant="ghost" className="h-8 px-2.5 text-label" disabled={saving} onClick={onPreview}><Eye size={14} />{conflict ? '查看暂存稿' : '预览与对照'}</Button>
        <Button variant="primary" className="h-8 px-3 text-label" disabled={saving || conflict || !text.trim() || text.trim().length > 20_000 || !pdfReady} onClick={onSave}>{saving ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}保存 PDF 并下载</Button>
      </div>
    </div>
    {(error || !text.trim() || text.trim().length > 20_000) && <p role="alert" className="mb-0 mt-2 text-body text-danger">{error || (!text.trim() ? '新稿内容不能为空。' : '新稿不能超过 20000 字，请删减后保存。')}</p>}
  </div>
}

export function ResumeRevisionPreview({ check, open, baseText, text, artifact, error, onClose }: { check?: ReactNode; open: boolean; baseText: string; text: string; artifact: ResumePdfArtifact | null; error: string | null; onClose: () => void }) {
  const [compare, setCompare] = useState(false)
  return <Dialog open={open} onClose={onClose} label="新稿预览" panelClassName="flex h-[90dvh] max-h-[90dvh] w-[min(960px,calc(100%-32px))] flex-col border border-line-strong bg-surface">
    <div className="flex flex-none items-center justify-between gap-3 border-b border-line px-5 py-3">
      <div className="flex flex-wrap items-center gap-1"><strong className="text-body">{compare ? '修改前后' : '新稿预览'}</strong>{check}</div>
      <div className="flex items-center gap-2"><Button variant="ghost" className="h-8 px-2 text-label" onClick={() => setCompare((value) => !value)}>{compare ? '查看新稿' : '前后对照'}</Button><Button variant="ghost" className="h-8 px-2" aria-label="关闭预览" onClick={onClose}><X size={16} /></Button></div>
    </div>
    <div className={`min-h-0 flex-1 ${compare ? 'overflow-y-auto p-5' : 'flex flex-col overflow-hidden'}`}>
      {compare ? <div className="grid gap-6 sm:grid-cols-2"><section><h3 className="mt-0 text-label font-medium text-text-tertiary">修改前</h3><p className="m-0 whitespace-pre-wrap break-words text-body leading-[1.8]">{baseText}</p></section><section><h3 className="mt-0 text-label font-medium text-text-tertiary">修改后</h3><p className="m-0 whitespace-pre-wrap break-words text-body leading-[1.8]">{text}</p></section></div>
        : artifact ? <PdfPages file={artifact.file} /> : <p role={error ? 'alert' : 'status'} className="text-body text-text-secondary">{error ?? '正在生成 PDF…'}</p>}
    </div>
  </Dialog>
}
