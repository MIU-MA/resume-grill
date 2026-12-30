'use client'

import { Check, Minimize2, RotateCcw } from 'lucide-react'
import { DEFAULT_RESUME_STYLE, normalizeResumeStyle, sameResumeStyle, type ResumeStyle } from '@/domain/resume-style'
import type { ResumePdfArtifact } from './lib/resume-pdf'

const accents = [['模板原色',''], ['墨蓝','#234873'], ['橄榄绿','#4b5e2f'], ['砖红','#963f32'], ['琥珀棕','#865720'], ['深灰','#30383f']]
const controls = [
  ['fontSize', '正文字号', 9, 13, 0.5, ' pt'],
  ['lineHeight', '行距', 1.2, 2, 0.05, ' 倍'],
  ['margin', '页边距', 24, 66, 1, ' pt'],
] as const

type Props = {
  style?: ResumeStyle
  disabled: boolean
  artifact: ResumePdfArtifact | null
  onChange: (style: ResumeStyle) => void
  onReflow?: () => void
}

export function ResumeStylePanel({ style, disabled, artifact, onChange, onReflow }: Props) {
  const value = normalizeResumeStyle(style)
  const applied = artifact?.appliedStyle
  const change = (patch: Partial<ResumeStyle>) => onChange({ ...value, ...patch })
  if (onReflow) return <div className="typeset-controls">
    <strong>正在使用原 PDF 排版</strong>
    <p>原文件的文字位置固定。切换到自动排版后，可以调整字体、颜色和间距，原 PDF 会保留在简历库。</p>
    <button type="button" className="typeset-fit" disabled={disabled} onClick={onReflow}>切换到自动排版</button>
  </div>
  return <div className="typeset-controls">
    <button type="button" disabled={disabled} aria-pressed={value.fitOnePage} className="typeset-fit" onClick={() => change({ fitOnePage: !value.fitOnePage })}>
      {value.fitOnePage ? <Check size={16} /> : <Minimize2 size={16} />}一键适配一页
    </button>
    <p role="status" className={value.fitOnePage && artifact && artifact.pageCount > 1 ? 'text-warning' : ''}>
      {!value.fitOnePage ? '优先收紧页边距和行距，必要时再缩小字号。' :
        !artifact ? '已开启，生成预览时自动适配。' : artifact.pageCount > 1 ? '一页放不下，已保留原字号和全部内容，分为 ' + artifact.pageCount + ' 页。' :
        applied ? '已适配 1 页 · ' + applied.fontSize + ' pt · ' + applied.lineHeight + ' 倍行距 · 页边距 ' + applied.margin + ' pt' : '已适配 1 页'}
    </p>
    <div className="typeset-heading"><strong>文字与间距</strong>
      <button type="button" disabled={disabled || sameResumeStyle(value, DEFAULT_RESUME_STYLE)} onClick={() => onChange(DEFAULT_RESUME_STYLE)}><RotateCcw size={13}/>恢复默认</button>
    </div>
    <div className="font-options" role="group" aria-label="正文字体">
      {(['sans', 'serif'] as const).map(fontFamily => <button type="button" disabled={disabled} key={fontFamily} aria-pressed={value.fontFamily === fontFamily} onClick={() => change({ fontFamily })}>
        <span style={{ fontFamily: fontFamily === 'serif' ? 'SimSun,serif' : 'sans-serif' }}>Aa</span>{fontFamily === 'serif' ? '宋体' : '黑体'}
      </button>)}
    </div>
    {controls.map(([key, label, min, max, step, unit]) => <label key={key}>
      <span>{label}<output>{value[key]}{unit}</output></span>
      <input type="range" disabled={disabled} aria-label={label} aria-valuetext={value[key]+unit} value={value[key]} min={min} max={max} step={step} onChange={e => change({ [key]: Number(e.target.value) })}/>
    </label>)}
    <strong>主题色</strong>
    <div className="accent-options" role="group" aria-label="主题色">
      {accents.map(([label, accent]) => <button type="button" key={label} disabled={disabled} title={label} aria-label={label} aria-pressed={accent === value.accent} style={{ backgroundColor: accent || undefined }} onClick={() => change({ accent })}>
        {accent === value.accent && <Check size={14} />}
      </button>)}
    </div>
  </div>
}
