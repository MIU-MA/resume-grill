'use client'

import { useSettingsDialog } from '@/features/settings/hooks/use-settings-dialog'

import { readCompositionDraft } from './lib/composition-draft'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { DEFAULT_RESUME_TEMPLATE, type ResumeTemplateId } from '@/domain/resume-template'
import { TemplateShelf } from './TemplateShelf'
import { ArrowUpRight, ClipboardPaste, FileUp, FileText, Laptop, Loader2, PenLine, Plus, X } from 'lucide-react'
import { extractTextFromFile, type ExtractedText } from '@/features/resume/lib/pdf'
import { Button } from '@/components/ui/Button'
import type { SavedRecord } from '@/lib/storage'
import type { ResumeDocument } from '@/features/resume/lib/resume-library'
import { ResumeLibraryList } from './ResumeLibraryList'
import { resumeLibraryEntries } from './lib/resume-library-entries'
import type { SidebarBadges } from '@/features/workspace/WorkspaceSidebar'
import { AppShell } from '@/features/workspace/AppShell'
import type { Mode } from '@/application/types'
import { ResumePasteInput } from './ResumePasteInput'

const SAMPLE_RESUME = `酒寄彩叶
全栈工程师 | 4 年 Web 开发经验

项目经历：

AI 网页生成平台 2023.06 - 2024.03
- 负责核心编辑器前端架构，基于 React 18 + Zustand 重构状态管理，首屏渲染从 2.1s 降至 0.8s
- 实现 SSE 流式输出方案，支持长文本逐字渲染与中断重连，用户等待时长缩短 60%
- 设计插件化组件注册表，30+ 可拖拽组件按需加载，构建产物体积减少 42%
- 搭建 Node.js 中间层 BFF，聚合 3 个后端服务，接口响应从 800ms 降至 120ms

电商后台管理系统 2022.01 - 2023.05
- 从零搭建 Vue 3 + TypeScript 订单管理模块，覆盖 SKU、库存、物流追踪 6 个功能域
- 引入虚拟滚动方案处理 10 万+订单列表，滚动帧率从 18fps 提升到 55fps
- 设计 RBAC 权限模型，6 种角色细粒度控制到按钮级别，通过安全审计
- 写单元测试 200+，行覆盖率从 38% 提升到 82%

内部 DevOps 平台 2021.04 - 2021.12
- 开发 CI/CD 流水线可视化面板，集成 Jenkins API，部署状态实时推送
- 优化 Docker 镜像分层策略，镜像体积缩减 55%，构建时间从 4 分钟降到 1.5 分钟

技能：
- 前端：TypeScript、React、Vue 3、Next.js、Tailwind
- 后端：Node.js、Go、PostgreSQL、Redis
- 工程化：Docker、Jenkins、GitHub Actions、Monorepo`

const CreateResumeDialog = dynamic(() => import('./CreateResumeDialog').then(module => module.CreateResumeDialog),
  { loading: () => <p role="status" className="p-4">正在打开简历编辑器…</p> })

type ResumeImportViewProps = {
  onNavigate?: (mode: Mode) => void
  badges?: SidebarBadges
  analyzing: boolean
  error: string | null
  onExtracted: (extracted: ExtractedText, sourceFile: string, demo?: boolean, originalFile?: File) => Promise<void>
  envConfigured: boolean
  clientConfigured: boolean
  onClientChanged: () => void
  savedDocuments: ResumeDocument[]
  onOpenDocument: (document: ResumeDocument) => void | Promise<void>
  onCreated: (document: ResumeDocument, warning?: string) => Promise<void>
  onDocumentChanged: (document: ResumeDocument) => void
  onDeleteDocument: (id: string) => Promise<void>
  savedRecords: SavedRecord[]
  loadingRecords: boolean
  onOpenSaved: (record: SavedRecord) => void
  onDeleteSaved: (id: string) => Promise<void>
}

