'use client'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useConfirmation } from '@/hooks/use-confirmation'
import { useResumePdf } from './hooks/use-resume-pdf'
import { PdfPages } from './PdfPages'
import { profileSchema } from '@/domain/website-automation'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { ResumeProfileFields } from './ResumeProfileFields'
import { ResumeExperienceFields } from './ResumeExperienceFields'
import { useSourceResumePhotos } from './hooks/use-source-resume-photos'
import { SourceResumePhotos } from './SourceResumePhotos'
import { ResumePhotoPicker } from './ResumePhotoPicker'
import { ResumeTemplatePicker } from './ResumeTemplatePicker'
import { composeResumeText, type ResumeComposition } from '@/domain/resume-composition'
import type { ResumePhoto } from '@/domain/resume-photo'
import { DEFAULT_RESUME_TEMPLATE, type ResumeTemplateId } from '@/domain/resume-template'
import { createComposedResume, loadResumeComposition } from './lib/resume-composition'
import type { ResumeDocument } from './lib/resume-library'

const fields = [
  { key: 'summary', label: '个人简介', hint: '想做什么工作？可以写求职方向，以及与岗位最相关的一段经历。' },
  { key: 'skills', label: '专业技能', hint: '写出你用过的工具、掌握的语言，以及用它们做过什么。' },
  { key: 'extra', label: '获奖、证书和其他经历', hint: '例如竞赛、志愿服务或个人作品。没有可以留空。' },
] as const

