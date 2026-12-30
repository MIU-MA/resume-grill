'use client'

import { useEffect, useState } from 'react'
import { sourceUrlSchema } from '@/domain/mail-schema'
import { careerSiteKey, inferDirection, inferEmployment, type CareerJobRow } from '../lib/career-jobs'

const KEY = 'resume-grill:job-bookmarks:v1'
type Bookmark = Pick<CareerJobRow, 'company' | 'role' | 'url' | 'siteUrl' | 'fetchedAt'>

export function bookmarkId(job: Pick<Bookmark, 'url' | 'role'>) {
  return careerSiteKey(job.url) + '\n' + job.role.trim()
}

function read(): Map<string, Bookmark> {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
  if (!Array.isArray(saved)) throw new Error('invalid bookmarks')
  const jobs = new Map<string, Bookmark>()
  for (const item of saved) {
    if (item && typeof item.company === 'string' && typeof item.role === 'string' && Number.isFinite(item.fetchedAt)
      && sourceUrlSchema.safeParse(item.url).success && sourceUrlSchema.safeParse(item.siteUrl).success) {
      jobs.set(bookmarkId(item), item)
    }
  }
  return jobs
}

// Retain a link when a later catalog refresh no longer lists the job.
// Do not retain contacts, application details or the job description.
export function bookmarkedLink(item: Bookmark): CareerJobRow {
  return {
    ...item, id: bookmarkId(item), kind: 'link', sourceUrl: item.url, email: '',
    employment: inferEmployment(item.role, item.url), direction: inferDirection(item.role, item.url),
  }
}

export function useJobBookmarks() {
  const [saved, setSaved] = useState(new Map<string, Bookmark>())
  const [error, setError] = useState('')
  useEffect(() => {
    const refresh = () => {
      try { setSaved(read()); setError('') }
      catch { setError('无法读取职位收藏，请检查浏览器存储权限。') }
    }
    const changed = (event: StorageEvent) => { if (!event.key || event.key === KEY) refresh() }
    refresh()
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [])
  function toggle({ url, company, role, siteUrl, fetchedAt }: CareerJobRow) {
    try {
      const next = read()
      const id = bookmarkId({ url, role })
      if (saved.has(id)) next.delete(id)
      else next.set(id, { url, company, role, siteUrl, fetchedAt })
      localStorage.setItem(KEY, JSON.stringify([...next.values()]))
      setSaved(next)
      setError('')
    } catch { setError('收藏更新失败，请检查浏览器存储空间或权限后重试。') }
  }
  return { saved, error, toggle }
}
