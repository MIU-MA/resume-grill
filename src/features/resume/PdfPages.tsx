'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Hand, Maximize2, Minus, Plus, X } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useSessionState } from '@/hooks/use-session-state'
import { getPdfJs } from './lib/pdfjs'
import { RESUME_PAGE, type ResumePdfArtifact, type PdfTextBlock } from './lib/resume-pdf'

import { MIN_PDF_ZOOM as MIN_ZOOM, MAX_PDF_ZOOM as MAX_ZOOM, usePdfNavigation } from './hooks/use-pdf-navigation'

type Props = { expanded?: boolean; file: File; artifact?: ResumePdfArtifact; disabled?: boolean; selectedStart?: number; changedRanges?: Array<{ start: number; end: number }>; onSelect?: (block: PdfTextBlock) => void }

export function PdfPages({ expanded, file, artifact, disabled, selectedStart, changedRanges, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const scrolled = useRef<number | undefined>(undefined)
  const [focus, setFocus] = useState(false)
  const position = useRef({ left: 0, top: 0 })
  const [manualZoom, setManualZoom] = useSessionState(expanded ? 'resume-pdf-focus-zoom' : 'resume-pdf-zoom', 100, (value): value is number => typeof value === 'number' && value >= MIN_ZOOM && value <= MAX_ZOOM)
  // Fit depends on this pane's dimensions. Keep it out of other previews.
  const [pageZoom, setPageZoom] = useState<number | null>(null)
  const zoom = pageZoom ?? manualZoom
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState('')
  const navigation = usePdfNavigation(container, !!document && !error, zoom, value => { setPageZoom(null); setManualZoom(value) })
  useEffect(() => {
    let active = true
    let task: ReturnType<Awaited<ReturnType<typeof getPdfJs>>['getDocument']> | undefined
    setError('')
    setDocument(null)
    void Promise.all([getPdfJs(), file.arrayBuffer()]).then(([pdfjs, bytes]) => {
      if (!active) return
      task = pdfjs.getDocument({ data: bytes, cMapUrl: '/generated/cmaps/', cMapPacked: true, standardFontDataUrl: '/generated/standard_fonts/', wasmUrl: '/generated/wasm/' })
      return task.promise
    }).then(value => { if (active && value) setDocument(value) }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'PDF 无法显示。')
    })
    return () => { active = false; if (task) void task.destroy().catch(() => {}) }
  }, [file])
  useLayoutEffect(() => {
    const root = container.current
    if (!root || !document) return
    root.scrollTop = position.current.top
    root.scrollLeft = position.current.left
  }, [document])
  useEffect(() => {
    if (selectedStart === undefined) { scrolled.current = undefined; return }
    if (!document || scrolled.current === selectedStart) return
    const target = container.current?.querySelector(`[data-resume-start="${selectedStart}"]`)
    if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); scrolled.current = selectedStart }
  }, [selectedStart, document])
  if (error) return <p role="alert" className="p-4 text-body text-danger">{error}</p>
  if (!document) return <p role="status" className="p-4 text-meta text-text-tertiary">正在显示 PDF…</p>
  const changeZoom = navigation.changeZoom
  function fitPage() {
    const root = container.current
    if (!root) return
    const top = root.getBoundingClientRect().top
    const pages = Array.from(root.querySelectorAll<HTMLElement>('[data-pdf-page]'))
    const page = pages.find(element => element.getBoundingClientRect().bottom > top + root.clientHeight / 2) ?? pages.at(-1)
    const height = page?.getBoundingClientRect().height
    if (!height) return
    setPageZoom(Math.max(MIN_ZOOM, Math.min(100, Math.floor(zoom * (root.clientHeight - 58) / height))))
    requestAnimationFrame(() => {
      if (page?.isConnected) root.scrollTop += page.getBoundingClientRect().top - root.getBoundingClientRect().top - 14
    })
  }
  return <div className="pdf-preview">
    <div className="z-10 flex flex-none flex-wrap items-center gap-1 border-b border-line bg-surface-soft/95 px-1 py-1.5 backdrop-blur" role="toolbar" aria-label="简历预览缩放">
      <button type="button" className="grid size-7 place-items-center text-text-secondary hover:bg-surface-hover disabled:opacity-40" aria-label="缩小简历预览" disabled={zoom <= MIN_ZOOM} onClick={() => changeZoom(zoom - 10)}><Minus size={14} /></button>
      <span className="w-12 text-center text-meta tabular-nums text-text-secondary" aria-live="polite">{zoom}%</span>
      <button type="button" className="grid size-7 place-items-center text-text-secondary hover:bg-surface-hover disabled:opacity-40" aria-label="放大简历预览" disabled={zoom >= MAX_ZOOM} onClick={() => changeZoom(zoom + 10)}><Plus size={14} /></button>
      <button type="button" className="ml-1 h-7 px-2 text-label text-text-secondary hover:bg-surface-hover disabled:opacity-40" disabled={zoom === 100 && pageZoom === null} onClick={() => { if (zoom === 100) { setManualZoom(100); setPageZoom(null) } else changeZoom(100) }}>适应宽度</button>
      <button type="button" aria-pressed={pageZoom !== null} onClick={fitPage}>整页</button>
      <button type="button" title="拖动查看 · Ctrl / ⌘ + 滚轮缩放" aria-label="拖动查看" aria-pressed={navigation.hand} onClick={() => navigation.setHand(!navigation.hand)}><Hand size={15} /></button>
      {!expanded && <button type="button" className="ml-auto" aria-label="全屏预览" title="全屏预览" onClick={() => setFocus(true)}><Maximize2 size={15} /></button>}
    </div>
    {!expanded && focus && <Dialog open onClose={() => setFocus(false)} label="全屏预览" panelClassName="flex h-dvh w-screen min-w-0 flex-col bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2 text-body">
        <strong className="truncate">{file.name}</strong>
        <button type="button" className="flex shrink-0 items-center gap-2 p-2" onClick={() => setFocus(false)}><X size={16} />退出全屏</button>
      </header>
      <PdfPages expanded file={file} />
    </Dialog>}
    <div ref={container} onScroll={({ currentTarget }) => { position.current = { top: currentTarget.scrollTop, left: currentTarget.scrollLeft } }} tabIndex={0} aria-label="简历预览画布" className={`min-h-0 min-w-0 flex-1 space-y-4 overflow-auto overscroll-contain p-1 focus-visible:outline-brand ${navigation.cursor ? '[&_button]:cursor-inherit' : ''}`} style={{ cursor: navigation.cursor, userSelect: navigation.dragging ? 'none' : undefined }}>
      {Array.from({ length: document.numPages }, (_, index) => <PdfPage key={index} scrollRoot={container} document={document} pageNumber={index + 1} layout={artifact?.pages[index]} disabled={disabled} selectedStart={selectedStart} changedRanges={changedRanges} onSelect={onSelect} zoom={zoom} />)}
    </div>
  </div>
}

