// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ResumeLibraryList } from './ResumeLibraryList'
import { TemplateShelf } from './TemplateShelf'
import type { ResumeDocument } from './lib/resume-library'

let root: Root
let host: HTMLDivElement
const database = vi.hoisted(() => new Map<string, ResumeDocument>())
vi.mock('idb-keyval', () => ({
  get: async (id: string) => database.get(id),
  set: async (id: string, value: ResumeDocument) => database.set(id, value),
  update: async (id: string, change: (source?: ResumeDocument) => ResumeDocument) => database.set(id, change(database.get(id))),
}))
vi.mock('./hooks/use-resume-pdf', () => ({ useResumePdf: () => ({ artifact: null }) }))
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => callback(0))
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  sessionStorage.clear()
  database.clear()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})
async function click(label: string) {
  const item = [...host.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === label || button.textContent === label)
  expect(item, label).toBeTruthy()
  await act(async () => item!.click())
}
async function enter(label: string, value: string) {
  const item = host.querySelector<HTMLInputElement>('input[aria-label="' + label + '"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(item, value)
    item.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

it('按用途筛选，显示该组完整样张，确认后使用同一款模板', async () => {
  const choose = vi.fn()
  await act(async () => root.render(createElement(TemplateShelf, { onChoose: choose, disabled: false })))
  await click('技术')
  expect(host.querySelectorAll('.library-shelf button')).toHaveLength(3)
  await click('浏览模板')
  expect(host.querySelectorAll('.resume-template-options button')).toHaveLength(3)
  await click('预览紧凑排版模板')
  expect(host.querySelector('.resume-template-preview-pages img')?.getAttribute('src')).toBe('/resume-templates/compact.preview.webp')
  expect(choose).not.toHaveBeenCalled()
  await click('使用紧凑排版模板')
  expect(choose).toHaveBeenCalledExactlyOnceWith('compact')
  await click('全部')
  expect(host.querySelectorAll('.library-shelf button')).toHaveLength(8)
})

it('正文搜索、快速预览、复制冲突和重命名后回到简历库', async () => {
  const source: ResumeDocument = { id: 'resume-document:a', sourceFile: '产品.txt', extracted: { text: '社区调研', pageCount: 1, charCount: 4 }, updatedAt: 123, demo: false }
  database.set(source.id, source)
  const changed = vi.fn()
  const render = () => act(async () => root.render(createElement(ResumeLibraryList, {
    records: [], documents: Array.from(database.values()), onOpenRecord: vi.fn(), onOpenDocument: vi.fn(),
    onDeleteDocument: vi.fn(), onDeleteRecord: vi.fn(), onDocumentChanged: changed,
  })))
  await render()
  await enter('搜索简历', '建模')
  expect(host.querySelector('.library-file-row')).toBeNull()
  await enter('搜索简历', '调研')
  await click('预览 产品.txt')
  expect(host.querySelector('.library-preview-text pre')?.textContent).toBe('社区调研')
  await click('关闭简历预览')
  await click('复制 产品.txt')
  await enter('简历名称', '产品')
  await click('创建副本')
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('同名')
  expect(changed).not.toHaveBeenCalled()
  await enter('简历名称', '新版本')
  await click('创建副本')
  expect(changed).toHaveBeenCalledWith(expect.objectContaining({ sourceFile: '新版本.txt' }))
  await render()
  expect(host.querySelectorAll('.library-file-row')).toHaveLength(2)
  await click('重命名 新版本.txt')
  await enter('简历名称', '技术岗')
  await click('保存名称')
  await render()
  expect(host.textContent).toContain('技术岗.txt')
  expect(host.textContent).not.toContain('新版本.txt')
  expect(database.get(source.id)?.sourceFile).toBe('产品.txt')
})
