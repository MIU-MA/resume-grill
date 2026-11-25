// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { BossWorkbench } from './BossWorkbench'
import { bossRequest } from './lib/boss-client'
import { loadBossWorkspace, saveBossGreetingTemplate, saveBossWorkspace } from './lib/boss-workspace-storage'
import { prepareBossApplications, bossPreparationSchema } from './lib/boss-preparation'
import { listResumeDocuments } from '@/features/resume/lib/resume-library'
import { renderResumePdfImages } from '@/features/resume/lib/pdf-images'
vi.mock('@/features/resume/lib/pdf-images', () => ({ renderResumePdfImages: vi.fn(async () => []) }))
vi.mock('./lib/boss-images', () => ({
  describeBossImages: vi.fn(async (files: File[]) => files.map(file => ({ name: file.name, type: file.type, size: file.size, width: 100, height: 200, sha256: 'a'.repeat(64) }))),
  encodeBossImages: vi.fn(async () => []),
}))
vi.mock('@/features/resume/lib/resume-library', () => ({ listResumeDocuments: vi.fn(async () => [{ id: 'resume', sourceFile: '已有简历.pdf', updatedAt: 1, extracted: { text: '使用 React TypeScript 完成全栈开发项目。' } }]) }))
vi.mock('./lib/boss-client', () => ({ restoreBossConnection: () => ({ origin: 'http://127.0.0.1:4327', token: 'a'.repeat(48) }), bossRequest: vi.fn(), parseBossConnection: vi.fn(), rememberBossConnection: vi.fn() }))
vi.mock('./lib/boss-workspace-storage', () => ({
  loadBossWorkspace: vi.fn(async () => undefined), saveBossWorkspace: vi.fn(async () => undefined),
  loadBossGreetingTemplate: vi.fn(async () => undefined), saveBossGreetingTemplate: vi.fn(async () => undefined),
}))
const jobs = [{ title: '全栈开发', company: '演示公司', salary: '', url: 'https://www.zhipin.com/job_detail/test.html', description: 'React TypeScript' }]
let host: HTMLDivElement, root: ReturnType<typeof createRoot>
beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }))
  vi.mocked(loadBossWorkspace).mockResolvedValue(undefined)
  vi.mocked(bossRequest).mockImplementation(async (_connection, path, body) => {
    if (path === '/status') return { ready: true, phase: 'connected', tabs: [], error: '' }
    if (path === '/jobs' || path === '/search') return { state: 'ready', query: '全栈', readId: 'read', jobs }
    if (path === '/prepare') return prepareBossApplications(jobs, bossPreparationSchema.parse(body))
    if (path === '/boss-batch/preview') return { id: 'preview', batchId: 'batch', expiresAt: Date.now() + 60_000, greetingMode: 'platform', jobs, images: [], skipped: [] }
    return { ok: true }
  })
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })
const button = (name: string) => [...host.querySelectorAll('button')].find(item => item.textContent === name)!
async function input(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => { Object.getOwnPropertyDescriptor(element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })) })
}
it('复用已有简历，读取并准备岗位，逐条修改后保存；不调用发送或上传', async () => {
  await act(async () => root.render(createElement(BossWorkbench)))
  expect(host.textContent).toContain('已有简历.pdf')
  await input(host.querySelector<HTMLInputElement>('input[placeholder^="例如"]')!, '全栈')
  await act(async () => button('读取岗位').click())
  await act(async () => button('准备投递').click())
  const text = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="全栈开发招呼语"]')!
  expect(text.value).toBe('你好，想了解一下全栈开发这个机会，方便聊两句吗？')
  expect(host.textContent).not.toContain('模拟投递')
  await input(text, '手动修改的招呼语')
  await act(async () => button('保存草稿').click())
  expect(saveBossWorkspace).toHaveBeenCalledWith(expect.objectContaining({ resumeId: 'resume', resumeUpdatedAt: 1, drafts: [expect.objectContaining({ greeting: '手动修改的招呼语' })] }))
  expect(vi.mocked(bossRequest).mock.calls.map(call => call[1])).toEqual(['/status', '/jobs', '/prepare'])
  expect(host.textContent).toContain('尚未发送，不计入投递记录')
})
it('简历更新后不恢复旧版本招呼语', async () => {
  vi.mocked(loadBossWorkspace).mockResolvedValue({ target: '全栈', resumeId: 'resume', resumeUpdatedAt: 0, resumeText: '旧内容', drafts: [{ ...jobs[0], greeting: '旧版本招呼语', evidence: '', status: 'needs-image', checks: [], steps: [] }], images: [], savedAt: 1 })
  await act(async () => root.render(createElement(BossWorkbench)))
  expect(host.textContent).toContain('简历版本已变化')
  expect(host.querySelector('[aria-label="招呼语草稿"]')).toBeNull()
})

it('搜索后读取官网结果，但不会采用上一个关键词的列表', async () => {
  await act(async () => root.render(createElement(BossWorkbench)))
  const target = host.querySelector<HTMLInputElement>('input[placeholder^="例如"]')!
  await input(target, '产品经理')
  await act(async () => button('官网搜索').click())
  expect(bossRequest).toHaveBeenCalledWith(expect.anything(), '/search', { query: '产品经理' })
  expect(host.textContent).toContain('正在切换搜索结果')
  expect(host.textContent).not.toContain('选择岗位')
  await input(target, '全栈')
  await act(async () => button('官网搜索').click())
  expect(host.textContent).toContain('选择岗位 · 1')
})

