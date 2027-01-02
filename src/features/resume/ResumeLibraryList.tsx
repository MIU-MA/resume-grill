import { Copy, Download, PencilLine, Trash2, X } from 'lucide-react'
import type { SavedRecord } from '@/lib/storage'
import type { ResumeDocument } from '@/features/resume/lib/resume-library'

import { resumeLibraryEntries } from './lib/resume-library-entries'
import { useConfirmation } from '@/hooks/use-confirmation'
import { useRef, useState } from 'react'
import { useSessionState } from '@/hooks/use-session-state'
import { ResumeVersionTree } from './ResumeVersionTree'

import { Dialog } from '@/components/ui/Dialog'
import { ResumeCover } from './ResumeCover'
import { ResumeNameDialog } from './ResumeNameDialog'
import { PdfPages } from './PdfPages'
import { WordExportButton } from './WordExportButton'

type Entry = ReturnType<typeof resumeLibraryEntries>[number]
type Props = {
  onDocumentChanged: (document: ResumeDocument) => void
  records: SavedRecord[]
  documents: ResumeDocument[]
  onOpenRecord: (record: SavedRecord) => void
  onOpenDocument: (document: ResumeDocument) => void
  onDeleteRecord: (id: string) => Promise<void>
  onDeleteDocument: (id: string) => Promise<void>
}

function entryTitle({ document, record }: Entry) {
  return document?.sourceFile || record?.analysis.candidate || record?.analysis.sourceFile || '未命名简历'
}

function isPdf(file?: File) {
  return !!file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name))
}

