'use client'

import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Plus, X } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { addResumeContent, moveResumeSection, resumeOutline } from './lib/editor-outline'

const choices = ['个人简介','求职意向','教育经历','实习经历','工作经历','项目经历','专业技能','获奖经历','资格证书','自我评价']

export function ResumeOutline({ text, disabled, onChange, onLocate }: {
  text: string; disabled: boolean; onChange: (text: string) => void; onLocate: (start: number) => void
}) {
  const sections = resumeOutline(text)
  const drag = useRef<number | null>(null)
  const [highlight, setHighlight] = useState(-1)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [active, setActive] = useState(-1)
  const move = (from: number, to: number) => {
    const next = moveResumeSection(text, from, to)
    if (!disabled && next !== text) { onChange(next); setActive(to) }
  }
  const close = () => setTitle('')
  const exists = sections.some(s => s.title === title)
  return <nav className="studio-outline" aria-label="简历目录">
    <h3>简历目录</h3>
    {sections.map(({ title, pinned, start }, i) => <div key={i} className="outline-item" data-over={highlight === i}
      draggable={!pinned && !disabled} onDragStart={e => { drag.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', title) }}
      onDragEnd={() => { drag.current = null; setHighlight(-1) }}
      onDragOver={e => { if (!pinned && drag.current !== null) { e.preventDefault(); setHighlight(i) } }}
      onDrop={e => { e.preventDefault(); if (drag.current !== null) move(drag.current, i); setHighlight(-1); drag.current = null }}>
      <button type="button" disabled={disabled} aria-current={active === i} title={title} onClick={() => { setActive(i); onLocate(start) }}>
        {pinned ? <span className="outline-pin" /> : <GripVertical size={14} />}<span>{title}</span>
      </button>
      {!pinned && <span>
        <button type="button" disabled={disabled || !i || sections[i - 1].pinned} title={'上移' + title} aria-label={'上移' + title} onClick={() => move(i, i-1)}><ArrowUp size={13}/></button>
        <button type="button" disabled={disabled || i === sections.length-1} title={'下移' + title} aria-label={'下移' + title} onClick={() => move(i, i+1)}><ArrowDown size={13}/></button>
      </span>}
    </div>)}
    <button className="outline-add" type="button" disabled={disabled} onClick={() => setTitle(choices.find(c => !sections.some(s => s.title === c)) ?? choices[0])}><Plus size={15}/>添加模块</button>
    {title && <Dialog open label="添加模块" panelClassName="w-[min(440px,calc(100%-24px))] max-h-[85dvh] overflow-y-auto border border-line bg-surface p-5 shadow-card" onClose={close}>
      <div className="mb-4 flex items-center justify-between"><strong>添加模块</strong><button type="button" aria-label="关闭添加模块" onClick={close}><X size={18}/></button></div>
      <label className="mail-label">模块名称<select className="mail-input" value={title} onChange={e => setTitle(e.target.value)}>{choices.map(c => <option key={c}>{c}</option>)}</select></label>
      <label className="mail-label mt-4">段落内容<textarea rows={5} className="mail-input" placeholder="每行一段，写下你做过的事和结果。" maxLength={20000} value={body} onChange={e => setBody(e.target.value)} /></label>
      <p className="mt-2 text-label text-text-secondary">{exists ? '将追加到已有的「' + title + '」末尾。' : '添加后可在目录里调整顺序。'}</p>
      <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={close}>取消</Button><Button disabled={!body.trim() || disabled} onClick={() => {
        const next = addResumeContent(text, title, body)
        onChange(next); setBody(''); close()
      }}>{exists ? '追加段落' : '确认添加'}</Button></div>
    </Dialog>}
  </nav>
}
