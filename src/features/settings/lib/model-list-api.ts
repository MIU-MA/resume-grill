import { z } from 'zod'
import { fetchModel, ModelAddressError } from '@/lib/url-guard'
import { rateLimit, readLimitedJson, withTimeout } from '@/lib/server-limits'

const credentials = z.object({ baseUrl: z.string().trim().min(1).max(2048), apiKey: z.string().trim().min(1).max(4096) })
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function handleModelList(request: Request) {
  const limit = rateLimit()
  if (!limit.ok) return json({ error: `请求较多，请 ${limit.retryAfter} 秒后重试。` }, 429)
  let config: z.infer<typeof credentials>
  try { config = credentials.parse(await readLimitedJson(request, 16_000)) }
  catch (error) { return json({ error: error instanceof RangeError ? '请求内容过大。' : '请填写接口地址和 API Key。' }, error instanceof RangeError ? 413 : 400) }
  try {
    const response = await fetchModel(config.baseUrl, 'models', {
      headers: { Authorization: `Bearer ${config.apiKey}` },
      signal: AbortSignal.any([request.signal, withTimeout(12000)]),
    })
    if (!response.ok) {
      await response.body?.cancel()
      return json({ error: response.status === 401 || response.status === 403 ? '读取被拒绝，请核对当前供应商的 Key 和权限。' : response.status === 404 || response.status === 405 ? '这个服务没有提供模型列表，可以手动填写型号。' : `服务暂未返回模型列表（${response.status}），可以稍后重试或手动填写。` }, 502)
    }
    const result = z.object({ data: z.array(z.object({ id: z.string().trim().min(1).max(200) }).passthrough()) }).parse(await readLimitedJson(response, 4 * 1024 * 1024))
    const models = [...new Set(result.data.map(model => model.id))].sort((a, b) => a.localeCompare(b)).slice(0, 2000)
    return json({ models })
  } catch (error) {
    if (error instanceof ModelAddressError) return json({ error: error.message }, 400)
    return json({ error: '未能读取模型列表，可以稍后重试或手动填写型号。' }, 502)
  }
}
