'use client'

import { useEffect, useRef, useState } from 'react'
import { Expand } from 'lucide-react'
import { getPdfJs } from './lib/pdfjs'

type CoverProps = {
  title: string
  file?: File
  text: string
  onClick: () => void
}

export function ResumeCover({ title, file, text, onClick }: CoverProps) {
  const frame = useRef<HTMLButtonElement>(null)
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    if (!file || !frame.current || !(file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) return
    let active = true
    let task: ReturnType<Awaited<ReturnType<typeof getPdfJs>>['getDocument']> | undefined
    // Decode only the visible first page. Release PDF.js even while the thumbnail stays visible.
    async function draw(input: File) {
      try {
        const [pdf, data] = await Promise.all([getPdfJs(), input.arrayBuffer()])
        if (!active) return
        task = pdf.getDocument({ data, cMapUrl: '/generated/cmaps/', cMapPacked: true, standardFontDataUrl: '/generated/standard_fonts/', wasmUrl: '/generated/wasm/' })
        const page = await (await task.promise).getPage(1)
        if (!active) return
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(150 / base.width, 213 / base.height) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await page.render({ canvas, viewport }).promise
        if (active) setImage({ file: input, url: canvas.toDataURL() })
      } catch {
        // A failed cover must not prevent editing or downloading the file.
      } finally {
        if (active) await task?.destroy().catch(() => {})
        task = undefined
      }
    }
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer?.disconnect()
        void draw(file)
      }
    }) : null
    if (observer) observer.observe(frame.current)
    else void draw(file)
    return () => { active = false; observer?.disconnect(); void task?.destroy().catch(() => {}) }
  }, [file])
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean).slice(0, 17)
  return <button type="button" className="library-cover" ref={frame} onClick={onClick} aria-label={'预览 ' + title} title="预览简历">
    {image && image.file === file ? <img src={image.url} width="60" height="85" alt="" /> :
      <svg aria-hidden="true" viewBox="0 0 180 255">
        <rect width="180" height="255" fill="#fff" />
        {lines.map((line, index) => <text key={index} x="14" y={index === 0 ? 26 : 33 + index * 12} fontSize={index === 0 ? 13 : 8} fill={index === 0 ? '#31496e' : '#485565'}>{line.slice(0, index === 0 ? 11 : 18)}</text>)}
      </svg>}
    <span><Expand size={15} /></span>
  </button>
}