export function ResumeLibraryList({ records, documents, onOpenRecord, onOpenDocument, onDeleteRecord, onDeleteDocument, onDocumentChanged }: Props) {
  const [search, setSearch] = useSessionState('library-search', '', (value): value is string => typeof value === 'string')
  const [recent, setRecent] = useSessionState<Record<string, number>>('library-recent', {}, (value): value is Record<string, number> => !!value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(item => typeof item === 'number'))
  const [sort, setSort] = useSessionState<'updated' | 'opened' | 'name'>('library-sort', 'updated', (v): v is 'updated' | 'opened' | 'name' => v === 'updated' || v === 'opened' || v === 'name')
  const [naming, setNaming] = useState<{ source: ResumeDocument; copying: boolean } | null>(null)
  const [preview, setPreview] = useState<Entry | null>(null)
  const [notice, setNotice] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const entries = resumeLibraryEntries(records, documents).filter(({ record, document }) => {
    const query = search.trim().toLowerCase()
    return !query || [record?.analysis.candidate, document?.sourceFile, record?.analysis.sourceFile, record?.analysis.role,
      document?.jobContext?.role, document?.jobContext?.company, document?.revisionDraft?.text ?? document?.extracted.text ?? record?.analysis.rawText]
      .some(value => value?.toLowerCase().includes(query))
  })
  if (sort === 'opened') entries.sort((a, b) => (recent[b.id] ?? 0) - (recent[a.id] ?? 0))
  if (sort === 'name') entries.sort((a, b) => entryTitle(a).localeCompare(entryTitle(b), 'zh-CN', { numeric: true }))
  const previewFile = preview?.document?.originalFile
  const confirmation = useConfirmation()
  const [error, setError] = useState('')
  const [versions, setVersions] = useState(false)
  return <>{confirmation.dialog}
    {naming && <ResumeNameDialog {...naming} documents={documents} onClose={() => setNaming(null)}
      onSaved={document => {
        onDocumentChanged(document)
        setVersions(false)
        setError('')
        setSearch('')
        setNaming(null)
        setRecent(items => ({ ...items, [document.id]: Date.now() }))
        setNotice((naming.copying ? '已创建副本「' : '已重命名为「') + document.sourceFile + '」')
        requestAnimationFrame(() => Array.from(list.current?.children ?? []).find(row => row.getAttribute('data-id') === document.id)?.scrollIntoView?.({ block: 'nearest' }))
      }} />}
    {preview && <Dialog open label="简历预览" panelClassName="library-preview-dialog" onClose={() => setPreview(null)}>
      <header>
        <h2 className="truncate">{entryTitle(preview)}</h2>
        {preview.document && <button onClick={() => { setPreview(null); onOpenDocument(preview.document!) }}>查看与编辑</button>}
        <button type="button" aria-label="关闭简历预览" onClick={() => setPreview(null)}><X size={17} /></button>
      </header>
      {preview.document?.revisionDraft && <p>这里显示已保存的版本。打开编辑器可查看暂存修改。</p>}
      {previewFile && isPdf(previewFile) ? <PdfPages file={previewFile} /> :
        <div className="library-preview-text"><p>正文预览</p><pre>{preview.document?.extracted.text ?? preview.record?.analysis.rawText}</pre></div>}
    </Dialog>}
    <div className="library-tools">
      <input aria-label="搜索简历" type="search" className="mail-input" placeholder="搜索简历名、岗位或正文" value={search} onChange={event => setSearch(event.target.value)} />
      <select className="library-sort" aria-label="简历排序" value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
        <option value="updated">最近更新</option>
        <option value="opened">最近打开</option>
        <option value="name">按名称</option>
      </select>
      <button type="button" aria-expanded={versions} onClick={() => setVersions(value => !value)}>{versions ? '收起版本' : '比较版本'}</button>
    </div>
    {versions && <ResumeVersionTree onOpen={onOpenDocument} />}
    {notice && <p role="status" className="library-management-notice">
      <span className="truncate">{notice}</span>
      <button type="button" aria-label="关闭提示" onClick={() => setNotice('')}><X size={15} /></button>
    </p>}
    {error && <p role="alert" className="text-body text-danger">{error}</p>}
    {!entries.length && <p className="py-6 text-body text-text-secondary">没有匹配的简历。<button type="button" className="underline" onClick={() => setSearch('')}>清空搜索</button></p>}
    <div ref={list} className="max-h-[440px] divide-y divide-line overflow-y-auto">
    {entries.map(entry => {
      const { id, document, record, updatedAt } = entry
      const title = entryTitle(entry)
      const job = document?.jobContext ?? record?.analysis.jobContext
      const completed = Object.values(record?.sessions ?? {}).flat().filter(session => session.status === 'done').length
      const markRecent = () => setRecent(items => ({ ...items, [id]: Date.now() }))
      const open = () => { markRecent(); if (record) onOpenRecord(record); else onOpenDocument(document!) }
      return <div key={id} data-id={id} className="library-file-row flex items-center gap-3 px-3 py-4 hover:bg-surface-soft">
        <ResumeCover title={title} file={document?.originalFile} text={document?.extracted.text ?? record?.analysis.rawText ?? ''} onClick={() => setPreview(entry)} />
        <button type="button" className="min-w-0 flex-1 text-left" onClick={open}>
          <strong className="block truncate text-body font-semibold">{title}</strong>
          {job && <span className="mt-1 block truncate text-label text-brand">{job.company} / {job.role} · 版本 {job.resumeVersion.slice(0, 8)}</span>}
          <span className="mt-1 block truncate text-label text-text-tertiary">{record && <>{document ? record.analysis.candidate : record.analysis.sourceFile} · </>}更新于 {new Date(updatedAt).toLocaleString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}</span>
          <span className="mt-1 block text-label text-text-secondary"><span className="workbench-status" data-tone={document?.review?.diagnosis || record?.analysis.diagnosis ? 'success' : 'info'}>{document?.revisionDraft ? '有暂存修改' : document?.review?.diagnosis || record?.analysis.diagnosis ? '已检查' : document?.revisionOf ? '修改稿' : document?.id.startsWith('resume-document:composed:') ? '已创建' : '已导入'}</span>{record ? ` · 已练习 ${completed} 次` : document && isPdf(document.originalFile) ? ` · PDF · ${document.extracted.pageCount} 页` : ''}</span>
        </button>
        <div className="library-row-actions flex flex-none items-center gap-2 text-body">
          {document && <button type="button" className="px-1 py-2 text-text-secondary hover:text-text-primary" onClick={() => { markRecent(); onOpenDocument(document) }}>{document.revisionDraft ? '继续编辑' : '查看与编辑'}</button>}
          {document && <div className="library-downloads">
            {document.originalFile && <button type="button" className="flex items-center gap-1 px-1 py-2 text-info hover:underline"
              title="下载已保存的附件，不含暂存修改" aria-label={`下载 ${title}`} onClick={async () => {
                try {
                  const { downloadResumeFile } = await import('./lib/resume-revision')
                  downloadResumeFile(document.originalFile!)
                  setError('')
                } catch { setError('下载失败，请打开简历后重试。') }
              }}><Download size={14} />{isPdf(document.originalFile) && !document.revisionDraft ? '下载 PDF' : '下载原件'}</button>}
            <WordExportButton compact text={document.review?.rawText ?? document.extracted.text}
              sourceFile={document.sourceFile} template={document.pdfTemplate ?? (isPdf(document.originalFile) ? 'original' : undefined)}
              style={document.pdfStyle} photo={document.photo} original={document.originalFile}
              draftExists={!!document.revisionDraft} pagesWithoutText={document.extracted.pagesWithoutText} />
          </div>}
          {record && <button type="button" className="px-1 py-2 text-brand" onClick={() => { markRecent(); onOpenRecord(record) }}>{Object.values(record.sessions).flat().some(session => session.status === 'in_progress') ? '继续面试' : '打开练习'}</button>}
          <div className="library-manage">
            {document && <>
              <button type="button" title="重命名" aria-label={'重命名 ' + title} onClick={() => setNaming({ source: document, copying: false })}><PencilLine size={15} /></button>
              <button type="button" title="复制简历" aria-label={'复制 ' + title} onClick={() => setNaming({ source: document, copying: true })}><Copy size={15} /></button>
            </>}
            <button type="button" title="删除" className="text-text-tertiary" aria-label={`删除 ${title}`} onClick={async () => {
              if (!await confirmation.confirm({ title: '删除简历', message: `将删除「${title}」及关联的检查文档和练习记录，此操作无法撤销。投递草稿中的附件会保留。`, confirmLabel: '删除简历与记录' })) return
              try { await (record ? onDeleteRecord(record.id) : onDeleteDocument(document!.id)); setError(''); setNotice('') } catch { setError('删除未完成，请重试。') }
            }}><Trash2 size={14} /></button>
          </div>
        </div>
      </div>
    })}
  </div></>
}