function PdfPage({ document, pageNumber, layout, disabled, selectedStart, changedRanges, onSelect, zoom, scrollRoot }: {
  scrollRoot: React.RefObject<HTMLDivElement | null>
  document: PDFDocumentProxy; pageNumber: number; layout?: ResumePdfArtifact['pages'][number]; disabled?: boolean; selectedStart?: number; changedRanges?: Props['changedRanges']; onSelect?: Props['onSelect']; zoom: number
}) {
  const pageWidth = layout?.width ?? RESUME_PAGE.width, pageHeight = layout?.height ?? RESUME_PAGE.height
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(pageNumber === 1)
  useEffect(() => {
    if (!frame.current || typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const observer = new IntersectionObserver(entries => setVisible(entries.some(entry => entry.isIntersecting)), { root: scrollRoot.current, rootMargin: '800px 0px' })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [scrollRoot])
  const scale = zoom > 165 ? 3 : zoom > 100 ? 2.25 : 1.75
  const [ratio, setRatio] = useState(RESUME_PAGE.width / RESUME_PAGE.height)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!visible) return
    let active = true
    const element = canvas.current
    setError('')
    let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined
    void document.getPage(pageNumber).then(page => {
      if (!active || !canvas.current) return
      const viewport = page.getViewport({ scale })
      setRatio(viewport.width / viewport.height)
      canvas.current.width = Math.ceil(viewport.width)
      canvas.current.height = Math.ceil(viewport.height)
      task = page.render({ canvas: canvas.current, viewport })
      return task.promise
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : '页面显示失败。')
    })
    return () => { active = false; task?.cancel(); if (element) { element.width = 0; element.height = 0 } }
  }, [document, pageNumber, visible, scale])
  return <div>
    <div ref={frame} data-pdf-page={pageNumber} className="relative mx-auto border border-line-strong bg-white" style={{ aspectRatio: ratio, width: `calc(min(100%, 794px) * ${zoom / 100})` }}>
      {visible && <canvas ref={canvas} className="block h-full w-full" aria-label={`简历 PDF 第 ${pageNumber} 页`} />}
      {layout?.blocks.filter(block => block.kind !== 'blank').map((block, index) => <button key={`${block.start}-${block.top}`} type="button" aria-label={`修改第 ${pageNumber} 页第 ${index + 1} 段`} title="点击修改这段" disabled={disabled} data-resume-start={block.start} onClick={() => onSelect?.(block)} className={`absolute border text-left hover:border-brand hover:bg-brand/10 focus:border-brand focus:outline-brand ${selectedStart === block.start ? 'border-brand bg-brand/10' : changedRanges?.some(range => range.start < block.end && range.end > block.start) ? 'border-brand/30 bg-brand/5' : 'border-transparent'}`} style={{ left: `${(block.left ?? RESUME_PAGE.margin) / pageWidth * 100}%`, width: `${(block.width ?? pageWidth - RESUME_PAGE.margin * 2) / pageWidth * 100}%`, top: `${block.top / pageHeight * 100}%`, height: `${block.height / pageHeight * 100}%` }} />)}
    </div>
    {error && <p role="alert" className="text-body text-danger">{error}</p>}
    <p className="mb-0 mt-2 text-center text-meta text-text-tertiary">{pageNumber} / {document.numPages}</p>
  </div>
}
