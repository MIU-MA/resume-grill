'use client'

import { useEffect, useMemo, useState } from 'react'
import { Bookmark, ExternalLink, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { useSessionState } from '@/hooks/use-session-state'
import { careerSites } from '@/data/career-sites'
import type { SeedJob } from '@/data/job-catalog'
import type { CareerDiscovery, CareerPage } from '@/domain/mail-schema'
import { careerJobRows, careerSiteKey, DIRECTION_LABELS, EMPLOYMENT_LABELS, inferDirection, inferEmployment, type CareerJobRow, type EmploymentType, type JobDirection } from './lib/career-jobs'
import { CareerPagePicker } from './CareerPagePicker'
import { useCareerJobs } from './hooks/use-career-jobs'
import { bookmarkId, bookmarkedLink, useJobBookmarks } from './hooks/use-job-bookmarks'
import { savedDate } from '../mail/lib/mail-presentation'

type JobKey = { sourceUrl: string; role: string }
function jobIndex(items: JobKey[]) {
  const jobs = new Set<string>()
  for (const item of items) if (item.sourceUrl) {
    const key = careerSiteKey(item.sourceUrl)
    jobs.add(key)
    jobs.add(key + '\n' + item.role.trim())
  }
  return (row: CareerJobRow) => jobs.has(row.kind === 'link' ? careerSiteKey(row.url) : bookmarkId(row))
}

function hostname(url: string) {
  try { return new URL(url).hostname } catch { return '官网' }
}
function siteKeyOf(url: string) {
  try { return careerSiteKey(url) } catch { return url }
}

export function CareerJobsView({ ready = true, records = [], connected, existingJobs, slots, discover, read, onConnect, onBusy, onError, onImported, onOpenApplications }: {
  ready?: boolean
  records?: JobKey[]
  connected: boolean
  existingJobs: Array<{ sourceUrl: string; role: string }>
  slots: number
  discover: (url: string) => Promise<CareerDiscovery>
  read: (url: string) => Promise<CareerPage>
  onConnect: () => void
  onBusy: (busy: boolean) => void
  onError: (message: string) => void
  onImported: (page: CareerPage) => void
  onOpenApplications: () => void
}) {
  const careers = useCareerJobs({ discover, read, connected, onConnect, onBusy, onError })
  const { saved, toggle, error: bookmarkError } = useJobBookmarks()
  const [onlySaved, setOnlySaved] = useSessionState('careers-bookmarked', false, (value): value is boolean => typeof value === 'boolean')
  const addedToList = useMemo(() => jobIndex(existingJobs), [existingJobs])
  const hasRecord = useMemo(() => jobIndex(records), [records])
  const [sourceOpen, setSourceOpen] = useState(false)
  const [sourceQuery, setSourceQuery] = useState('')
  const [jobQuery, setJobQuery] = useSessionState('careers-job-query', '', (value): value is string => typeof value === 'string')
  const [company, setCompany] = useSessionState('careers-company', '', (value): value is string => typeof value === 'string')
  const [employment, setEmployment] = useSessionState<'all' | EmploymentType>('careers-employment', 'all', (value): value is 'all' | EmploymentType => value === 'all' || value === 'campus' || value === 'social' || value === 'unknown')
  const [direction, setDirection] = useSessionState<'all' | JobDirection>('careers-direction', 'all', (value): value is 'all' | JobDirection => value === 'all' || (typeof value === 'string' && value in DIRECTION_LABELS))
  const [onlyUnadded, setOnlyUnadded] = useSessionState('careers-unadded', false, (value): value is boolean => typeof value === 'boolean')
  const [adding, setAdding] = useState<string | null>(null)
  const [pickerPages, setPickerPages] = useState<CareerPage[]>([])
  const [seedJobs, setSeedJobs] = useState<SeedJob[]>([])
  const [catalogError, setCatalogError] = useState(false)
  useEffect(() => {
    let active = true
    void import('@/data/job-catalog').then(({ seedJobs }) => {
      if (active) setSeedJobs(seedJobs)
    }).catch(() => {
      if (active) setCatalogError(true)
    })
    return () => { active = false }
  }, [])
  const rows = useMemo<CareerJobRow[]>(() => {
    const cached = careerJobRows(careers.store)
    const seen = new Set(cached.map(bookmarkId))
    const seeded = seedJobs
      .filter(job => !seen.has(bookmarkId(job)))
      .map(job => ({
        id: `seed:${job.url}\n${job.role}`,
        company: job.company,
        role: job.role,
        url: job.url,
        sourceUrl: job.sourceUrl,
        email: job.email,
        fetchedAt: job.fetchedAt,
        siteUrl: job.sourceUrl,
        kind: 'page' as const,
        employment: inferEmployment(job.role, job.url, job.sourceUrl),
        direction: inferDirection(job.role, job.url, job.sourceUrl),
        page: {
          url: job.url,
          title: job.role,
          company: job.company,
          role: job.role,
          emails: job.email ? [{ email: job.email, context: '预置职位快照' }] : [],
          recommendedEmail: job.email,
          notes: ['来自仓库预置的公开职位快照。'],
          links: [],
        },
      }))
    for (const job of seeded) seen.add(bookmarkId(job))
    const unavailable = [...saved].filter(([id]) => !seen.has(id)).map(([, job]) => bookmarkedLink(job))
    return [...cached, ...seeded, ...unavailable].sort((a, b) => b.fetchedAt - a.fetchedAt || a.company.localeCompare(b.company, 'zh-CN') || a.role.localeCompare(b.role, 'zh-CN'))
  }, [careers.store, seedJobs, saved])
  const rowsBySite = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of rows) { const key = siteKeyOf(row.siteUrl); map.set(key, (map.get(key) ?? 0) + 1) }
    return map
  }, [rows])
  const seedBySite = useMemo(() => {
    const map = new Map<string, number>()
    for (const job of seedJobs) { const key = siteKeyOf(job.sourceUrl); map.set(key, (map.get(key) ?? 0) + 1) }
    return map
  }, [seedJobs])
  const readCompanies = useMemo(() => {
    const seen = new Map<string, string>()
    for (const row of rows) seen.set(siteKeyOf(row.siteUrl), row.company)
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'zh-CN'))
  }, [rows])
  const readCount = new Set([...Object.values(careers.store.sites).filter(site => site.status === 'ok').map(site => siteKeyOf(site.url)), ...seedBySite.keys()]).size
  const visible = useMemo(() => {
    const terms = jobQuery.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean)
    return rows.filter(row => {
      if (company && siteKeyOf(row.siteUrl) !== company) return false
      if (employment !== 'all' && row.employment !== employment) return false
      if (direction !== 'all' && row.direction !== direction) return false
      if (onlyUnadded && addedToList(row)) return false
      if (onlySaved && !saved.has(bookmarkId(row))) return false
      if (!terms.length) return true
      const search = [row.company, row.role, row.url, row.email, row.page?.jobDescription, DIRECTION_LABELS[row.direction], EMPLOYMENT_LABELS[row.employment]]
        .join(' ').normalize('NFKC').toLowerCase()
      return terms.every(term => search.includes(term))
    })
  }, [company, direction, employment, addedToList, jobQuery, onlyUnadded, onlySaved, saved, rows])
  const sites = useMemo(() => {
    const term = sourceQuery.trim().toLowerCase()
    return careerSites.filter(site => !term || `${site.company} ${site.url} ${(site.aliases ?? []).join(' ')}`.toLowerCase().includes(term))
  }, [sourceQuery])
  const filtered = !!jobQuery.trim() || !!company || employment !== 'all' || direction !== 'all' || onlyUnadded || onlySaved
  const clearFilters = () => { setJobQuery(''); setCompany(''); setEmployment('all'); setDirection('all'); setOnlyUnadded(false); setOnlySaved(false) }
  const add = async (row: CareerJobRow) => {
    if (!ready || adding) return
    if (slots <= 0) { onError('清单已满 20 个岗位，请先发送或移除后再添加。'); return }
    if (addedToList(row)) return
    setAdding(row.id); careers.setError('')
    try {
      if (row.page) onImported({ ...row.page, company: row.page.company || row.company, role: row.role })
      else if (!connected) onImported({
        url: row.url, company: row.company, role: row.role, title: row.role, emails: [], recommendedEmail: '',
        notes: ['已保存招聘链接，请到原页面核对岗位详情。'],
      })
      else {
        const page = await careers.readPage(row.url)
        if ((page.jobs?.length ?? 0) > 1 && !page.role) setPickerPages([page])
        else onImported(page)
      }
    } catch (cause) { careers.setError(cause instanceof Error ? cause.message : '读取岗位失败，请稍后重试。') }
    finally { setAdding(null) }
  }
  const readSiteNow = (site: { company: string; url: string }) => { void careers.readSite(site.company, site.url) }
  return <section className="jobs-browser flex min-h-0 flex-1 flex-col bg-surface" aria-label="职位清单">
    <div className="flex flex-none flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
      <div>
        <p className="m-0 text-body text-text-secondary"><strong>共 {rows.length} 个职位</strong>　已读取 {readCount} / {careerSites.length} 家官网<span className="max-md:hidden"> · 含预置和本机缓存的职位</span></p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="h-9 px-3 text-label" onClick={onOpenApplications}>查看投递清单{slots < 20 ? ' (' + (20 - slots) + ')' : ''}</Button>
        {careers.allProgress ? <Button variant="secondary" className="h-9 px-3 text-label" onClick={careers.cancelReadAll}>停止更新 {careers.allProgress.done}/{careers.allProgress.total}</Button> : <Button variant="secondary" className="h-9 px-3 text-label" disabled={!!careers.busyUrl} onClick={() => void careers.readAll(careerSites)}><RefreshCw size={14} />更新全部</Button>}
        <Button className="h-9 px-3 text-label" onClick={() => setSourceOpen(true)}><RefreshCw size={14} />读取官网</Button>
      </div>
    </div>
    {!connected && <div className="flex flex-none flex-wrap items-center gap-3 border-b border-line bg-info-soft px-4 py-2 text-label text-info sm:px-5"><span><span className="max-md:hidden">已收录的职位可直接收藏或加入投递清单。</span>读取官网岗位需要连接本机执行器。</span><button type="button" className="underline" onClick={onConnect}>连接本机</button></div>}
    {slots <= 0 && <p role="status" className="m-0 border-b border-line px-4 py-2 text-label text-warning">投递清单已满 20 个岗位，仍可收藏感兴趣的职位。</p>}
    {(careers.error || bookmarkError || careers.busyUrl || catalogError) && <div className="flex flex-none items-center gap-2 border-b border-line px-4 py-2 text-body text-text-secondary sm:px-5" role="status">{careers.busyUrl ? <><RefreshCw size={14} className="animate-spin" />正在读取官网岗位…</> : bookmarkError || careers.error || '预置岗位加载失败，可刷新页面或读取官网。'}</div>}
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="job-filters flex flex-none flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 sm:px-5">
        <label className="relative min-w-[180px] flex-1 sm:max-w-[360px]">
          <input className="mail-input h-9 w-full" aria-label="筛选岗位" type="search" placeholder="搜索公司、岗位、要求，空格分词" value={jobQuery} onChange={event => setJobQuery(event.target.value)} />
        </label>
        <div className="flex items-center border border-line bg-white p-0.5" role="group" aria-label="按招聘类型筛选">
          {([['all', '全部'], ['campus', '校招'], ['social', '社招'], ['unknown', '未标注']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={employment === key} className={`h-7 px-2.5 text-label ${employment === key ? 'bg-brand text-white' : 'text-text-secondary hover:bg-surface-hover'}`} onClick={() => setEmployment(key)}>{label}</button>)}
        </div>
        <select className="mail-input h-9 w-auto min-w-[120px]" aria-label="按岗位方向筛选" value={direction} onChange={event => setDirection(event.target.value as 'all' | JobDirection)}>
          <option value="all">全部方向</option>
          {Object.entries(DIRECTION_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select className="mail-input h-9 w-auto min-w-[150px]" aria-label="按公司筛选" value={company} onChange={event => setCompany(event.target.value)}>
          <option value="">全部公司</option>
          {readCompanies.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        <button type="button" aria-pressed={onlyUnadded} className={`h-8 px-2.5 text-label ${onlyUnadded ? 'bg-brand text-white' : 'text-text-secondary hover:bg-surface-hover'}`} onClick={() => setOnlyUnadded(value => !value)}>未加入清单</button>
        <button type="button" aria-pressed={onlySaved} className={`flex h-8 items-center gap-1 px-2 text-label ${onlySaved ? 'bg-brand text-white' : 'text-text-secondary hover:bg-surface-hover'}`} onClick={() => setOnlySaved(value => !value)}><Bookmark size={14} fill={onlySaved ? 'currentColor' : 'none'}/>已收藏 {saved.size}</button>
        {filtered && <button type="button" className="text-label text-info hover:underline" onClick={clearFilters}>清除筛选</button>}
        <span className="ml-auto text-meta text-text-tertiary" aria-live="polite">{visible.length} 个</span>
      </div>
      {pickerPages.length > 0 && <div className="flex-none border-b border-line bg-surface-soft px-4 py-3 sm:px-5"><p className="mb-2 mt-0 text-body text-text-secondary">这个链接包含多个岗位，选择要加入清单的一个。</p><CareerPagePicker pages={pickerPages} existing={existingJobs} disabled={!ready || slots <= 0} onChoose={page => { onImported(page); setPickerPages([]) }} /></div>}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-[minmax(0,1fr)_140px_130px_100px_146px] items-center gap-2 border-b border-line bg-surface-soft px-4 py-2 text-meta text-text-tertiary max-[900px]:grid-cols-[minmax(0,1fr)_110px]">
          <span>公司 / 岗位</span><span className="max-[900px]:hidden">邮箱</span><span className="max-[900px]:hidden">来源</span><span className="max-[900px]:hidden">读取时间</span><span>操作</span>
        </div>
        {!careers.hydrated ? <p className="px-4 py-10 text-body text-text-tertiary">正在读取岗位缓存…</p> : visible.length === 0 ? <div className="px-4 py-12 text-center">
          <p className="m-0 text-body font-medium">{rows.length === 0 ? readCount > 0 ? '已读取的官网里没有岗位' : '还没有读取岗位' : onlySaved && !saved.size ? '还没有收藏职位' : '没有符合筛选的岗位'}</p>
          <p className="mx-auto mt-2 max-w-md text-body leading-relaxed text-text-tertiary">{rows.length === 0 ? readCount > 0 ? '可以重新读取这些官网，或换一批公司。' : '点“更新全部”，逐家读取官网；读完后这里就是完整职位清单。' : onlySaved && !saved.size ? '点击「已收藏」返回全部职位，用书签图标收藏想稍后再看的岗位。' : '换一个关键词，或清除筛选条件。'}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">{rows.length === 0 && <><Button onClick={() => void careers.readAll(careerSites)}>更新全部官网</Button><Button variant="secondary" onClick={() => setSourceOpen(true)}>选公司读取</Button></>}</div>
        </div> : <div className="divide-y divide-line">
          {visible.map(row => {
            const added = addedToList(row)
            const bookmarked = saved.has(bookmarkId(row))
            return <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_140px_130px_100px_146px] items-center gap-2 px-4 py-3 max-[900px]:grid-cols-[minmax(0,1fr)_110px]">
              <div className="min-w-0">
                <a href={row.url} target="_blank" rel="noopener noreferrer" className="block truncate text-label font-semibold text-text-primary hover:text-accent max-[900px]:whitespace-normal max-[900px]:break-words">{row.role}</a>
                <span className="mt-0.5 block truncate text-meta text-text-tertiary">{hasRecord(row) && <span className="mr-2 font-medium text-info">有投递记录</span>}{row.company} · {EMPLOYMENT_LABELS[row.employment]} · {DIRECTION_LABELS[row.direction]}{row.kind === 'link' ? ' · 岗位链接' : ''}</span>
                <span className="text-meta text-text-tertiary min-[901px]:hidden">{savedDate(row.fetchedAt)} 读取</span>
              </div>
              <span className="truncate text-meta text-text-secondary max-[900px]:hidden">{row.email || '—'}</span>
              <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" className="truncate text-meta text-text-tertiary underline max-[900px]:hidden">{hostname(row.sourceUrl)}</a>
              <span className="text-meta text-text-tertiary max-[900px]:hidden">{savedDate(row.fetchedAt)}</span>
              <div className="flex items-center justify-end gap-1">
                <button type="button" className={`grid size-8 shrink-0 place-items-center hover:bg-surface-hover ${bookmarked ? 'text-info' : 'text-text-tertiary'}`}
                  aria-label={`${bookmarked ? '取消收藏' : '收藏'} ${row.company} ${row.role}`} title={bookmarked ? '取消收藏' : '收藏到当前浏览器'} aria-pressed={bookmarked} onClick={() => toggle(row)}>
                  <Bookmark size={16} fill={bookmarked ? 'currentColor' : 'none'} />
                </button>
                <a href={row.url} target="_blank" rel="noopener noreferrer" className="hidden size-8 place-items-center text-text-tertiary hover:text-text-primary min-[901px]:grid" aria-label={`打开 ${row.role}`}><ExternalLink size={14} /></a>
                <Button variant="secondary" className="h-7 px-2 text-label" aria-label={added ? `${row.role} 已加入` : `加入 ${row.role}`} disabled={!ready || slots <= 0 || added || !!adding} loading={adding === row.id} onClick={() => void add(row)}>{added ? '已加入' : '加入清单'}</Button>
              </div>
            </div>
          })}
        </div>}
      </div>
    </div>

    {sourceOpen && <Dialog open onClose={() => setSourceOpen(false)} label="读取招聘官网" panelClassName="w-[min(720px,calc(100%-24px))] max-h-[calc(100dvh-32px)] overflow-y-auto border border-line bg-white">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-3">
        <div><h2 className="m-0 text-section font-semibold">读取招聘官网</h2><p className="mb-0 mt-1 text-meta text-text-tertiary">读取只访问公开页面，不会投递或填写表单。结果会缓存到本地。</p></div>
        <Button variant="secondary" className="h-8 px-3 text-label" onClick={() => setSourceOpen(false)}>关闭</Button>
      </header>
      <div className="border-b border-line px-5 py-3">
        <label className="relative block">
          <input className="mail-input h-9 w-full" aria-label="筛选招聘官网" placeholder="筛选公司、别名或域名" value={sourceQuery} onChange={event => setSourceQuery(event.target.value)} />
        </label>
      </div>
      <div className="divide-y divide-line">
        {sites.map(site => {
          const key = siteKeyOf(site.url)
          const snapshot = careers.store.sites[key]
          const count = rowsBySite.get(key) ?? 0
          return <div key={key} className="flex items-center gap-3 px-5 py-3">
            <div className="min-w-0 flex-1">
              <a href={site.url} target="_blank" rel="noopener noreferrer" className="block truncate text-label font-medium hover:text-accent">{site.company}</a>
              <span className={`mt-0.5 block truncate text-meta ${snapshot?.status === 'failed' ? 'text-danger' : 'text-text-tertiary'}`}>{snapshot ? snapshot.status === 'failed' ? `读取失败 · ${snapshot.error ?? '可重试'}` : `${snapshot.pagesRead} 页 · ${count} 个岗位 · ${savedDate(snapshot.fetchedAt)}` : seedBySite.get(key) ? `预置 ${seedBySite.get(key)} 个岗位` : '未读取'}</span>
            </div>
            <Button variant="secondary" className="h-8 px-3 text-label" disabled={!!careers.busyUrl} loading={careers.busyUrl === site.url} onClick={() => readSiteNow(site)}>{careers.busyUrl === site.url ? '读取中' : snapshot ? '重新读取' : '读取'}</Button>
          </div>
        })}
        {!sites.length && <p className="px-5 py-8 text-center text-body text-text-tertiary">没有匹配的官网。</p>}
      </div>
    </Dialog>}
  </section>
}
