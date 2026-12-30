import { Check, Lightbulb } from 'lucide-react'
import type { KnowledgeItem } from '@/domain/knowledge'
import { KNOWLEDGE_SOURCE_META } from '@/features/knowledge/knowledge-meta'

type KnowledgeListProps = {
  items: KnowledgeItem[]
  selectedId: string | null
  drafts: string[]
  onReset: () => void
  onSelect: (id: string) => void
}

export function KnowledgeList({
  items,
  selectedId,
  drafts,
  onReset,
  onSelect,
}: KnowledgeListProps) {
  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-card ring-1 ring-black/[0.03]">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="text-body font-bold">笔记列表</div>
        <div className="text-meta text-text-tertiary">{items.length} 条</div>
      </div>
      {items.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <Lightbulb size={22} className="mx-auto mb-3 text-text-tertiary" />
          <p className="m-0 text-body font-semibold text-text-primary">
            没有符合条件的笔记
          </p>
          <button type="button" className="mt-2 text-label text-info hover:underline" onClick={onReset}>查看全部笔记</button>
        </div>
      ) : (
        <div className="divide-y divide-line">
          {items.map((item) => {
            const active = item.id === selectedId
            const meta = KNOWLEDGE_SOURCE_META[item.source]
            const learned = item.status === 'mastered'
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(item.id)}
                className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                  active ? 'bg-brand-soft' : 'hover:bg-surface-soft'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-label font-semibold ${
                        active
                          ? 'bg-white/60 text-brand'
                          : meta.className
                      }`}
                    >
                      {meta.label}
                    </span>
                    {drafts.includes(item.id) && <span className="text-meta text-warning">编辑中</span>}
                    {learned && (
                      <span className="inline-flex items-center gap-0.5 text-label font-semibold text-success">
                        <Check size={10} />已学会
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-label font-medium text-text-primary">
                    {item.title}
                  </p>
                </div>
                <span className="flex-none text-label text-text-tertiary">
                  {formatUpdatedAt(item.updatedAt)}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function formatUpdatedAt(timestamp: number): string {
  const date = new Date(timestamp)
  const diff = Date.now() - timestamp
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}
