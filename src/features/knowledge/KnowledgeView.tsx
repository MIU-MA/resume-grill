'use client'

import { useMemo, useState } from 'react'
import { useSessionState } from '@/hooks/use-session-state'
import { Check, CircleHelp, Lightbulb, Plus } from 'lucide-react'
import type { ResumeAnalysis, ResumeClaim } from '@/domain/resume-schema'
import { useUndoQueue } from '@/hooks/use-undo-queue'
import { UndoNotice } from '@/components/ui/UndoNotice'
import { Button } from '@/components/ui/Button'
import type { KnowledgeItem, KnowledgeItemInput, KnowledgeItemPatch } from '@/domain/knowledge'

import {
  KNOWLEDGE_SOURCE_FILTERS,
  KNOWLEDGE_STATUS_FILTERS,
  type KnowledgeSort,
  type KnowledgeSourceFilter,
  type KnowledgeStatusFilter,
} from '@/features/knowledge/knowledge-meta'
import { KnowledgeDetail } from '@/features/knowledge/KnowledgeDetail'
import { KnowledgeToolbar } from '@/features/knowledge/KnowledgeToolbar'
import { KnowledgeList } from '@/features/knowledge/KnowledgeList'
import { KnowledgeEditor } from '@/features/knowledge/KnowledgeEditor'
import { KnowledgeStudy } from './KnowledgeStudy'
import { ExternalInterviewReview } from '@/features/interview/ExternalInterviewReview'

type Draft = { id: string; title: string; note: string }
const NEW_NOTE = 'new'
const isString = (value: unknown): value is string => typeof value === 'string'
const isDraftList = (value: unknown): value is Draft[] => Array.isArray(value) &&
  value.every(item => isString(item?.id) && isString(item.title) && isString(item.note))

type KnowledgeViewProps = {
  analysis?: ResumeAnalysis
  knowledgeItems: KnowledgeItem[]
  onToggle: (id: string) => void
  onDelete: (id: string) => void
  onRestore: (item: KnowledgeItem) => void
  onUpdate: (id: string, patch: KnowledgeItemPatch) => void
  onAdd: (input: KnowledgeItemInput) => void
  onRetest: (claim: ResumeClaim) => void
}

