// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApplicationProgressEditor } from './ApplicationProgressEditor'
import { changeApplicationProgress } from '@/domain/application-progress'
let root: ReturnType<typeof createRoot>, host: HTMLDivElement
const save = vi.fn(async () => {})
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); save.mockClear(); sessionStorage.clear(); host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })
it('编辑窗口更新进展后，下方表单同步新进展并保留未保存备注', async () => {
  const initial = changeApplicationProgress(undefined, { stage: 'awaiting' }, 1)
  await act(async () => root.render(createElement(ApplicationProgressEditor, { entryId: 'test', value: initial, onSave: save })))
  const note = host.querySelector('textarea')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, '尚未保存的备注')
    note.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const updated = changeApplicationProgress(initial, { stage: 'interview', contact: 'HR' }, 2)
  await act(async () => root.render(createElement(ApplicationProgressEditor, { entryId: 'test', value: updated, onSave: save })))
  expect(host.querySelector('select')!.value).toBe('interview')
  expect(note.value).toBe('尚未保存的备注')
  await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ stage: 'interview', contact: 'HR', note: '尚未保存的备注' }))
})

const editNote = async (text: string) => act(async () => {
  const note = host.querySelector('textarea')!
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(note, text)
  note.dispatchEvent(new Event('input', { bubbles: true }))
})
const open = async (entryId: string, value?: ReturnType<typeof changeApplicationProgress>) => act(async () => {
  root.render(createElement(ApplicationProgressEditor, { key: entryId, entryId, value, onSave: save }))
})
const submit = async () => act(async () => {
  host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
})

it('暂存按岗位隔离，刷新和保存失败可恢复，保存成功清除', async () => {
  await open('first')
  await editNote('等待面试通知')
  await open('other')
  expect(host.querySelector('textarea')!.value).toBe('')
  await editNote('另一个岗位')
  await act(async () => root.unmount())
  root = createRoot(host)
  await open('first')
  const incoming = changeApplicationProgress(undefined, { stage: 'next_round', note: '旧备注' }, 2)
  await open('first', incoming)
  expect(host.querySelector('textarea')!.value).toBe('等待面试通知')
  expect(host.querySelector('select')!.value).toBe('next_round')
  save.mockRejectedValueOnce(new Error('未能写入'))
  await submit()
  expect(host.textContent).toContain('保存失败')
  await open('other')
  expect(host.querySelector('textarea')!.value).toBe('另一个岗位')
  await open('first', incoming)
  expect(host.querySelector('textarea')!.value).toBe('等待面试通知')
  await submit()
  await open('other')
  await open('first', changeApplicationProgress(incoming, { note: '来自新数据' }, 3))
  expect(host.querySelector('textarea')!.value).toBe('来自新数据')
})

it('旧保存请求完成时不会清空同一岗位后来输入的内容', async () => {
  let resolve!: () => void
  save.mockImplementationOnce(() => new Promise<void>(done => { resolve = done }))
  await open('first')
  await editNote('第一次备注')
  await submit()
  await open('other')
  await open('first')
  await editNote('补充的面试安排')
  await act(async () => resolve())
  await open('other')
  await open('first')
  expect(host.querySelector('textarea')!.value).toBe('补充的面试安排')
})
