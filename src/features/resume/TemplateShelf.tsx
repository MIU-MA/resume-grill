'use client'

import { useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { RESUME_TEMPLATES, templateLabel, type ResumeTemplateId } from '@/domain/resume-template'

import { useSessionState } from '@/hooks/use-session-state'
import { ResumeTemplatePicker } from './ResumeTemplatePicker'
import { TemplateCategories } from './TemplateCategories'
import { templatesFor, validCategory, type TemplateCategory } from './lib/template-categories'

const templates = ['classic', 'brilliant', 'meowth', 'sidebar', 'typst', 'persian', 'modern', 'compact']
  .map(id => RESUME_TEMPLATES.find(template => template.id === id)!)

export function TemplateShelf({ onChoose, disabled }: { onChoose: (id: ResumeTemplateId) => void; disabled: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const [category, setCategory] = useSessionState<TemplateCategory>('shelf-category', '全部', validCategory)
  const shown = category === '全部' ? templates.slice(0, expanded ? templates.length : 4) : templatesFor(category)
  return <section className="library-templates" aria-label="从模板新建">
    <div className="library-heading">
      <h2>模板中心 <span>选一款开始填写</span></h2>
      <ResumeTemplatePicker gallery composing disabled={disabled} value={shown[0].id} initialCategory={category} onChange={onChoose} />
    </div>
    <div className="library-heading library-shelf-tools">
      <TemplateCategories value={category} onSelect={next => { setCategory(next); setExpanded(next === '全部') }} />
      <button type="button" aria-expanded={category === '全部' && expanded} onClick={() => { setExpanded(category !== '全部' || !expanded); setCategory('全部') }}>
        {category === '全部' && expanded ? '收起' : `查看全部 ${templates.length} 款`}<ChevronDown size={15} className={category === '全部' && expanded ? 'rotate-180' : ''} />
      </button>
    </div>
    <div className="library-shelf">
      {shown.map(template => <button type="button" key={template.id}
        disabled={disabled} onClick={() => onChoose(template.id)} aria-label={`用${templateLabel(template)}模板新建简历`}>
        <span><img src={`/resume-templates/${template.id}.webp`} width={180} height={255} alt="" loading="lazy" /></span>
        <strong>{templateLabel(template)}<ArrowUpRight size={15} /></strong>
        <small>{template.description}</small>
      </button>)}
    </div>
  </section>
}
