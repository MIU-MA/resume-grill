// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ResumePreflight } from './ResumePreflight'

it('过期预览不能显示检查通过，可展开并用键盘关闭提示', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const text = '林亦宁\n工作经历\n远帆科技'
  const artifact = { inputText: text, text, sourceFile: '测试.pdf', file: new File([], '测试.pdf'), pageCount: 1, pages: [{ blocks: [{
    start: 0, end: text.length, top: 42, height: 60, kind: 'body' as const,
  }] }] }
  try {
    await act(async () => root.render(createElement(ResumePreflight, { text: text + '1', artifact })))
    expect(host.textContent).toContain('检查中')
    await act(async () => root.render(createElement(ResumePreflight, { text, artifact })))
    const button = host.querySelector('button')!
    expect(button.textContent).toContain('1 项待核对')
    await act(async () => { button.focus(); button.click() })
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('电话或邮箱')
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(button)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
