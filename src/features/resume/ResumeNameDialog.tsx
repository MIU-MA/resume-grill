'use client'

import { useRef, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import type { ResumeDocument } from './lib/resume-library'
import { copyName, duplicateResume, renameResume, resumeFileNameParts, validateResumeName } from './lib/manage-resumes'

type Props = {
  source: ResumeDocument
  documents: ResumeDocument[]
  copying: boolean
  onClose: () => void
  onSaved: (document: ResumeDocument) => void
}

export function ResumeNameDialog({ source, documents, copying, onClose, onSaved }: Props) {
  const { stem, extension } = resumeFileNameParts(source.sourceFile)
  const [raw, setRaw] = useState(() => copying ? copyName(source.sourceFile, documents) : stem)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const title = copying ? '复制简历' : '重命名简历'
  const save = async () => {
    if (lock.current) return
    setBusy(true)
    lock.current = true
    try {
      const name = validateResumeName(raw, extension)
      if (!copying && name === source.sourceFile) { onClose(); return }
      if (documents.some(d => (copying || d.id !== source.id) && name.toLowerCase() === d.sourceFile.toLowerCase())) throw new Error('简历库已有同名文件，请换个名称。')
      const document = await (copying ? duplicateResume : renameResume)(source, raw)
      onSaved(document)
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof DOMException) ? cause.message : '保存失败，请检查浏览器存储空间后重试。')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return <Dialog label={title} open onClose={() => { if (!lock.current) onClose() }} panelClassName="library-name-dialog">
    <form onSubmit={event => { event.preventDefault(); void save() }}>
      <h2>{title}</h2>
      <label>简历名称
        <span className="library-name-input">
          <input autoFocus aria-label="简历名称" aria-invalid={!!error} disabled={busy} value={raw}
            onFocus={event => event.target.select()} onChange={event => { setRaw(event.target.value); setError('') }} />
          {extension && <span>{extension}</span>}
        </span>
      </label>
      {error ? <p role="alert" className="text-danger">{error}</p> :
        <p className="text-text-secondary">{copying ? '副本保留正文、排版和暂存修改，检查和练习记录留在原简历中。' : '下载时会使用新名称，已有投递草稿中的附件保持原样。'}</p>}
      <footer>
        <Button type="button" disabled={busy} variant="ghost" onClick={onClose}>取消</Button>
        <Button type="submit" disabled={busy || !raw.trim()}>{busy ? '正在保存…' : copying ? '创建副本' : '保存名称'}</Button>
      </footer>
    </form>
  </Dialog>
}
