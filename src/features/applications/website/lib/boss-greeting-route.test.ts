import { expect, it, vi } from 'vitest'
import { POST } from '../../../../../app/api/boss/greeting/route'
import { llmStructured, resolveLlmConfig } from '@/providers/openai-compatible'

vi.mock('@/providers/openai-compatible', () => ({
  llmStructured: vi.fn(),
  resolveLlmConfig: vi.fn(),
}))

const input = {
  company: '示例公司', title: '全栈开发',
  resumeText: '使用 React 和 Node.js 开发订单查询。', jobDescription: '负责订单页和查询接口的开发。',
}
const request = (sources = input) => new Request('http://localhost/api/boss/greeting', { method: 'POST', body: JSON.stringify(sources) })

it('使用真实简历引用校验生成结果，并拒绝虚构引用', async () => {
  vi.mocked(resolveLlmConfig).mockReturnValue({ baseUrl: 'https://example.com/v1', apiKey: 'test', model: 'test' })
  const greeting = '你好，我想应聘全栈开发。我做过订单查询，方便聊聊吗？'
  vi.mocked(llmStructured).mockImplementationOnce(async (_prompt, _user, schema) => schema.parse({ greeting, evidence: input.resumeText }))
  const valid = await POST(request())
  expect(valid.status).toBe(200)
  expect(await valid.json()).toEqual({ greeting, evidence: input.resumeText })
  vi.mocked(llmStructured).mockImplementationOnce(async (_prompt, _user, schema) => schema.parse({ greeting, evidence: '搭建百万级消息平台。' }))
  expect((await POST(request())).status).toBe(502)
  vi.mocked(llmStructured).mockImplementationOnce(async (_prompt, _user, schema) => schema.parse({
    greeting: `你好，我想应聘全栈开发。${input.resumeText}方便聊聊吗？`, evidence: input.resumeText,
  }))
  const copied = await POST(request())
  expect(copied.status).toBe(502)
  expect((await copied.json()).error).toContain('简历原句')
  const title = 'Senior Full Stack Developer'
  vi.mocked(llmStructured).mockImplementationOnce(async (_prompt, _user, schema) => schema.parse({ greeting: `你好，我想应聘 ${title}，方便聊聊吗？`, evidence: '' }))
  expect((await POST(request({ ...input, title, resumeText: title + '\n' + input.resumeText }))).status).toBe(200)
})
