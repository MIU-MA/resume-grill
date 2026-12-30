import type { ApplicationAgenda } from './lib/application-agenda'

export function ApplicationAgendaSummary({ agenda }: { agenda: ApplicationAgenda }) {
  if (!agenda.appointments.length && !agenda.nextAction) return null
  return <span className="mt-1.5 block text-label">
    {agenda.appointments.map(({ kind, at, today, due }) => {
      const date = new Date(at)
      const day = today ? '今天' : date.toLocaleDateString('zh-CN')
      const time = date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
      return <time key={kind} dateTime={date.toISOString()} className={due ? 'block font-medium text-warning' : 'block text-info'}>
        {due ? '跟进已到期' : kind} · {day} {time}
      </time>
    })}
    {agenda.nextAction && <span className="mt-0.5 block truncate text-text-secondary" title={agenda.nextAction}>下一步 · {agenda.nextAction}</span>}
  </span>
}