it('旧版服务还在运行时，提示重启服务并使用新连接', async () => {
  await act(async () => root.render(createElement(BossWorkbench)))
  vi.mocked(bossRequest).mockResolvedValueOnce({ readId: 'old', jobs })
  await act(async () => button('读取岗位').click())
  expect(host.querySelector('[role="alert"]')?.textContent).toContain('请重启本机 BOSS 服务')
  expect(host.textContent).not.toContain('选择岗位')
})

it('选择原 PDF 后准备投递会自动带入图片，不要求用户手动截图上传', async () => {
  const pdf = new File(['original'], '已有简历.pdf', { type: 'application/pdf' })
  const image = new File(['png'], '已有简历-第1页.png', { type: 'image/png' })
  vi.mocked(listResumeDocuments).mockResolvedValueOnce([{ id: 'resume', sourceFile: pdf.name, updatedAt: 1, demo: false, originalFile: pdf, extracted: { text: '使用 React TypeScript 完成全栈开发项目。', charCount: 30, pageCount: 1 } }])
  vi.mocked(renderResumePdfImages).mockResolvedValueOnce([image])
  await act(async () => root.render(createElement(BossWorkbench)))
  await input(host.querySelector<HTMLInputElement>('input[placeholder^="例如"]')!, '全栈')
  await act(async () => button('读取岗位').click())
  await act(async () => button('准备投递').click())
  expect(renderResumePdfImages).toHaveBeenCalledWith(pdf)
  expect(bossRequest).toHaveBeenCalledWith(expect.anything(), '/prepare', expect.objectContaining({ images: [expect.objectContaining({ name: image.name, type: 'image/png' })] }))
  expect(host.textContent).toContain('已准备 1 个岗位、1 张简历图片')
  expect(vi.mocked(bossRequest).mock.calls.some(call => call[1].includes('/confirm'))).toBe(false)
})

it('准备后聚焦批次核对，确认前不会触发发送；自填模板生效于草稿', async () => {
  await act(async () => root.render(createElement(BossWorkbench)))
  await input(host.querySelector<HTMLInputElement>('input[placeholder^="例如"]')!, '全栈')
  await input(host.querySelector<HTMLTextAreaElement>('textarea[placeholder^="你好"]')!, '{公司}你好，我想应聘{岗位}。')
  await act(async () => button('保存为默认').click())
  expect(saveBossGreetingTemplate).toHaveBeenCalledWith('{公司}你好，我想应聘{岗位}。')
  await act(async () => button('读取岗位').click())
  await act(async () => button('准备投递').click())
  expect(document.activeElement?.getAttribute('aria-label')).toBe('核对本批投递')
  expect(host.querySelector<HTMLTextAreaElement>('textarea[aria-label="全栈开发招呼语"]')?.value).toBe('演示公司你好，我想应聘全栈开发。')
  await act(async () => button('核对本批投递（1 个岗位）').click())
  expect(document.activeElement?.textContent).toContain('将联系 1 个岗位')
  expect(button('确认并开始批量投递').disabled).toBe(true)
  expect(bossRequest).toHaveBeenCalledWith(expect.anything(), '/boss-batch/preview', expect.objectContaining({ jobs: [expect.objectContaining({ greeting: 'BOSS 账号默认招呼' })] }))
  expect(vi.mocked(bossRequest).mock.calls.some(call => call[1].includes('/confirm'))).toBe(false)
})

it('按 JD 生成时读取所选岗位详情，生成结果只更新当前草稿', async () => {
  const fetchModel = vi.fn().mockResolvedValue(new Response(JSON.stringify({ greeting: '你好，我想应聘全栈开发。', evidence: '使用 React TypeScript 完成全栈开发项目。' })))
  vi.stubGlobal('fetch', fetchModel)
  await act(async () => root.render(createElement(BossWorkbench)))
  await input(host.querySelector<HTMLInputElement>('input[placeholder^="例如"]')!, '全栈')
  await act(async () => button('读取岗位').click())
  await act(async () => button('准备投递').click())
  vi.mocked(bossRequest).mockResolvedValueOnce({ matched: true, blockers: [], description: '维护全栈业务，使用 React 交付页面。' })
  await act(async () => button('按 JD 生成招呼语').click())
  expect(bossRequest).toHaveBeenCalledWith(expect.anything(), '/inspect-job', { readId: 'read', url: jobs[0].url })
  expect(JSON.parse(fetchModel.mock.calls[0][1].body)).toMatchObject({ jobDescription: '维护全栈业务，使用 React 交付页面。', resumeText: '使用 React TypeScript 完成全栈开发项目。' })
  expect(host.querySelector<HTMLTextAreaElement>('textarea[aria-label="全栈开发招呼语"]')?.value).toBe('你好，我想应聘全栈开发。')
})

it('准备失败时在按钮旁显示原因，不进入确认阶段', async () => {
  await act(async () => root.render(createElement(BossWorkbench)))
  await input(host.querySelector<HTMLInputElement>('input[placeholder^="例如"]')!, '全栈')
  await act(async () => button('读取岗位').click())
  vi.mocked(bossRequest).mockRejectedValueOnce(new Error('岗位列表已变化，请重新读取'))
  await act(async () => button('准备投递').click())
  expect(button('准备投递').closest('section')?.querySelector('[role=alert]')?.textContent).toBe('岗位列表已变化，请重新读取')
  expect(host.querySelector('[aria-label="招呼语草稿"]')).toBeNull()
})
