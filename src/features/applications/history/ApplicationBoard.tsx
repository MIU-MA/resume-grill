import { APPLICATION_STAGES, type ApplicationProgress } from '@/domain/application-progress'
import { applicationEntryStage, type ApplicationEntry } from './lib/application-entry'
import type { ApplicationAgenda } from './lib/application-agenda'
import { ApplicationAgendaSummary } from './ApplicationAgendaSummary'

export function ApplicationBoard({ entries, progress, agendas, onSelect }: {
  entries: ApplicationEntry[]
  progress: Record<string, ApplicationProgress>
  agendas: Map<string, ApplicationAgenda>
  onSelect: (id: string) => void
}) {
  const columns = [...Object.entries(APPLICATION_STAGES), ['delivery', '待发送 / 需处理']]
  return <div className="flex min-h-0 flex-1 gap-3 overflow-auto bg-surface-soft p-4" aria-label="投递漏斗看板">
    {columns.map(([stage, label]) => {
      const items = entries.filter(entry => (applicationEntryStage(entry, progress[entry.id]) ?? 'delivery') === stage)
      if (!items.length) return null
      return <section key={stage} className="flex w-64 shrink-0 flex-col border border-line bg-surface">
        <h2 className="m-0 border-b border-line p-3 text-label font-semibold">{label} · {items.length}</h2>
        <div className="min-h-0 space-y-2 overflow-auto p-2">
          {items.map(entry => <button type="button" key={entry.id} className="block w-full break-words border border-line p-3 text-left text-label hover:bg-surface-soft" onClick={() => onSelect(entry.id)}>
            <strong className="block">{entry.company}</strong>
            <span className="text-text-secondary">{entry.role || entry.contact}</span>
            <ApplicationAgendaSummary agenda={agendas.get(entry.id)!} />
          </button>)}
        </div>
      </section>
    })}
  </div>
}
