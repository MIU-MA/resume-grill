
export const MAX_RAWTEXT = 20_000 // 简历文本字符上限
export const MAX_TURNS = 40 // 历史交互上限，留出不计入追问次数的解释轮次
export const MAX_ANSWER = 4_000 // 单轮答案字符上限
export const ANALYZE_TIMEOUT = 120_000
export const INTERVIEW_TIMEOUT = 90_000
export const SUMMARIZE_TIMEOUT = 45_000

const WINDOW_MS = 60_000
const MAX_REQS = 10 // 每个服务端实例共用额度，不信任请求携带的代理头
const server = globalThis as typeof globalThis & { resumeGrillModelRequestTimes?: number[] }
const hits = (server.resumeGrillModelRequestTimes ??= [])

export type RateLimitResult = { ok: true } | { ok: false; retryAfter: number }

export function rateLimit(): RateLimitResult {
  const now = Date.now()
  while (hits.length && now - hits[0] >= WINDOW_MS) hits.shift()
  if (hits.length >= MAX_REQS) {
    return { ok: false, retryAfter: Math.ceil((WINDOW_MS - (now - hits[0])) / 1000) }
  }
  hits.push(now)
  return { ok: true }
}

export function withTimeout(ms: number): AbortSignal {
  return AbortSignal.timeout(ms)
}

type ByteReader = {
  read(): Promise<ReadableStreamReadResult<Uint8Array>>
  cancel(): Promise<void>
  releaseLock(): void
}
type BodySource = {
  headers: Pick<Headers, 'get'>
  body: { getReader(): ByteReader; cancel(): Promise<void> } | null
}

export async function readLimitedBody(source: BodySource, maxBytes: number): Promise<Buffer> {
  if (Number(source.headers.get('content-length')) > maxBytes) {
    void source.body?.cancel().catch(() => undefined)
    throw new RangeError('请求内容过大')
  }
  const reader = source.body?.getReader()
  if (!reader) throw new Error('缺少请求内容')
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        void reader.cancel().catch(() => undefined)
        throw new RangeError('请求内容过大')
      }
      chunks.push(value)
    }
  } finally { reader.releaseLock() }
  return Buffer.concat(chunks, size)
}

export async function readLimitedJson(source: BodySource, maxBytes: number): Promise<unknown> {
  return JSON.parse((await readLimitedBody(source, maxBytes)).toString('utf8'))
}
