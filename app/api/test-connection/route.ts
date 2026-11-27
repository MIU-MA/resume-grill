import { NextResponse } from 'next/server'
import { z } from 'zod'
import { llmStructured, resolveLlmConfig } from '@/providers/openai-compatible'
import { rateLimit, readLimitedJson, withTimeout } from '@/lib/server-limits'

const TEST_CONNECTION_TIMEOUT = 15_000

const requestSchema = z.object({
  llm: z.object({
    baseUrl: z.string().min(1),
    apiKey: z.string().min(1),
    model: z.string().min(1),
  }).optional(),
})

const echoSchema = z.object({ ok: z.boolean() })

export async function POST(request: Request) {
  const limit = rateLimit()
  if (!limit.ok) {
    return NextResponse.json({ error: `请求过于频繁，请 ${limit.retryAfter} 秒后再试` }, { status: 429 })
  }

  let body: z.infer<typeof requestSchema>
  try {
    body = requestSchema.parse(await readLimitedJson(request, 16_000))
  } catch (error) {
    return NextResponse.json({ error: error instanceof RangeError ? '请求内容过大，请缩短输入后重试。' : '请填写有效的接口地址、API Key 和模型名称。' }, { status: error instanceof RangeError ? 413 : 400 })
  }

  try {
    const config = resolveLlmConfig(body.llm ?? null)
    if (!config) {
      return NextResponse.json({ error: '请填写 Base URL / API Key / Model' }, { status: 400 })
    }

    await llmStructured(
      '你是一个测试助手。请只输出 JSON：{"ok": true}',
      '请用 JSON 回复 ok',
      echoSchema,
      config,
      { signal: withTimeout(TEST_CONNECTION_TIMEOUT) },
    )

    return NextResponse.json({ success: true, model: config.model })
  } catch (error) {
    const message = error instanceof Error ? error.message : '连接测试失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