export function ResumeImportView({ onNavigate, badges, analyzing, error, onExtracted, envConfigured, clientConfigured, onClientChanged, savedRecords, savedDocuments, onOpenDocument, onCreated, onDocumentChanged, onDeleteDocument, loadingRecords, onOpenSaved, onDeleteSaved }: ResumeImportViewProps) {
  const [template, setTemplate] = useState<ResumeTemplateId | null>(null)
  const [unfinished, setUnfinished] = useState<ResumeTemplateId | null>(null)
  useEffect(() => {
    if (!template) setUnfinished(readCompositionDraft()?.template ?? null)
  }, [template])
  const [pasting, setPasting] = useState(false)
  const paste = useRef('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [parsing, setParsing] = useState(false)
  const settingsDialog = useSettingsDialog()
  const [parseError, setParseError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const handleFile = async (file?: File) => {
    if (!file || parsing || analyzing) return
    setFileName(file.name)
    setParsing(true)
    setParseError(null)
    try {
      const extracted = await extractTextFromFile(file)
      setFileName(null)
      await onExtracted(extracted, file.name, false, file)
    } catch (e) {
      setParseError(e instanceof Error ? e.message : '未知错误')
    } finally {
      setParsing(false)
    }
  }

  const handlePaste = async (value: string) => {
    const text = value.trim()
    if (!text || parsing || analyzing) return
    if (text.length > 20000) { setParseError('简历正文超过 20000 字，请精简后再导入。'); return }
    setParsing(true)
    setParseError(null)
    try { await onExtracted({ text, pageCount: 1, charCount: text.length }, '粘贴文本') }
    catch (cause) { setParseError(cause instanceof Error ? cause.message : '文本导入失败，请重试。') }
    finally { setParsing(false) }
  }

  const entryCount = resumeLibraryEntries(savedRecords, savedDocuments).length

  const busy = parsing || analyzing || template !== null
  const hasFiles = entryCount > 0
  const showSample = async () => {
    setParsing(true)
    setParseError(null)
    setFileName(null)
    try { await onExtracted({ text: SAMPLE_RESUME, pageCount: 1, charCount: SAMPLE_RESUME.length }, '示例简历.txt', true) }
    catch { setParseError('示例打开失败，请重试。') }
    finally { setParsing(false) }
  }
  const start = <Button size="large" disabled={busy} onClick={() => setTemplate(unfinished ?? DEFAULT_RESUME_TEMPLATE)}>
    {hasFiles ? <Plus size={16} /> : <PenLine size={16} />}{unfinished ? '继续填写' : '新建简历'}
  </Button>
  const demo = <button type="button" className="library-demo" onClick={showSample} disabled={busy}>
    <FileText size={16} />试用示例简历
  </button>
  const configured = clientConfigured || envConfigured

  return (
    <AppShell
      mode="library"
      badges={badges ?? { claimTotal: 0, highUntested: 0, testingActive: 0, testedDone: 0, knowledgeOpen: 0 }}
      onNavigate={onNavigate ?? (() => undefined)}
      onOpenHistory={() => undefined}
      {...settingsDialog}
      settings={{ envConfigured, clientConfigured, onClientChanged }}
      contentClassName="min-h-0 flex-1 overflow-y-auto"
      header={<div className="flex min-w-0 flex-1 items-center gap-3">
        <img src="/favicon.svg" alt="" className="size-6 md:hidden" />
        <h1 className="text-section font-semibold">简历库</h1>
        <span className="ml-auto flex items-center gap-2 text-label text-text-tertiary max-sm:hidden"><Laptop size={15} />简历保存在当前浏览器</span>
        <a className="library-agent ml-auto sm:ml-2" href="https://resume.miuma.top/" target="_blank" rel="noopener noreferrer">Agent 插件<ArrowUpRight size={14}/></a>
      </div>}
    >
      <div className="library-home">
        {loadingRecords && !hasFiles ? <p className="py-10 text-body text-text-secondary" role="status">正在打开简历库…</p>
          : hasFiles ? <section aria-label="我的简历">
              <div className="library-heading">
                <h2>我的简历 <span>{entryCount} 份</span></h2>
                {start}
              </div>
              <ResumeLibraryList onDocumentChanged={onDocumentChanged} records={savedRecords} documents={savedDocuments} onOpenRecord={onOpenSaved} onOpenDocument={onOpenDocument} onDeleteRecord={onDeleteSaved} onDeleteDocument={onDeleteDocument} />
            </section>
          : <section className="library-start">
              <div>
                <h2>{unfinished ? '你的简历还没写完' : '写下你的第一份简历'}</h2>
                <p>{unfinished ? '草稿暂存在当前标签页。继续填写并生成简历后，就能下载 PDF。' : '没有实习经历？从一门课、一个项目或一次社团活动写起，选好模板就能导出 PDF。'}</p>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">{start}{demo}</div>
              </div>
              <img src="/resume-desk.svg" alt="" width={408} height={240} />
            </section>}

        <section aria-label="导入简历" className="library-import">
          <div className="library-dropzone" data-drag={dragOver}
            onDragOver={event => { event.preventDefault(); setDragOver(true) }}
            onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false) }}
            onDrop={event => { event.preventDefault(); setDragOver(false); if (!busy) void handleFile(event.dataTransfer.files?.[0]) }}>
            <input ref={fileInput} aria-label="选择简历文件" type="file" accept=".pdf,.txt,.md,.docx" hidden disabled={busy} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void handleFile(file) }} />
            <span className="library-upload-icon">{parsing ? <Loader2 size={21} className="animate-spin" /> : <FileUp size={22} />}</span>
            <div className="min-w-0 flex-1">
              <h2>{parsing ? '正在读取简历…' : dragOver ? '松开即可导入' : '导入已有简历'}</h2>
              <p className="truncate">{fileName || <><span className="max-sm:hidden">拖放文件到这里，支持 </span>PDF、DOCX、TXT、Markdown · 最大 10 MB</>}</p>
            </div>
            <div className="library-import-actions">
              <Button variant="secondary" disabled={busy} onClick={() => fileInput.current?.click()}>选择文件</Button>
              <Button variant="ghost" disabled={busy} aria-expanded={pasting} onClick={() => { setPasting(!pasting); setParseError(null); setFileName(null) }}>
                {pasting ? <X size={15}/> : <ClipboardPaste size={15}/>}{pasting ? '收起文本' : '粘贴文本'}
              </Button>
            </div>
          </div>
          {pasting && <div className="mt-3"><ResumePasteInput draft={paste} disabled={busy} onImport={text => void handlePaste(text)} /></div>}
          {parseError && <p role="alert" className="mt-3 text-body text-danger">{parseError}<button type="button" className="ml-2 underline" onClick={() => setParseError(null)}>关闭</button></p>}
          {error && <p role="alert" className="mt-3 text-body text-danger">{error}</p>}
          <div className="library-note">
            <p>{configured ? '导入时会把简历正文发给已配置的模型检查，可能产生费用。' : '新建简历、导出 PDF 和 Word 无需配置模型。'}
              <button type="button" onClick={() => settingsDialog.onOpenSettings('model')}>{configured ? '模型设置' : '配置 AI 检查'}</button>
            </p>
            {hasFiles && demo}
          </div>
        </section>
        <TemplateShelf onChoose={setTemplate} disabled={busy} />
        <p className="mt-6 text-label text-text-tertiary sm:hidden">简历保存在当前浏览器，换设备前请下载备份。</p>
      </div>
      {template && <CreateResumeDialog initialTemplate={template} onClose={() => setTemplate(null)}
        onCreated={async (document, warning) => { await onCreated(document, warning); setUnfinished(null); setTemplate(null) }} />}
    </AppShell>
  )
}
