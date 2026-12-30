import { beforeEach, expect, it, vi } from 'vitest'
import type { ResumeDocument } from './resume-library'
import { DEFAULT_RESUME_STYLE } from '@/domain/resume-style'
import { copyName, duplicateResume, renameResume, validateResumeName } from './manage-resumes'

const db = vi.hoisted(() => {
  const values = new Map<string, ResumeDocument>()
  return {
    values,
    get: async (id: string) => values.get(id),
    set: vi.fn(async (id: string, value: ResumeDocument) => { values.set(id, value) }),
    update: async (id: string, transform: (value?: ResumeDocument) => ResumeDocument) => {
      values.set(id, transform(values.get(id)))
    },
  }
})
vi.mock('idb-keyval', () => db)

const source: ResumeDocument = {
  id: 'resume-document:revision:example', revisionId: 'resume-document:revision:example', revisionOf: 'prev', recordId: 'practice',
  sourceFile: '原稿.pdf', originalFile: new File(['bytes'], '原稿.pdf', { type: 'application/pdf', lastModified: 555 }),
  originalFileUpdatedAt: 115, updatedAt: 202, demo: false,
  extracted: { text: '简历', pageCount: 2, charCount: 2 },
  review: { rawText: '简历', analysisGoal: 'overall', jobDescription: '旧岗位', reviewedCandidates: [] },
  pdfTemplate: 'sidebar', pdfStyle: { ...DEFAULT_RESUME_STYLE, fontSize: 12 },
  revisionDraft: { baseText: '简历', text: '草稿内容', template: 'compact' },
}

beforeEach(() => {
  db.values.clear()
  db.values.set(source.id, source)
})

it('重命名保留附件内容、文件类型、UTF-8 名称、版本号和最新暂存修改', async () => {
  const changed = { ...source, revisionDraft: { ...source.revisionDraft!, text: '另一页面的暂存' } }
  db.values.set(source.id, changed)
  const document = await renameResume(source, ' 林亦宁-社招.PDF ')
  expect(document).toMatchObject({ id: source.id, sourceFile: '林亦宁-社招.pdf', revisionDraft: changed.revisionDraft, originalFileUpdatedAt: 115, recordId: 'practice' })
  expect(document.originalFile).toMatchObject({ name: document.sourceFile, lastModified: 555, type: 'application/pdf' })
  expect(await document.originalFile!.text()).toBe('bytes')
  expect(db.values.get(source.id)).toBe(document)
  expect(source.originalFile!.name).toBe('原稿.pdf')
  await expect(renameResume(source, '过期页面')).rejects.toThrow('其他页面')
  expect(db.values.get(source.id)).toBe(document)
})

it('副本保留版式、草稿和附件，原简历与练习保持独立', async () => {
  const document = await duplicateResume(source, copyName(source.sourceFile, [source]))
  expect(document.id).toMatch(/^resume-document:composed:/)
  expect(document.revisionId).toBe(document.id)
  expect(document).toMatchObject({
    sourceFile: '原稿 - 副本.pdf', pdfTemplate: 'sidebar', pdfStyle: source.pdfStyle,
    revisionDraft: source.revisionDraft, extracted: source.extracted, review: { jobDescription: '' },
  })
  expect(document.recordId).toBeUndefined()
  expect(document.revisionOf).toBeUndefined()
  expect(document.jobContext).toBeUndefined()
  expect(db.values.get(source.id)).toBe(source)
  expect(await document.originalFile!.text()).toBe('bytes')
  expect(copyName(source.sourceFile, [source, document])).toBe('原稿 - 副本 2')
})

it('保留导入 PDF 的原排版，复制失败和已删除的原稿不会覆盖现有数据', async () => {
  db.values.set(source.id, { ...source, pdfTemplate: undefined })
  const copy = await duplicateResume(source, '第二份')
  expect(copy.id).toMatch(/^resume-document:copy:/)
  expect(copy.pdfTemplate).toBeUndefined()
  db.set.mockRejectedValueOnce(new Error('已满'))
  await expect(duplicateResume(source, '第三份')).rejects.toThrow('已满')
  expect(db.values.size).toBe(2)
  db.values.delete(source.id)
  await expect(renameResume(source, '新的名字')).rejects.toThrow('删除')
  await expect(duplicateResume(source, '另一个名字')).rejects.toThrow('删除')
  expect(db.values.size).toBe(1)
})

it.each(['', ' ', '.', '../导出', 'con', '含?特殊符号', 'a'.repeat(81)])('文件名不合法时停止保存 %s', value => {
  expect(() => validateResumeName(value, '.pdf')).toThrow()
})
