'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, FileText, X } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { RESUME_TEMPLATES, templateLabel, DEFAULT_RESUME_TEMPLATE, type ResumeTemplateId } from '@/domain/resume-template'
import { sameResumeStyle } from '@/domain/resume-style'
import type { ResumePdfArtifact } from './lib/resume-pdf'
import type { WordOptions } from './lib/resume-word-export'
import { useSourceResumePhotos } from './hooks/use-source-resume-photos'
import { downloadResumeFile } from './lib/resume-revision'

type Props = Omit<WordOptions, 'appliedStyle'> & {
  artifact?: ResumePdfArtifact | null
  original?: File
  compact?: boolean
  disabled?: boolean
  draftExists?: boolean
  currentDraft?: boolean
  pagesWithoutText?: number[]
}

export function WordExportButton(props: Props) {
  const [open, setOpen] = useState(false)
  const label = props.compact ? '导出 Word ' + props.sourceFile : '导出 Word'
  return <>
    <button type="button" className={props.compact ? 'word-trigger word-compact' : 'word-trigger'} aria-label={label}
      aria-haspopup="dialog" title={label} disabled={props.disabled || !props.text.trim()} onClick={() => setOpen(true)}>
      <FileText size={15} />{!props.compact && <span>导出</span>}Word
    </button>
    {open && createPortal(<WordDialog {...props} onClose={() => setOpen(false)} />, document.body)}
  </>
}

function WordDialog({ text, sourceFile, template, style, photo, original, artifact, draftExists, currentDraft, pagesWithoutText, onClose }: Props & { onClose: () => void }) {
  const current = template && template !== 'original' ? template : DEFAULT_RESUME_TEMPLATE
  const [selected, setSelected] = useState<ResumeTemplateId>(current)
  const active = RESUME_TEMPLATES.find(t => t.id === selected)!
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [omit, setOmit] = useState(false)
  const [choice, setChoice] = useState<number>()
  const images = useSourceResumePhotos(photo === undefined ? original : undefined, photo ?? undefined)
  const chosen = omit ? null : photo ?? images.photos[choice ?? 0]
  const unresolved = !omit && (images.loading || !!images.error || (images.photos.length > 1 && choice === undefined))
  const download = async () => {
    if (busy || unresolved) return
    setBusy(true)
    setError('')
    try {
      const { exportResumeWord } = await import('./lib/resume-word-export')
      let appliedStyle = artifact?.inputText === text && artifact.template === selected && sameResumeStyle(artifact.style, style) && !omit
        ? artifact.appliedStyle : undefined
      if (style?.fitOnePage && !appliedStyle) {
        const { createResumePdf } = await import('./lib/resume-pdf')
        // Word can still display system glyphs missing from the embedded PDF font.
        appliedStyle = await createResumePdf(text, sourceFile, undefined, selected, chosen, style).then(pdf => pdf.appliedStyle, () => undefined)
      }
      const file = await exportResumeWord({ text, sourceFile, template: selected, style, appliedStyle, photo: chosen })
      downloadResumeFile(file)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '生成 Word 失败，请重试。')
    } finally { setBusy(false) }
  }
  return <Dialog open onClose={() => { if (!busy) onClose() }} label="导出可编辑的 Word" panelClassName="word-dialog">
    <header><strong>导出可编辑的 Word</strong><button type="button" disabled={busy} aria-label="关闭 Word 导出" onClick={onClose}><X size={18} /></button></header>
    <div className="word-options">
      <div className="word-summary"><img width="84" height="119" alt={templateLabel(active) + '样张'} src={'/resume-templates/' + active.id + '.webp'} />
        <div><p className="truncate" title={sourceFile}>{sourceFile}</p>
          <p>{currentDraft ? '包含当前修改，保留暂存稿' : draftExists ? '仅导出已保存的版本，请在编辑器中导出暂存稿。' : '正文可编辑 · DOCX'}</p>
          <label>排版模板<select aria-label="Word 排版模板" disabled={busy} value={selected} onChange={e => setSelected(e.target.value as ResumeTemplateId)}>
            {RESUME_TEMPLATES.map(t => <option key={t.id} value={t.id}>{templateLabel(t)}</option>)}
          </select></label>
        </div>
      </div>
      {template === 'original' && <p>将按所选模板重排 PDF 中读到的文字。原 PDF 的背景、装饰和固定位置不会复制到 Word。</p>}
      {!!pagesWithoutText?.length && <p className="text-warning">原文件第 {pagesWithoutText.slice(0, 5).join('、')} 页未识别到文字，请检查是否已补全。</p>}
      {images.loading && <p role="status">正在读取照片…</p>}
      {images.error && <p role="alert">{images.error}</p>}
      {images.photos.length > 1 && <label>选择照片<div className="word-photos">{images.photos.map((image, i) =>
        <button key={i} aria-label={'照片 ' + (i + 1)} type="button" disabled={busy} aria-pressed={!omit && choice === i} onClick={() => { setChoice(i); setOmit(false) }}><img src={image.dataUrl} alt="" /></button>)}</div></label>}
      {(images.photos.length > 0 || images.error) && <label className="word-omit"><input type="checkbox" disabled={busy} checked={omit} onChange={e => setOmit(e.target.checked)} />不导出照片</label>}
      <p className="word-note">尽量沿用当前字体、颜色和间距。Word 会根据本机字体重新换行、分页，投递前请打开核对。</p>
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>
    <footer><Button variant="ghost" disabled={busy} onClick={onClose}>取消</Button><Button disabled={unresolved} loading={busy} onClick={() => { void download() }}><Download size={15} />下载 Word</Button></footer>
  </Dialog>
}
