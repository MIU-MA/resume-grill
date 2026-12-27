// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { composeResumeText, type ResumeComposition } from '@/domain/resume-composition'
import { CreateResumeDialog } from './CreateResumeDialog'
import { readCompositionDraft, saveCompositionDraft } from './lib/composition-draft'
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

it('同一标签页恢复填写内容，错误定位到字段，成功生成后清除草稿', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  saveCompositionDraft(null)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const close = vi.fn(), created = vi.fn()
  data.save.mockResolvedValue({ document: { sourceFile: '测试.pdf' } })
  const mount = () => act(async () => root.render(createElement(CreateResumeDialog, { onClose: close, onCreated: created })))
  const fill = async (field: HTMLInputElement | HTMLTextAreaElement, text: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, text)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  try {
    await mount()
    await fill(host.querySelector<HTMLInputElement>('input[type=email]')!, 'test@')
    await fill(host.querySelector<HTMLTextAreaElement>('textarea')!, '课程项目')
    await act(async () => root.render(null))
    await mount()
    const email = host.querySelector<HTMLInputElement>('input[type=email]')!
    expect(email.value).toBe('test@')
    expect(host.querySelector('textarea')?.value).toBe('课程项目')
    const submit = host.querySelector<HTMLButtonElement>('button[type=submit]')!
    await act(async () => submit.click())
    expect(email.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(email)
    expect(created).not.toHaveBeenCalled()
    await fill(email, 'test@example.com')
    await act(async () => submit.click())
    expect(created).toHaveBeenCalledOnce()
    expect(readCompositionDraft()).toBeNull()
  } finally {
    await act(async () => root.unmount())
    saveCompositionDraft(null)
    host.remove()
    vi.unstubAllGlobals()
  }
})