export function KnowledgeView({
  analysis,
  knowledgeItems,
  onToggle,
  onDelete,
  onRestore,
  onUpdate,
  onAdd,
  onRetest,
}: KnowledgeViewProps) {
  const [statusFilter, setStatusFilter] = useSessionState<KnowledgeStatusFilter>('notes-status', 'open',
    (v): v is KnowledgeStatusFilter => KNOWLEDGE_STATUS_FILTERS.some(filter => filter.value === v))
  const [sourceFilter, setSourceFilter] = useSessionState<KnowledgeSourceFilter>('notes-source', 'all',
    (v): v is KnowledgeSourceFilter => KNOWLEDGE_SOURCE_FILTERS.some(filter => filter.value === v))
  const [sortBy, setSortBy] = useSessionState<KnowledgeSort>('notes-sort', 'updated',
    (v): v is KnowledgeSort => v === 'updated' || v === 'claim')
  const [query, setQuery] = useSessionState('notes-query', '', isString)
  const [selectedId, setSelectedId] = useSessionState('notes-selected', '', isString)
  const [drafts, setDrafts] = useSessionState<Draft[]>('notes-drafts', [], isDraftList)
  const [task, setTask] = useState<'notes' | 'study' | 'review'>('notes')
  const undo = useUndoQueue(6000)

  const openCount = knowledgeItems.filter((i) => i.status === 'open').length
  const masteredCount = knowledgeItems.length - openCount

  const claimIndexById = useMemo(() => {
    const map = new Map<string, number>()
    analysis?.claims.forEach((c, i) => map.set(c.id, i))
    return map
  }, [analysis?.claims])

  const visible = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    const filtered = knowledgeItems.filter(
      (item) =>
        (statusFilter === 'all' || item.status === statusFilter) &&
        (sourceFilter === 'all' || item.source === sourceFilter) &&
        terms.every(term => [item.title, item.note, item.detail, item.question, item.claimTitle]
          .some(field => field?.toLowerCase().includes(term))),
    )
    return filtered.slice().sort((a, b) => {
      if (sortBy === 'claim') {
        const ai = a.claimId ? (claimIndexById.get(a.claimId) ?? Infinity) : Infinity
        const bi = b.claimId ? (claimIndexById.get(b.claimId) ?? Infinity) : Infinity
        return ai - bi || b.updatedAt - a.updatedAt
      }
      return b.updatedAt - a.updatedAt
    })
  }, [knowledgeItems, statusFilter, sourceFilter, sortBy, claimIndexById, query])

  const selected = visible.find(item => item.id === selectedId) ?? visible[0]
  const newDraft = drafts.find(draft => draft.id === NEW_NOTE)
  const adding = selectedId === NEW_NOTE && !!newDraft
  const edit = drafts.find(draft => draft.id === selected?.id)
  const saveDraft = (id: string, value: { title: string; note: string }) =>
    setDrafts(current => [...current.filter(draft => draft.id !== id), { ...value, id }])
  const discardDraft = (id: string) => setDrafts(current => current.filter(draft => draft.id !== id))
  const resetFilters = () => {
    setQuery('')
    setSourceFilter('all')
    setStatusFilter('all')
  }
  const submitAdd = () => {
    if (!newDraft?.title.trim()) return
    onAdd({ title: newDraft.title.trim(), note: newDraft.note })
    discardDraft(NEW_NOTE)
    setSelectedId('')
    setQuery('')
    setSourceFilter('all')
    setSortBy('updated')
    if (statusFilter === 'mastered') setStatusFilter('open')
  }

  const submitEdit = () => {
    if (!edit?.title.trim()) return
    onUpdate(edit.id, { title: edit.title.trim(), note: edit.note })
    discardDraft(edit.id)
  }

  const handleDelete = (item: KnowledgeItem) => {
    onDelete(item.id)
    setSelectedId('')
    undo.add(`已删除「${item.title}」`, () => { onRestore(item); setSelectedId(item.id) })
  }

  return (
    <div className="study-content space-y-3 pb-6">
      <nav className="flex gap-4 border-b border-line bg-white px-5 py-3" aria-label="待复习任务">{([['notes', '复习笔记'], ['study', '闪卡与突击'], ['review', '真实面试复盘']] as const).map(([key, label]) => <button key={key} aria-current={task === key ? 'page' : undefined} onClick={() => setTask(key)}>{label}</button>)}</nav>
      {task === 'study' && <KnowledgeStudy items={knowledgeItems} onUpdate={onUpdate} />}
      {task === 'review' && <ExternalInterviewReview onAdd={onAdd} />}
      {task === 'notes' && <>
      {/* 顶部概览 */}
      <div className="flex items-start justify-between gap-5 rounded-lg bg-white p-5 shadow-card max-[620px]:flex-col max-[620px]:p-4">
        <div>
          <h2 className="m-0 text-title font-bold tracking-normal">复习笔记</h2>
          <p className="mt-1.5 text-body text-text-tertiary leading-relaxed">
            把上次没答好的问题记下来，写一版更清楚的回答。
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-body">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 font-semibold text-warning">
              <CircleHelp size={12} />待复习 {openCount}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-1 font-semibold text-success">
              <Check size={12} />已学会 {masteredCount}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-hover px-2.5 py-1 font-semibold text-text-tertiary">
              <Lightbulb size={12} />共 {knowledgeItems.length}
            </span>
          </div>
        </div>
        <Button variant="primary" disabled={adding} onClick={() => {
          if (!newDraft) saveDraft(NEW_NOTE, { title: '', note: '' })
          setSelectedId(NEW_NOTE)
        }} className="max-[620px]:w-full">
          <Plus size={15} />{newDraft && !adding ? '继续新增笔记' : '添加笔记'}
        </Button>
      </div>

      {knowledgeItems.length > 0 && <KnowledgeToolbar
        query={query}
        onQueryChange={setQuery}
        status={statusFilter}
        source={sourceFilter}
        sort={sortBy}
        onStatusChange={setStatusFilter}
        onSourceChange={setSourceFilter}
        onSortChange={setSortBy}
      />}

      {/* 添加表单 */}
      {adding && (
        <KnowledgeEditor
          title={newDraft.title}
          note={newDraft.note}
          onChange={value => saveDraft(NEW_NOTE, value)}
          onSubmit={submitAdd}
          onCancel={() => { discardDraft(NEW_NOTE); setSelectedId('') }}
        />
      )}

      {/* 主从布局：左侧列表 + 右侧详情 */}
      {!knowledgeItems.length ? !adding && <div className="workspace-start py-12 text-center"><Lightbulb aria-hidden="true" /><h3>试着记下第一个问题</h3><p>比如“项目里最难的决定是什么？”先写下当时的选择，再补充原因和结果。</p></div> : <div className={selected && !adding ? 'grid grid-cols-[minmax(0,1fr)_minmax(340px,400px)] items-start gap-3 max-[940px]:grid-cols-1' : ''}>
        <KnowledgeList
          items={visible}
          selectedId={adding ? null : selected?.id ?? null}
          drafts={drafts.map(draft => draft.id)}
          onReset={resetFilters}
          onSelect={setSelectedId}
        />
        {selected && !adding && <div className="overflow-hidden rounded-lg bg-white shadow-card ring-1 ring-black/[0.03] min-[941px]:sticky min-[941px]:top-0 min-[941px]:max-h-[calc(100dvh-120px)] min-[941px]:overflow-y-auto">
          <KnowledgeDetail
            key={selected.id}
            item={selected}
            claim={selected.claimId ? analysis?.claims.find((c) => c.id === selected.claimId) ?? null : null}
            editing={!!edit}
            draft={edit ?? selected}
            onDraftChange={value => saveDraft(selected.id, value)}
            onStartEdit={() => {
              setSelectedId(selected.id)
              saveDraft(selected.id, { title: selected.title, note: selected.note })
            }}
            onSubmitEdit={submitEdit}
            onCancelEdit={() => discardDraft(selected.id)}
            onToggle={() => onToggle(selected.id)}
            onDelete={() => handleDelete(selected)}
            onRetest={(claim) => onRetest(claim)}
          />
        </div>}
      </div>}

      </>}
      <UndoNotice queue={undo} />
    </div>
  )
}
