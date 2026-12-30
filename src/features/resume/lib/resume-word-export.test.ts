// @vitest-environment jsdom
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { RESUME_TEMPLATES } from '@/domain/resume-template'
import { DEFAULT_RESUME_STYLE } from '@/domain/resume-style'
import { DOCX_TYPE } from './resume-docx'
import { editableFileName, exportResumeWord, type WordOptions } from './resume-word-export'
import { readWordResume } from './read-word-resume'

const text = [
  '李明', 'ming@example.org', '教育经历', '星辰大学 | 计算机 本科 | 2018.09 - 2022.06',
  '工作经历', '深海科技\t2022.07 - 至今', '- 交付 A&B <工具>，耗时减少 42%。',
  '专业技能', 'SQL / Python', '作品集 (https://example.org/cv?a=1&b=2)',
].join('\n')

async function generate(options: Partial<WordOptions>) {
  const file = await exportResumeWord({ sourceFile: '简历.pdf', text, ...options })
  expect(file.name).toBe('简历-可编辑.docx')
  expect(file.type).toBe(DOCX_TYPE)
  const data = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
  const zip = await JSZip.loadAsync(data)
  const read = async (name: string) => {
    const value = await zip.file(name)!.async('string')
    expect(new DOMParser().parseFromString(value, 'application/xml').querySelector('parsererror')).toBeNull()
    return value
  }
  const body = await read('word/document.xml')
  const styles = await read('word/styles.xml')
  const refs = await read('word/_rels/document.xml.rels')
  return { body, styles, refs, data }
}

describe('editable Word resume', () => {
  it.each(RESUME_TEMPLATES)('preserves text and editable structure for $id', async ({ id }) => {
    const { body, refs, data } = await generate({ template: id })
    expect(body).toContain('<w:pgSz w:w="11906" w:h="16838"/>')
    expect(body).toContain('<w:pStyle w:val="Heading1"')
    expect(body).not.toMatch(/<w:(?:drawing|pict|altChunk|documentProtection)\b/)
    expect(body.includes('<w:tbl>')).toBe(!['classic', 'modern', 'compact'].includes(id))
    expect(body.includes('<w:tab w:val="bar" w:pos="1540"/>')).toBe(id === 'sidebar')
    expect(body.indexOf('2018.09') < body.indexOf('星辰大学')).toBe(id === 'typst')
    expect(body).not.toMatch(/[|｜·]\s*<\/w:t>/)
    expect(refs).toContain('Target="mailto:ming@example.org"')
    expect(refs).toContain('Target="https://example.org/cv?a=1&amp;b=2"')
    const restored = await readWordResume(data)
    expect(restored).not.toMatch(/\|\s*\|/)
    for (const field of text.split(/[\n\t|]/)) expect(restored.split(field.trim())).toHaveLength(2)
  })

  it.each(['meowth', 'typst', 'brilliant'] as const)('keeps the %s heading rule on the title line', async template => {
    const { body, styles, data } = await generate({ template })
    expect(body).toContain('<w:tab w:val="right"')
    expect(styles).not.toContain('<w:bottom w:val="single"')
    expect(styles).toMatch(/w:styleId="Normal"[\s\S]*?<w:rFonts [^>]*w:eastAsia="Microsoft YaHei"/)
    expect((await readWordResume(data)).split('\n')).toContain('教育经历')
  })

  it('keeps the accent beside the modern heading and outside editable text', async () => {
    const { body, data } = await generate({ template: 'modern' })
    expect(body).toContain('<w:shd w:val="clear" w:fill="305E87"/>')
    expect(body).toContain('<w:tab w:val="left" w:pos="180"/>')
    expect(await readWordResume(data)).toBe(text)
  })

  it('spans a separate role across the title columns without repeating dates', async () => {
    const role = '零售数据开发工程师'
    const { body, data } = await generate({
      template: 'meowth',
      text: ['苏明远', '工作经历', '蓝桥零售 | 华东区', role, '2021.07 - 至今', '负责数据看板。'].join('\n'),
    })
    expect(body).toContain('<w:gridSpan w:val="3"/>')
    const raw = await readWordResume(data)
    for (const field of ['蓝桥零售', '华东区', role, '2021.07 - 至今', '负责数据看板。']) expect(raw.split(field)).toHaveLength(2)
  })

  it('uses the fitted style, even below the manual size limit', async () => {
    const appliedStyle = { ...DEFAULT_RESUME_STYLE, margin: 28, fontFamily: 'serif' as const,
      fontSize: 8.5, fitOnePage: true, accent: '#a3392B' }
    const { body, styles } = await generate({ appliedStyle, style: DEFAULT_RESUME_STYLE, template: 'original' })
    expect(body).toContain('w:left="560"')
    expect(styles).toContain('w:eastAsia="SimSun"')
    expect(styles).toContain('w:val="A3392B"')
    expect(styles).toContain('<w:sz w:val="17"')
    expect(styles).toContain('<w:jc w:val="center"')
  })

  it('keeps tabs and long text intact, with no forced page breaks or external document imports', async () => {
    const long = '个人简介\n' + '项目\t🙂 & 2 < 3\n'.repeat(140)
    const { body, refs, data } = await generate({ text: long + 'file:///a.docx' })
    expect((body.match(/<w:tab\/>/g) ?? [])).toHaveLength(140)
    expect(body).not.toContain('w:type="page"')
    expect(refs).not.toContain('TargetMode="External"')
    expect(await readWordResume(data)).toBe(long + 'file:///a.docx')
  })

  it('validates before writing and avoids duplicating the file suffix', async () => {
    expect(editableFileName('dir/简历-可编辑.docx')).toBe('简历-可编辑.docx')
    expect(editableFileName('?.pdf')).toBe('简历-可编辑.docx')
    await expect(exportResumeWord({ text: ' \n', sourceFile: '' })).rejects.toThrow('请先填写')
    await expect(exportResumeWord({ text: 'a'.repeat(20001), sourceFile: '' })).rejects.toThrow('20000')
  })
})
