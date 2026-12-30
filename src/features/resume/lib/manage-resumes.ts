'use client'

import { get, set, update } from 'idb-keyval'
import type { ResumeDocument } from './resume-library'

export function resumeFileNameParts(sourceFile: string) {
  const extension = sourceFile.match(/\.(?:pdf|docx|txt|md)$/i)?.[0] ?? ''
  return { extension, stem: sourceFile.slice(0, sourceFile.length - extension.length) }
}

export function copyName(sourceFile: string, documents: ResumeDocument[]) {
  const { stem, extension } = resumeFileNameParts(sourceFile)
  const base = stem.replace(/ - 副本(?: \d+)?$/, '').slice(0, 68) + ' - 副本'
  const names = new Set(documents.map(document => document.sourceFile.toLowerCase()))
  let i = 1, proposal = base
  while (names.has((proposal + extension).toLowerCase())) proposal = base + ' ' + (++i)
  return proposal
}

export function validateResumeName(raw: string, extension: string) {
  const name = raw.trim()
  const stem = extension && name.toLowerCase().endsWith(extension.toLowerCase()) ? name.slice(0, -extension.length).trim() : name
  if (!stem || /^\.+$/.test(stem)) throw new Error('请输入简历名称。')
  if (stem.length > 80) throw new Error('名称请控制在 80 个字符以内。')
  if (/[<>:"/\\|?*]/.test(stem) || stem.endsWith('.') || Array.from(stem).some(c => c.codePointAt(0)! < 32)) throw new Error('名称中不能包含文件路径、特殊符号或结尾的句点。')
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) throw new Error('这是系统保留名称，请更换。')
  return stem + extension
}

function renamed(current: ResumeDocument | undefined, expected: ResumeDocument, raw: string): ResumeDocument {
  if (!current) throw new Error('这份简历已被删除，请刷新简历库。')
  if (current.sourceFile !== expected.sourceFile || current.originalFileUpdatedAt !== expected.originalFileUpdatedAt) {
    throw new Error('这份简历已在其他页面更新，请刷新简历库后重试。')
  }
  const sourceFile = validateResumeName(raw, resumeFileNameParts(current.sourceFile).extension)
  const file = current.originalFile
  const originalFile = file ? new File([file], sourceFile, { type: file.type, lastModified: file.lastModified }) : undefined
  // Only the name changes. Keep the attachment version used by existing job drafts.
  return { ...current, sourceFile, originalFile, updatedAt: Date.now() }
}

export async function renameResume(document: ResumeDocument, raw: string) {
  let saved!: ResumeDocument
  await update<ResumeDocument>(document.id, current => {
    saved = renamed(current, document, raw)
    return saved
  })
  return saved
}

export async function duplicateResume(document: ResumeDocument, raw: string) {
  const source = renamed(await get<ResumeDocument>(document.id), document, raw)
  const generated = source.pdfTemplate && source.pdfTemplate !== 'original'
  const id = 'resume-document:' + (generated ? 'composed:' : 'copy:') + crypto.randomUUID()
  const now = Date.now()
  // Give the copy a fresh practice identity even when its text is identical.
  const copy: ResumeDocument = {
    id, revisionId: id, sourceFile: source.sourceFile,
    extracted: source.extracted, originalFile: source.originalFile,
    originalFileUpdatedAt: source.originalFile ? now : undefined,
    pdfTemplate: source.pdfTemplate, pdfStyle: source.pdfStyle, photo: source.photo,
    revisionDraft: source.revisionDraft, demo: source.demo, updatedAt: now,
    review: source.review && {
      rawText: source.review.rawText, reviewedCandidates: source.review.reviewedCandidates,
      analysisGoal: 'overall', jobDescription: '',
    },
  }
  await set(id, copy)
  return copy
}
