// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { InterviewHistory } from './InterviewHistory'
import type { InterviewTurn } from './interview-view-types'
let host: HTMLDivElement, root: Root
const turn = (index: number): InterviewTurn => ({ action: 'answer', question: `问题${index}`, answer: `我的回答${index}`, intent: '检查理解', answerSuggestion: '参考回答' })
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); sessionStorage.clear(); host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })
it('默认展开全部问答，解释单独收起；追加问题不重置用户已收起的历史', async () => {
  await act(async () => root.render(createElement(InterviewHistory, { turns: [turn(1), turn(2)], strictMode: false, scope: 'resume-a' })))
  expect(host.textContent).toContain('我的回答1'); expect(host.textContent).toContain('我的回答2')
  expect([...host.querySelectorAll('details')].every(detail => !detail.open)).toBe(true)
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click())
  await act(async () => root.render(createElement(InterviewHistory, { turns: [turn(1), turn(2), turn(3)], strictMode: false, scope: 'resume-a' })))
  expect(host.textContent).not.toContain('我的回答1'); expect(host.textContent).toContain('我的回答2'); expect(host.textContent).toContain('我的回答3')
  await act(async () => root.unmount()); root = createRoot(host)
  await act(async () => root.render(createElement(InterviewHistory, { turns: [turn(1), turn(2), turn(3)], strictMode: false, scope: 'resume-a' })))
  expect(host.textContent).not.toContain('我的回答1')
  await act(async () => [...host.querySelectorAll('button')].find(button => button.textContent === '展开全部')!.click())
  expect(host.textContent).toContain('我的回答1')
})

it('重答按练习、轮次和问题隔离，离开及提交失败保留草稿，成功只清理当前题', async () => {
  const retry = vi.fn().mockRejectedValueOnce(new Error('服务暂不可用')).mockResolvedValue(undefined)
  const render = async (scope = 'a', first = turn(1)) => act(async () => root.render(createElement(InterviewHistory, {
    turns: [first, turn(1)], strictMode: false, scope, onRetry: retry,
  })))
  const click = async (label: string, index = 0) => act(async () => {
    const buttons = [...host.querySelectorAll('button')].filter(button => button.textContent === label)
    buttons[index].click()
  })
  const input = () => host.querySelector('textarea')!
  const change = async (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input(), value)
    input().dispatchEvent(new Event('input', { bubbles: true }))
  })
  await render()
  await click('重新回答这题')
  await change('第一轮重答')
  await click('重新回答这题')
  expect(input().value).toBe('我的回答1')
  await change('第二轮重答')
  await click('收起重答')
  await render('b')
  await click('重新回答这题')
  expect(input().value).toBe('我的回答1')
  await render('a', turn(9))
  await click('重新回答这题')
  expect(input().value).toBe('我的回答9')
  await act(async () => root.unmount())
  root = createRoot(host)
  await render()
  await click('继续重答')
  expect(input().value).toBe('第一轮重答')
  await click('提交重答')
  expect(input().value).toBe('第一轮重答')
  expect(host.textContent).toContain('服务暂不可用')
  await click('提交重答')
  expect(retry).toHaveBeenLastCalledWith(0, '第一轮重答')
  expect(host.querySelector('textarea')).toBeNull()
  await click('继续重答')
  expect(input().value).toBe('第二轮重答')
})
