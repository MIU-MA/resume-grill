// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { KnowledgeItem } from '@/domain/knowledge'
import { KnowledgeView } from './KnowledgeView'

const item: KnowledgeItem = {
  id: 'first', source: 'blind-spot', title: '请求重试', detail: '重试时先判断幂等', note: '优先查缓存',
  question: '如何防止多次扣款？', claimId: '', claimTitle: '', status: 'open', createdAt: 1, updatedAt: 3,
}
const other: KnowledgeItem = {
  ...item, id: 'second', source: 'manual', title: '复盘订单', note: 'SQL 查询',
  question: undefined, detail: '', updatedAt: 2,
}
const callbacks = { onUpdate: vi.fn(), onAdd: vi.fn(), onToggle: vi.fn(), onDelete: vi.fn(), onRestore: vi.fn(), onRetest: vi.fn() }
const host = document.createElement('div')
let root = createRoot(host)
const render = async (knowledgeItems = [item, other]) =>
  act(async () => root.render(createElement(KnowledgeView, { ...callbacks, knowledgeItems })))
const click = async (label: string) => act(async () => {
  const buttons = [...host.querySelectorAll('button')]
  const button = buttons.find(b => b.textContent === label) ?? buttons.find(b => b.textContent?.includes(label))
  if (!button) throw Error('找不到按钮 ' + label)
  button.click()
})
const field = (label: string) => host.querySelector<HTMLInputElement | HTMLTextAreaElement>('[aria-label="' + label + '"]')!
const fill = async (label: string, value: string) => act(async () => {
  const el = field(label)
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const remount = async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
  await render()
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  sessionStorage.clear()
})
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
  vi.unstubAllGlobals()
})

it('详情完整显示问题、解释和备注，可按多个字段检索，切换结果同步详情', async () => {
  await render()
  for (const value of [item.question, item.detail, item.note]) expect(host.textContent).toContain(value)
  await fill('搜索复习笔记', 'sql 订单')
  expect(host.textContent).toContain(other.note)
  expect(host.textContent).not.toContain(item.detail)
  await remount()
  expect(field('搜索复习笔记').value).toBe('sql 订单')
  await fill('搜索复习笔记', '扣款 幂等')
  expect(host.textContent).toContain(item.detail)
  await fill('搜索复习笔记', '不存在')
  expect(host.textContent).toContain('没有符合条件的笔记')
  expect(host.textContent).not.toContain('标为已学会')
  await click('查看全部笔记')
  expect(field('搜索复习笔记').value).toBe('')
  expect(host.textContent).toContain(other.title)
})

it('新建与多条编辑草稿互相隔离，筛选和重开页面后只保存对应笔记', async () => {
  await render()
  await click('编辑')
  await fill('编辑笔记内容', '第一条草稿')
  await click('添加笔记')
  await fill('新笔记标题', '新建草稿')
  await click(other.title)
  await click('编辑')
  await fill('编辑笔记内容', '第二条草稿')
  await click('没听懂')
  expect(field('编辑笔记内容').value).toBe('第一条草稿')
  await remount()
  expect(field('编辑笔记内容').value).toBe('第一条草稿')
  await click('保存')
  expect(callbacks.onUpdate).toHaveBeenCalledWith(item.id, { title: item.title, note: '第一条草稿' })
  await click('全部来源')
  expect(field('编辑笔记内容').value).toBe('第二条草稿')
  await click('取消')
  await click('继续新增笔记')
  expect(field('新笔记标题').value).toBe('新建草稿')
  await click('保存')
  expect(callbacks.onAdd).toHaveBeenCalledWith({ title: '新建草稿', note: '' })
  await remount()
  expect(host.textContent).not.toContain('编辑中')
  expect(host.textContent).not.toContain('继续新增笔记')
  expect(callbacks.onUpdate).toHaveBeenCalledOnce()
})

it('标为已学会后详情移到可见笔记，标题为空时不丢草稿', async () => {
  await render()
  await click(item.title)
  await click('标为已学会')
  await render([{ ...item, status: 'mastered' }, other])
  expect(host.textContent).not.toContain(item.detail)
  expect(host.textContent).toContain(other.note)
  await click('编辑')
  await fill('编辑笔记标题', ' ')
  await click('保存')
  expect(field('编辑笔记内容').value).toBe(other.note)
  expect(callbacks.onUpdate).not.toHaveBeenCalled()
})

it('中文输入法确认候选词时不会误交新笔记', async () => {
  await render([])
  await click('添加笔记')
  await fill('新笔记标题', '笔记标题')
  await act(async () => {
    field('新笔记标题').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }))
  })
  expect(callbacks.onAdd).not.toHaveBeenCalled()
})
