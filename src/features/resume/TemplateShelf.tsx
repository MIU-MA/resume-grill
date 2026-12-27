'use client'

import { useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { RESUME_TEMPLATES, templateLabel, type ResumeTemplateId } from '@/domain/resume-template'

const templates = ['classic', 'brilliant', 'meowth', 'sidebar', 'typst', 'persian', 'modern', 'compact']
  .map(id => RESUME_TEMPLATES.find(template => template.id === id)!)

export function TemplateShelf({ onChoose, disabled }: { onChoose: (id: ResumeTemplateId) => void; disabled: boolean }) {
  const [expanded, setExpanded] = useState(false)
  return <section className="library-templates" aria-label="从模板新建">
    <div className="library-heading">
      <h2>从模板新建</h2>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? '收起' : `查看全部 ${templates.length} 款`}<ChevronDown size={15} className={expanded ? 'rotate-180' : ''} />
      </button>
    </div>
    <div className="library-shelf">
      {templates.slice(0, expanded ? templates.length : 4).map(template => <button type="button" key={template.id}
        disabled={disabled} onClick={() => onChoose(template.id)} aria-label={`用${templateLabel(template)}模板新建简历`}>
        <span><img src={`/resume-templates/${template.id}.webp`} width={180} height={255} alt="" /></span>
        <strong>{templateLabel(template)}<ArrowUpRight size={15} /></strong>
      </button>)}
    </div>
  </section>
}
