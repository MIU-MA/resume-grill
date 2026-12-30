import type { ApplicationProgress } from '@/domain/application-progress'

export const AGENDA_FILTERS = {
  all: '全部日程', due: '跟进已到期', today: '今天', week: '未来 7 天',
} as const
export type AgendaFilter = keyof typeof AGENDA_FILTERS
type Appointment = { kind: '面试' | '跟进'; at: number; today: boolean; due: boolean; week: boolean }
export type ApplicationAgenda = { appointments: Appointment[]; nextAction: string }

export function applicationAgenda(progress: ApplicationProgress | undefined, now: number): ApplicationAgenda {
  if (!progress || progress.stage === 'rejected' || progress.stage === 'withdrawn') return { appointments: [], nextAction: '' }
  // datetime-local uses the user's local calendar. A day can be 23 or 25 hours.
  const start = new Date(now).setHours(0, 0, 0, 0)
  const tomorrow = new Date(start)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const end = new Date(now)
  end.setDate(end.getDate() + 7)
  const appointments: Appointment[] = []
  const add = (kind: Appointment['kind'], when: string) => {
    const at = Date.parse(when)
    if (!Number.isFinite(at) || (kind === '面试' && at < start)) return
    appointments.push({ kind, at, today: at >= start && at < +tomorrow, due: kind === '跟进' && at <= now, week: at > now && at <= +end })
  }
  add('跟进', progress.followUpAt)
  add('面试', progress.interviewAt)
  appointments.sort((a, b) => a.at - b.at)
  return { appointments, nextAction: progress.nextAction?.trim() ?? '' }
}

export function matchingTime(agenda: ApplicationAgenda, filter: AgendaFilter) {
  return agenda.appointments.find(item => filter === 'all' || item[filter])?.at
}
