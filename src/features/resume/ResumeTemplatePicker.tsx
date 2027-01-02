'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown, GalleryVerticalEnd, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { RESUME_TEMPLATES, templateLabel, type ResumeTemplateId } from '@/domain/resume-template'
import type { ResumePhoto } from '@/domain/resume-photo'
import { useResumePdf } from './hooks/use-resume-pdf'
import { PdfPages } from './PdfPages'

import type { ResumeStyle } from '@/domain/resume-style'
import { TemplateCategories } from './TemplateCategories'
import { templatesFor, type TemplateCategory } from './lib/template-categories'

type Preview = { style?: ResumeStyle; text: string; sourceFile: string; photo?: ResumePhoto | null }
type Props = {
  value: ResumeTemplateId
  disabled?: boolean
  onChange: (template: ResumeTemplateId) => void
  canUseOriginal?: boolean
  composing?: boolean
  gallery?: boolean
  initialCategory?: TemplateCategory
  friendlyLabels?: boolean
  preview?: Preview
}

export function ResumeTemplatePicker({ value, disabled, onChange, canUseOriginal = false, preview, composing, gallery, initialCategory = '全部', friendlyLabels = composing }: Props) {
  const [category, setCategory] = useState<TemplateCategory>('全部')
  const [open, setOpen] = useState(false)
  const [inspected, setInspected] = useState<Exclude<ResumeTemplateId, 'original'>>('classic')
  const trigger = useRef<HTMLButtonElement>(null)
  const selected = useRef<HTMLButtonElement>(null)
  const active = RESUME_TEMPLATES.find(template => template.id === inspected)!
  const current = RESUME_TEMPLATES.find(template => template.id === value)
  // Preview one layout locally. Browsing never changes a draft or calls the model.
  const pdf = useResumePdf(preview?.text ?? '', preview?.sourceFile ?? '', open && !!preview?.text.trim(), inspected, undefined, preview?.text, preview?.photo ?? null, preview?.style)

  useLayoutEffect(() => {
    if (!open) return
    selected.current?.focus({ preventScroll: true })
    selected.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open])

  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }
  return <div className={gallery ? 'library-gallery' : 'resume-template-picker'}>
    {gallery ? <button ref={trigger} type="button" aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => {
      setCategory(initialCategory)
      setInspected(value === 'original' ? 'classic' : value)
      setOpen(true)
    }}><GalleryVerticalEnd size={15} />浏览模板</button> : <>
    <span className="resume-template-label">排版</span>
    {canUseOriginal && <button type="button" className="resume-original-option" disabled={disabled} aria-pressed={value === 'original'} onClick={() => onChange('original')}>原文件上修改</button>}
    <button ref={trigger} type="button" className="resume-template-trigger" disabled={disabled} aria-label="更换简历模板" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setCategory('全部'); setInspected(value === 'original' ? 'classic' : value); setOpen(true) }}>
      {current ? <><img src={`/resume-templates/${current.id}.webp`} alt="" width={24} height={34} /><span>{friendlyLabels ? templateLabel(current) : current.name}</span></> : <span>更换模板</span>}
      {composing && <span className="text-info">预览并换模板</span>}<ChevronDown size={13} />
    </button>
    {current && !composing && <span className="resume-template-hint">重新排版</span>}

    </>}
    <Dialog open={open} onClose={close} label="选择简历模板" panelClassName="resume-template-dialog">
      <header className="resume-template-dialog-header">
        <div><h2>{gallery ? '模板中心' : '选择模板'}</h2><p>{preview?.text.trim() ? '用当前正文预览，确认后再应用。' : '选择模板查看完整样张。'}</p></div>
        <Button variant="ghost" className="size-8 p-0" aria-label="关闭模板选择" onClick={close}><X size={17} /></Button>
      </header>
      <TemplateCategories value={category} onSelect={next => {
        setCategory(next)
        const options = templatesFor(next)
        if (!options.some(option => option.id === inspected)) setInspected(options[0].id)
      }} />
      <div className="resume-template-dialog-body">
        <div key={category} className="resume-template-options" role="group" aria-label="简历模板">
          {templatesFor(category).map(template => <button type="button" key={template.id} ref={inspected === template.id ? selected : undefined} className="resume-template-option" data-template={template.id} aria-label={`预览${friendlyLabels ? templateLabel(template) : template.name}模板`} aria-pressed={inspected === template.id} onClick={() => setInspected(template.id)}>
            <img src={`/resume-templates/${template.id}.webp`} alt="" width={180} height={255} />
            <span><strong>{friendlyLabels ? templateLabel(template) : template.name}</strong><small>{template.description}</small></span>
            {inspected === template.id && <Check size={14} className="resume-template-check" />}
          </button>)}
        </div>
        <section className="resume-template-preview" aria-label="模板排版预览">
          <div className="resume-template-preview-heading"><strong>{friendlyLabels ? templateLabel(active) : active.name}</strong><span>{preview?.text.trim() ? '使用当前简历内容' : '示例内容'}{pdf.artifact ? ` · ${pdf.artifact.pageCount} 页` : ''}</span></div>
          <div className="resume-template-preview-pages" key={inspected}>
            {preview?.text.trim() ? pdf.artifact ? <PdfPages file={pdf.artifact.file} /> : <div role={pdf.error ? 'alert' : 'status'} className="resume-template-preview-status">{pdf.error ? <><p>{pdf.error}</p><Button variant="secondary" onClick={pdf.retry}>重试预览</Button></> : <><Loader2 size={20} className="animate-spin" /><p>正在排版…</p></>}</div>
              : <img src={`/resume-templates/${inspected}.preview.webp`} alt={`${friendlyLabels ? templateLabel(active) : active.name}模板完整样张`} width={900} height={1273} />}
          </div>
        </section>
      </div>
      <footer className="resume-template-dialog-footer">
        <span>{composing ? '选择模板后可继续填写。' : '原文件保留，修改另存为新稿。'}</span>
        <Button variant="ghost" onClick={close}>取消</Button>
        <Button disabled={disabled || (!!preview?.text.trim() && !pdf.artifact)} onClick={() => { onChange(inspected); close() }}>使用{friendlyLabels ? templateLabel(active) : active.name}模板</Button>
      </footer>
    </Dialog>
  </div>
}
