import { describe, expect, it, vi } from 'vitest'
import { fetchModel } from '@/lib/url-guard'
import { z } from 'zod'
import { llmStructured, parseModelJson } from './openai-compatible'

vi.mock('@/lib/url-guard', async original => ({ ...await original<typeof import('@/lib/url-guard')>(), fetchModel: vi.fn() }))

describe('model output limits', () => {
  const config = { baseUrl: 'https://provider.example/v1', apiKey: 'test-key', model: 'test-model' }
  it.each(['gpt-6-luna', 'openai/gpt-6.1-sol', 'kimi-k3.1-pro', 'MiniMax-M3.1-Flash'])('新型号 %s 不发送固定采样参数，保留原型号', async model => {
    const fetchMock = vi.fn(async () => Response.json({ choices: [{ message: { content: '{"ok":true}' } }] }))
    vi.mocked(fetchModel).mockImplementationOnce(fetchMock)
    await llmStructured('只输出 JSON', '检查', z.object({ ok: z.boolean() }), { ...config, baseUrl: config.baseUrl + '/', model })
    const [url, endpoint, init] = fetchMock.mock.calls[0]
    const body = JSON.parse(init.body)
    expect(url).toBe(config.baseUrl + '/')
    expect(endpoint).toBe('chat/completions')
    expect(body.model).toBe(model)
    expect(body).not.toHaveProperty('temperature')
    if (model.startsWith('MiniMax')) expect(body).not.toHaveProperty('response_format')
    else expect(body.response_format).toEqual({ type: 'json_object' })
  })
  it('leaves output length to the provider and forwards the complete input', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: '{"summary":"完整结果"}' } }],
    })))
    vi.mocked(fetchModel).mockImplementationOnce(fetchMock)
    const input = '详细经历'.repeat(1500) + '\n最后一段：负责接口重试。'
    const result = await llmStructured('检查简历', input, z.object({ summary: z.string() }), config)
    const [, , request] = fetchMock.mock.calls[0]
    const body = JSON.parse(request.body)
    expect(body.messages[1].content).toBe(input)
    expect(body).not.toHaveProperty('max_tokens')
    expect(body).not.toHaveProperty('max_completion_tokens')
    expect(body).not.toHaveProperty('max_output_tokens')
    expect(result.summary).toBe('完整结果')
  })

  it('still rejects results truncated by the upstream model', async () => {
    vi.mocked(fetchModel).mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ finish_reason: 'length', message: { content: '{"summary":"半截' } }],
    })))
    await expect(llmStructured('检查简历', '正文', z.object({ summary: z.string() }), config)).rejects.toThrow('截断')
  })
})

describe('parseModelJson', () => {
  it('parses a plain JSON response', () => {
    expect(parseModelJson('{"candidate":"张三","claims":[]}')).toEqual({ candidate: '张三', claims: [] })
  })

  it('parses JSON wrapped in a markdown code block', () => {
    expect(parseModelJson('```json\n{"candidate":"张三"}\n```')).toEqual({ candidate: '张三' })
  })

  it('extracts a balanced JSON object from model prose', () => {
    expect(parseModelJson('分析完成，结果如下：\n{"summary":"包含 { 字符也不会中断"}\n以上。')).toEqual({
      summary: '包含 { 字符也不会中断',
    })
  })

  it('repairs truncated JSON by closing unmatched brackets', () => {
    expect(parseModelJson('{"candidate":"张三","claims":[')).toEqual({
      candidate: '张三',
      claims: [],
    })
  })

  it('rejects JSON truncated mid-string', () => {
    expect(() => parseModelJson('{"candidate":"张')).toThrow()
  })
})