export function CreateResumeDialog({ source, onClose, onCreated, initialTemplate }: { initialTemplate?: ResumeTemplateId; source?: ResumeDocument | null; onClose: () => void; onCreated: (document: ResumeDocument, warning?: string) => Promise<void> }) {
  const [value, setValue] = useState<ResumeComposition | null>(null)
  const [photo, setPhoto] = useState<ResumePhoto | null | undefined>(source?.photo)
  const [template, setTemplate] = useState<ResumeTemplateId>(source?.pdfTemplate && source.pdfTemplate !== 'original' ? source.pdfTemplate : initialTemplate ?? DEFAULT_RESUME_TEMPLATE)
  const confirmation = useConfirmation()
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [photoReading, setPhotoReading] = useState(false)
  const sourcePhotos = useSourceResumePhotos(source?.originalFile, source?.photo)
  const selectedPhoto = photo === undefined && sourcePhotos.photos.length === 1 ? sourcePhotos.photos[0] : photo
  const needsPhotoChoice = sourcePhotos.loading || ((sourcePhotos.photos.length > 1 || !!sourcePhotos.error) && photo === undefined)
  const raw = source?.review?.rawText ?? source?.extracted.text ?? ''
  let previewText = ''
  try { if (value) previewText = composeResumeText(value) } catch { /* Incomplete fields can still browse sample layouts. */ }
  const pdf = useResumePdf(previewText, '新建简历.pdf', !!previewText && !needsPhotoChoice && !photoReading, template, undefined, previewText, selectedPhoto)
  const preview = pdf.artifact ?? (pdf.loading ? pdf.previous : null)
  useEffect(() => {
    let active = true
    void loadResumeComposition(raw).then(data => { if (active) setValue(data) }).catch(() => { if (active) { setError('已有资料未能读取，可以手动补充。'); setValue({ profile: {}, experiences: [], summary: '', skills: '', extra: '' }) } })
    return () => { active = false }
  }, [raw])
  const close = async () => {
    if (busy || photoReading) return
    if (dirty && !await confirmation.confirm({ title: '放弃这次填写？', message: '还没有生成简历，关闭后本次填写的内容会丢失。', confirmLabel: '放弃填写' })) return
    onClose()
  }
  const update = (patch: Partial<ResumeComposition>) => {
    if (value) setValue({ ...value, ...patch })
    setDirty(true)
    setError('')
  }
  const choosePhoto = (next: ResumePhoto | null) => { setDirty(true); setPhoto(next) }
  const submit = async () => {
    if (!value || busy || photoReading || needsPhotoChoice) return
    const check = profileSchema.safeParse(value.profile)
    if (!check.success) { setError(check.error.issues[0].message); return }
    setBusy(true)
    setError('')
    try {
      const { document, reuseWarning } = await createComposedResume(value, template, selectedPhoto)
      setDirty(false)
      await onCreated(document, reuseWarning)
    } catch (cause) { setError(cause instanceof Error ? cause.message : '简历未能生成，请重试。') }
    finally { setBusy(false) }
  }
  return <Dialog open onClose={close} label="新建简历" panelClassName="resume-builder">
    <header>
      <div><h2 className="text-section font-semibold">新建简历</h2>
        <p className="mt-1 text-label text-text-secondary">{source ? '已带入现有资料，生成后会另存一份简历。' : '至少写一段经历、简介或技能。空白栏目不会出现在 PDF 里。'}</p>
      </div>
      <button type="button" aria-label="关闭新建简历" disabled={busy || photoReading} onClick={close}><X size={19} /></button>
    </header>
    {!value ? <p role="status" className="p-6">正在读取已有资料…</p> :
      <form noValidate onSubmit={event => { event.preventDefault(); void submit() }}>
        <div className="builder-body">
          <div className="builder-fields">
            <section>
              <h3>基本信息</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <ResumeProfileFields keys={['name', 'city', 'phone', 'email']} profile={value.profile} disabled={busy} onChange={profile => update({ profile })} />
              </div>
              <details className="mt-3" open={!!(source || selectedPhoto || needsPhotoChoice || value.profile.github || value.profile.portfolio) || undefined}>
                <summary className="cursor-pointer text-label text-text-secondary">照片和个人链接（选填）</summary>
                <div className="my-3 grid gap-3 sm:grid-cols-2">
                  <ResumeProfileFields keys={['github', 'portfolio']} profile={value.profile} disabled={busy} onChange={profile => update({ profile })} />
                </div>
                <SourceResumePhotos {...sourcePhotos} chosen={selectedPhoto} disabled={busy} onChange={choosePhoto} />
                <ResumePhotoPicker photo={selectedPhoto} disabled={busy} onChange={choosePhoto} onReadingChange={setPhotoReading} />
                {needsPhotoChoice && !sourcePhotos.loading && <button type="button" onClick={() => choosePhoto(null)} className="mt-2 text-label underline">确认不放照片</button>}
              </details>
            </section>
            <section>
              <h3>学习与实践经历</h3>
              <p className="text-label leading-relaxed text-text-secondary">第一次写简历，可以从一门课或一次活动开始。写清你负责什么、做了什么、结果如何。</p>
              <ResumeExperienceFields composing items={value.experiences} disabled={busy} onChange={experiences => update({ experiences })} />
            </section>
            <section>
              <h3>补充信息</h3>
              {fields.map(({ key, label, hint }) => <label className="mail-label mt-3" key={key}>{label}
                <textarea rows={3} className="mail-input" placeholder={hint} disabled={busy} maxLength={15000} value={value[key]} onChange={event => update({ [key]: event.target.value })} />
              </label>)}
              {raw && <details className="mt-4"><summary className="cursor-pointer text-text-secondary">对照原文</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap bg-surface-soft p-3 font-sans">{raw}</pre></details>}
            </section>
          </div>
          <aside className="builder-preview" aria-label="排版与预览">
            <ResumeTemplatePicker composing value={template} disabled={busy} onChange={setTemplate} preview={{ text: previewText, sourceFile: '新建简历.pdf', photo: selectedPhoto }} />
            <div className="builder-paper">
              <p className="flex-none text-label text-text-secondary">{!previewText ? '模板示例 · 填写内容后显示你的简历' : pdf.loading ? '正在更新预览…' : '简历预览'}</p>
              {!previewText ? <img src={`/resume-templates/${template}.preview.webp`} alt="所选模板示例" /> :
                pdf.error ? <p role="alert" className="text-body text-danger">{pdf.error} <button type="button" onClick={pdf.retry} className="underline">重试</button></p> :
                preview ? <PdfPages file={preview.file} /> : needsPhotoChoice ? <p>请先选择照片。</p> : null}
            </div>
          </aside>
        </div>
        <footer>
          <div className="text-label text-text-secondary">{error ? <span role="alert" className="text-danger">{error}</span> : '生成后保存在本机，可下载 PDF。填写的基本信息和经历可用于官网投递。'}</div>
          <div className="ml-auto flex shrink-0 gap-3 whitespace-nowrap">
            <Button variant="ghost" disabled={busy || photoReading} onClick={close}>取消</Button>
            <Button type="submit" disabled={photoReading || needsPhotoChoice} loading={busy}>生成简历</Button>
          </div>
        </footer>
      </form>}
    {confirmation.dialog}
  </Dialog>
}
