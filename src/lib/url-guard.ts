import type { LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'
import { Agent, fetch, type RequestInit } from 'undici'

const RESERVED_HOSTNAMES = new Set(['metadata.google.internal', 'metadata.aws.internal', 'metadata', 'localhost'])

export class ModelAddressError extends Error {}

function allowedOrigins() {
  return (process.env.ALLOWED_LLM_BASE_URLS ?? '').split(',').map(entry => entry.trim()).filter(Boolean).map(entry => {
    try { return new URL(entry).origin } catch { return entry }
  })
}

export async function resolveModelAddress(base: string): Promise<{ url: URL; addresses: LookupAddress[] }> {
  let url: URL
  try { url = new URL(base) } catch { throw new ModelAddressError('Base URL 格式不合法。') }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ModelAddressError('Base URL 仅支持 HTTP 或 HTTPS。')
  if (url.username || url.password || url.search || url.hash) throw new ModelAddressError('接口地址不能包含账号、查询参数或片段。')

  const origins = allowedOrigins()
  if (origins.length && !origins.includes(url.origin)) throw new ModelAddressError('该 Base URL 不在服务端允许的白名单内。')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (!origins.length && RESERVED_HOSTNAMES.has(host.replace(/\.$/, ''))) throw new ModelAddressError('不允许访问该地址。')

  let addresses: LookupAddress[]
  const family = isIP(host)
  try { addresses = family ? [{ address: host, family }] : await lookup(host, { all: true }) }
  catch { throw new ModelAddressError('无法解析模型服务的主机名。') }
  if (!addresses.length) throw new ModelAddressError('无法解析模型服务的主机名。')
  if (!origins.length && addresses.some(({ address }) => ipaddr.process(address).range() !== 'unicast')) {
    throw new ModelAddressError('不允许访问内网或保留地址。使用自建模型时，请在服务端配置白名单。')
  }
  return { url, addresses }
}

export async function fetchModel(base: string, endpoint: 'chat/completions' | 'models' | 'audio/transcriptions', init: RequestInit) {
  const { url, addresses } = await resolveModelAddress(base)
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${endpoint}`
  const dispatcher = new Agent({
    connect: {
      lookup: (_hostname, options, callback) => {
        const candidates = options.family ? addresses.filter(address => address.family === options.family) : addresses
        if (!candidates.length) return callback(new Error('模型地址没有可用的 IP。'), '', 0)
        // Keep the original hostname for TLS and HTTP while connecting only to validated addresses.
        if (options.all) return callback(null, candidates)
        return callback(null, candidates[0].address, candidates[0].family)
      },
    },
  })
  try {
    const response = await fetch(url, { ...init, dispatcher, redirect: 'error', cache: 'no-store' })
    void dispatcher.close().catch(() => undefined)
    return response
  } catch (error) {
    await dispatcher.destroy().catch(() => undefined)
    throw error
  }
}
