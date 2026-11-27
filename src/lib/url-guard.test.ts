import { lookup } from 'node:dns/promises'
import { createServer } from 'node:http'
import { afterEach, expect, it, vi } from 'vitest'
import { fetchModel, resolveModelAddress } from './url-guard'

vi.mock('node:dns/promises', () => ({ lookup: vi.fn() }))

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })

it('仅放行配置的协议、主机和端口', async () => {
  vi.stubEnv('ALLOWED_LLM_BASE_URLS', 'http://127.0.0.1:11434')
  await expect(resolveModelAddress('http://127.0.0.1:11434/v1')).resolves.toMatchObject({
    addresses: [{ address: '127.0.0.1', family: 4 }],
  })
  await expect(resolveModelAddress('http://127.0.0.1:8080/v1')).rejects.toThrow('白名单')
  await expect(resolveModelAddress('http://127.0.0.1:11434/v1?config=1')).rejects.toThrow('查询参数')
})

it('默认拒绝内网 IPv4、IPv6 及含内网地址的解析结果', async () => {
  vi.stubEnv('ALLOWED_LLM_BASE_URLS', '')
  await expect(resolveModelAddress('http://[::1]/v1')).rejects.toThrow('内网')
  await expect(resolveModelAddress('http://[::ffff:192.168.1.1]/v1')).rejects.toThrow('内网')
  vi.mocked(lookup).mockResolvedValue([{ address: '93.184.216.34', family: 4 }, { address: '127.0.0.1', family: 4 }])
  await expect(resolveModelAddress('https://models.example/v1')).rejects.toThrow('内网')
})

it('连接使用同一次 DNS 校验的地址，保留 Host，拒绝跳转', async () => {
  const paths: string[] = []
  const server = createServer((req, res) => {
    paths.push(req.url ?? '')
    if (req.url === '/v1/chat/completions') res.writeHead(302, { Location: '/unrequested' }).end()
    else res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ host: req.headers.host }))
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  try {
    const { port } = server.address() as { port: number }
    const base = `http://model.test:${port}`
    vi.stubEnv('ALLOWED_LLM_BASE_URLS', base)
    vi.mocked(lookup).mockResolvedValue([{ address: '127.0.0.1', family: 4 }])
    const result = await fetchModel(base + '/v1/', 'models', { signal: AbortSignal.timeout(3000) })
    expect(await result.json()).toEqual({ host: `model.test:${port}` })
    expect(lookup).toHaveBeenCalledTimes(1)
    await expect(fetchModel(base + '/v1', 'chat/completions', { signal: AbortSignal.timeout(3000) })).rejects.toThrow()
    expect(paths).toEqual(['/v1/models', '/v1/chat/completions'])
  } finally {
    server.closeAllConnections()
    await new Promise<void>(done => server.close(() => done()))
  }
})
