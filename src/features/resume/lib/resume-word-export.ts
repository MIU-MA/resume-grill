import JSZip from 'jszip'
import { normalizeResumeStyle, type ResumeStyle } from '@/domain/resume-style'
import { resumeTemplateId, DEFAULT_RESUME_TEMPLATE, type ResumeTemplateId } from '@/domain/resume-template'
import type { ResumePhoto } from '@/domain/resume-photo'
import { escapeXml, normalizeResumeDocumentText, DOCX_TYPE } from './resume-docx'
import { renderWordLayout } from './resume-word-layout'
import { wordPhoto } from './resume-word-photo'

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const drawing = 'http://schemas.openxmlformats.org/drawingml/2006/'
const relationships = (parts: string) => xml + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + parts + '</Relationships>'
const reference = (id: string, type: string, target: string) =>
  '<Relationship Id="' + id + '" Type="' + rel + '/' + type + '" Target="' + escapeXml(target) + '"' + (type === 'hyperlink' ? ' TargetMode="External"' : '') + '/>'

export type WordOptions = {
  text: string
  sourceFile: string
  template?: ResumeTemplateId
  style?: ResumeStyle
  photo?: ResumePhoto | null
  appliedStyle?: ResumeStyle
}

export function editableFileName(source: string) {
  const base = normalizeResumeDocumentText(source.split(/[\\/]/).at(-1) ?? '')
    .replace(/\.(?:pdf|docx?|txt|md)$/i, '').replace(/(?:-可编辑)+$/, '')
    .replace(/[<>:"/\\|?*\t\n]/g, '').trim().replace(/[. ]+$/, '')
  return (Array.from(base).slice(0, 90).join('') || '简历') + '-可编辑.docx'
}

export async function exportResumeWord(options: WordOptions): Promise<File> {
  const text = normalizeResumeDocumentText(options.text).trim()
  if (!text) throw new Error('请先填写简历内容。')
  if (text.length > 20000) throw new Error('简历超过 20000 字，请精简后再导出。')
  const template = resumeTemplateId(options.template === 'original' ? DEFAULT_RESUME_TEMPLATE : options.template)
  if (template === 'original') throw new Error('请选择 Word 排版模板。')
  const style = normalizeResumeStyle(options.appliedStyle ?? options.style)
  // A successful one-page fit may go below the manual 9 pt slider minimum.
  if (options.appliedStyle?.fitOnePage && options.appliedStyle.fontSize >= 8.5 && options.appliedStyle.fontSize < 9) {
    style.fontSize = options.appliedStyle.fontSize
  }
  const picture = options.photo ? await wordPhoto(options.photo) : undefined
  const links = new Map<string, string>()
  const { body, styles } = renderWordLayout(text, template, style, picture, links)
  const zip = new JSZip()
  const margin = Math.round(style.margin * 20)
  const section = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar ' +
    ['top','right','bottom','left'].map(key => 'w:' + key + '="' + margin + '"').join(' ') +
    ' w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>'
  const namespaces = 'xmlns:w="' + w + '" xmlns:r="' + rel + '" xmlns:a="' + drawing + 'main" xmlns:wp="' + drawing + 'wordprocessingDrawing" xmlns:pic="' + drawing + 'picture"'
  zip.file('word/document.xml', xml + '<w:document ' + namespaces + '><w:body>' + body + section + '</w:body></w:document>')
  zip.file('word/styles.xml', styles)
  zip.file('word/settings.xml', xml + '<w:settings xmlns:w="' + w + '"><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>')
  zip.file('_rels/.rels', relationships(reference('rId1', 'officeDocument', 'word/document.xml')))
  let refs = reference('rIdStyles','styles','styles.xml') + reference('rIdSettings','settings','settings.xml')
  if (picture) {
    const path = 'media/photo.' + picture.extension
    zip.file('word/' + path, picture.bytes)
    refs += reference('rIdPhoto', 'image', path)
  }
  for (const [target, id] of links) refs += reference(id, 'hyperlink', target)
  zip.file('word/_rels/document.xml.rels', relationships(refs))
  zip.file('[Content_Types].xml', xml + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    (picture ? '<Default Extension="' + picture.extension + '" ContentType="image/' + picture.extension + '"/>' : '') +
    '<Override PartName="/word/document.xml" ContentType="' + DOCX_TYPE + '.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>')
  const data = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
  return new File([data], editableFileName(options.sourceFile), { type: DOCX_TYPE })
}
