import type { ZodType } from 'zod'
import { fetchModel, ModelAddressError } from '@/lib/url-guard'

export type LlmConfig = {
  baseUrl: string
  apiKey: string
  model: string
}

export function getLlmConfig(): LlmConfig | null {
  const baseUrl = process.env.OPENAI_BASE_URL
  const apiKey = process.env.OPENAI_API_KEY
  const model = process.env.OPENAI_MODEL
  if (!baseUrl || !apiKey || !model) return null
  return { baseUrl, apiKey, model }
}

export function hasEnvLlm(): boolean {
  return getLlmConfig() !== null
}

export function resolveLlmConfig(client?: { baseUrl?: string; apiKey?: string; model?: string } | null): LlmConfig | null {
  if (client && client.baseUrl && client.apiKey && client.model) {
    return { baseUrl: client.baseUrl, apiKey: client.apiKey, model: client.model }
  }
  return getLlmConfig()
}

export async function llmStructured<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: ZodType<T>,
  config?: LlmConfig | null,
  options?: { signal?: AbortSignal; repair?: (value: unknown) => unknown },
): Promise<T> {
  const resolved = config ?? getLlmConfig()
  if (!resolved) {
    throw new Error('还没有设置模型，请在模型设置里填写接口地址、Key 和模型名称。')
  }


  const body: Record<string, unknown> = {
    model: resolved.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.3,
  }
  // These families use fixed/default sampling; sending temperature can reject the request.
  const modelId = resolved.model.split('/').at(-1) ?? resolved.model
  if (/^(?:gpt-[56](?:[.-]|$)|o[134](?:-|$)|kimi-k[23]|MiniMax-M[23])/i.test(modelId)) delete body.temperature
  // MiniMax's compatible endpoint doesn't document JSON mode. The prompt and Zod still enforce JSON.
  if (/^MiniMax-M/i.test(modelId)) delete body.response_format

  let res: Awaited<ReturnType<typeof fetchModel>>
  try {
    res = await fetchModel(resolved.baseUrl, 'chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resolved.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: options?.signal,
    })
  } catch (error) {
    if (error instanceof ModelAddressError) throw error
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new Error('模型请求超时，请稍后重试或缩短输入。')
    }
    throw new Error(`无法连接模型服务（${resolved.baseUrl}）：请检查 Base URL 是否可达或网络连接。`)
  }

  if (!res.ok) {
    await res.body?.cancel()
    throw new Error(`模型请求失败（${res.status}），请检查模型名、Key 和服务状态。`)
  }

  const data = (await res.json()) as {
    choices?: Array<{
      finish_reason?: string
      text?: string
      message?: { content?: string | Array<{ type?: string; text?: string }>; reasoning_content?: string }
    }>
  }
  const choice = data.choices?.[0]
  const content = normalizeMessageContent(choice?.message?.content) || normalizeMessageContent(choice?.message?.reasoning_content) || choice?.text
  if (!content) throw new Error('模型返回为空')

  if (choice?.finish_reason === 'length') {
    throw new Error('模型服务把结果截断了，请换用支持更长输出的模型后重试。')
  }

  let parsed: unknown
  try {
    parsed = parseModelJson(content)
  } catch {
    throw new Error('模型返回不是合法 JSON，请确认所选模型支持 JSON 输出。')
  }

  if (Array.isArray(parsed) && parsed.length === 1 && typeof parsed[0] === 'object' && parsed[0] !== null) {
    parsed = parsed[0]
  }

  if (options?.repair) {
    parsed = options.repair(parsed)
  }

  const validated = schema.safeParse(parsed)
  if (!validated.success) {
    const issue = validated.error.issues[0]
    const path = issue?.path.length ? issue.path.join('.') : '根对象'
    const issues = validated.error.issues.map((i) => `${i.path.join('.') || '根对象'}: ${i.message}`)
    if (process.env.NODE_ENV !== 'production') {
      console.error('[llmStructured] schema 校验失败，issues:\n' + issues.join('\n'))
      console.error('[llmStructured] 模型原文:', content.slice(0, 2000))
      console.error('[llmStructured] 解析后:', JSON.stringify(parsed).slice(0, 2000))
    } else {
      console.error('[llmStructured] schema validation failed', { model: resolved.model, issues })
    }
    throw new Error(`模型 JSON 字段不完整：${path} ${issue?.message ?? '格式不符合要求'}`)
  }
  return validated.data
}

function normalizeMessageContent(content: string | Array<{ type?: string; text?: string }> | undefined): string {
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  return content.map((part) => part.text ?? '').join('').trim()
}

export function parseModelJson(content: string): unknown {
  const trimmed = content.trim().replace(/^﻿/, '')
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim()
  for (const candidate of [trimmed, fenced]) {
    if (!candidate) continue
    try {
      return JSON.parse(candidate)
    } catch {
      // Some compatible APIs ignore response_format and wrap JSON in prose.
    }
  }

  const repaired = tryRepairTruncated(trimmed)
  if (repaired) return repaired

  for (let index = 0; index < trimmed.length; index++) {
    if (trimmed[index] !== '{' && trimmed[index] !== '[') continue
    const candidate = readBalancedJson(trimmed, index)
    if (candidate) {
      try {
        return JSON.parse(candidate)
      } catch {
      }
    }
  }

  throw new Error('No valid JSON object found')
}

function tryRepairTruncated(content: string): unknown {
  const firstBrace = content.indexOf('{')
  if (firstBrace < 0) return null
  const snipped = content.slice(firstBrace)
  const stack: string[] = []
  let inString = false
  let escaped = false
  for (const ch of snipped) {
    if (escaped) { escaped = false; continue }
    if (ch === '\\') { escaped = true; continue }
    if (ch === '"') { inString = !inString; continue }
    if (inString) continue
    if (ch === '{') stack.push('}')
    else if (ch === '[') stack.push(']')
    else if (ch === '}' || ch === ']') { if (stack.length > 0) stack.pop() }
  }
  const closing = stack.reverse().join('')
  if (!closing) return null
  try {
    return JSON.parse(snipped + closing)
  } catch {
    return null
  }
}

function readBalancedJson(value: string, start: number): string | null {
  const stack: string[] = []
  let inString = false
  let escaped = false

  for (let index = start; index < value.length; index++) {
    const char = value[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      continue
    }
    if (char === '{' || char === '[') stack.push(char)
    else if (char === '}' || char === ']') {
      const opening = stack.pop()
      if ((char === '}' && opening !== '{') || (char === ']' && opening !== '[')) return null
      if (stack.length === 0) return value.slice(start, index + 1)
    }
  }
  return null
}
