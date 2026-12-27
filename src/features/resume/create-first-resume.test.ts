// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { composeResumeText, type ResumeComposition } from '@/domain/resume-composition'
import { CreateResumeDialog } from './CreateResumeDialog'
import { TemplateShelf } from './TemplateShelf'

const data = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock('./lib/resume-composition', () => ({
  loadResumeComposition: async () => ({ profile: {}, experiences: [], summary: '', skills: '', extra: '' }),
  createComposedResume: data.save,
}))
vi.mock('./hooks/use-resume-pdf', () => ({ useResumePdf: () => ({ artifact: null }) }))

it('从模板开始，只写课程项目也能生成简历，示例文案不会进入正文', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const choose = vi.fn(), created = vi.fn(), close = vi.fn()
  data.save.mockImplementation(async (value: ResumeComposition, template: string) => ({ document: { text: composeResumeText(value), template } }))
  const click = async (label: string) => {
    const element = Array.from(host.querySelectorAll('button')).find(button => button.textContent?.includes(label))
    expect(element).toBeTruthy()
    await act(async () => element!.click())
  }
  try {
    await act(async () => root.render(createElement(TemplateShelf, { onChoose: choose, disabled: false })))
    await click('查看全部')
    expect(host.querySelectorAll('.library-shelf button')).toHaveLength(8)
    await click('蓝色分节')
    expect(choose).toHaveBeenCalledWith('brilliant')
    await act(async () => root.render(createElement(CreateResumeDialog, { initialTemplate: choose.mock.calls[0][0], onClose: close, onCreated: created })))
    await click('项目 / 活动')
    const project = host.querySelector<HTMLInputElement>('details input:not([type="file"])[maxlength="200"]:not([aria-invalid])')!
    expect(project.closest('label')?.textContent).toContain('项目或活动名称')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(project, '课程设计')
      project.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await click('取消')
    expect(close).not.toHaveBeenCalled()
    const cancel = host.querySelector<HTMLButtonElement>('[aria-label="放弃这次填写？"] button')!
    await act(async () => cancel.click())
    await click('生成简历')
    expect(created).toHaveBeenCalledWith({ text: '项目经历\n课程设计', template: 'brilliant' }, undefined)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
