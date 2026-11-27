import { afterEach, expect, it, vi } from 'vitest'
import { rateLimit, readLimitedJson } from './server-limits'

afterEach(() => vi.useRealTimers())

it('限制声明长度和实际流式字节数，并接受上限内的 JSON', async () => {
  const content = JSON.stringify({ text: '简历' })
  const bytes = Buffer.byteLength(content)
  await expect(readLimitedJson(new Response(content), bytes)).resolves.toEqual({ text: '简历' })
  await expect(readLimitedJson(new Response(content), bytes - 1)).rejects.toThrow(RangeError)
  await expect(readLimitedJson(new Response('{}', { headers: { 'Content-Length': '100' } }), 12)).rejects.toThrow(RangeError)
})

it('服务端请求额度有固定上限，滑动窗口过期后恢复', () => {
  vi.useFakeTimers()
  for (let i = 0; i < 10; i++) expect(rateLimit().ok).toBe(true)
  expect(rateLimit()).toEqual({ ok: false, retryAfter: 60 })
  vi.advanceTimersByTime(60_000)
  expect(rateLimit()).toEqual({ ok: true })
})
