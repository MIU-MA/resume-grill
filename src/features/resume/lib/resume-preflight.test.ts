import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RESUME_TEMPLATES } from '@/domain/resume-template'
import { createResumePdf, type PdfTextBlock, type ResumePdfArtifact } from './resume-pdf'
import { checkResumePreflight } from './resume-preflight'

const text = '林亦宁\nlin@example.com\n工作经历\n远帆科技'
const block = (start: number, end: number, top: number, left = 45, width = 210): PdfTextBlock =>
  ({ start, end, top, left, width, height: 16, kind: 'body' })
function pdf(...blocks: PdfTextBlock[][]): ResumePdfArtifact {
  return { inputText: text, text, sourceFile: '简历.pdf', file: new File([], '简历.pdf'), template: 'classic',
    pageCount: blocks.length, pages: blocks.map(items => ({ blocks: items })) }
}
const codes = (artifact: ResumePdfArtifact) => checkResumePreflight({ text, artifact }).map(issue => issue.code)

describe('导出前核对内容', () => {
  it('提示未识别的扫描页、遗漏的姓名、联系方式、网址和整个章节', () => {
    const baseText = '林亦宁\nlin@example.com | 139 0000 2222\n作品集 https://example.com/lin\n教育经历\n清源大学'
    const issues = checkResumePreflight({ text: '工作经历\n远帆科技', baseText, artifact: null, pagesWithoutText: [2, 4] })
    expect(issues.map(issue => issue.code)).toEqual(['scan', 'contact', 'links', 'name', 'sections'])
    expect(issues[0].detail).toContain('2、4')
    expect(issues[1].title).toContain('邮箱和电话')
  })
  it('忽略联系方式格式或标题同义词的变化', () => {
    const baseText = '林亦宁\n林亦宁 13900002222\n教育经历：\n清源大学'
    expect(checkResumePreflight({ text: '林亦宁\n+86 139-0000-2222\n教育背景\n清源大学', baseText, artifact: null })).toEqual([])
  })
  it('提示空标题和大段正文被移除', () => {
    const issues = checkResumePreflight({ text: text + '\n教育背景\n\n', baseText: text + '删去的内容'.repeat(28), artifact: null })
    expect(issues.map(issue => issue.code)).toEqual(['empty-section', 'shortened'])
  })
})

describe('导出前核对排版', () => {
  it('允许并排栏与日期列，拦出真正的重叠、越界和排版中间漏字', () => {
    const first = block(0, 3, 50)
    const second = block(4, text.length, 50, 265)
    expect(codes(pdf([first, second]))).toEqual([])
    expect(codes(pdf([first, block(10, text.length, 57, 220, 390)]))).toEqual(['omitted', 'bounds', 'overlap'])
  })
  it('检查跨页孤立标题、空白页和只剩几行的末页', () => {
    const heading = { ...block(text.indexOf('工作经历'), text.indexOf('远帆科技') - 1, 760), kind: 'heading' as const }
    const artifact = pdf([block(0, heading.start, 50), heading], [], [block(heading.end + 1, text.length, 50)])
    expect(checkResumePreflight({ text, artifact }).map(issue => [issue.code, issue.page])).toEqual([
      ['orphan', 1], ['blank-page', 2], ['sparse-page', 3],
    ])
  })
  it('原文件上的部分标注不能当作缺字或空白页', () => {
    expect(codes({ ...pdf([block(0, 3, 70)], []), template: 'original' })).toEqual([])
  })
  it('检查照片区域与正文重叠及段落间异常留白', () => {
    const artifact = pdf([block(0, 3, 50), block(4, text.length, 410)])
    expect(codes({ ...artifact, photo: { dataUrl: 'data:image/jpeg;base64,AAAA', position: 'left' } })).toEqual(['overlap', 'gap'])
    expect(codes({ ...artifact, photo: { dataUrl: 'data:image/jpeg;base64,AAAA', position: 'right' } })).toEqual(['gap'])
  })
  const font = new Uint8Array(readFileSync(new URL('../../../../public/fonts/NotoSansSC-Regular.ttf', import.meta.url)))
  it.each(RESUME_TEMPLATES)('$name 正常样稿不会触发误报', async template => {
    const input = '  林亦宁\r\nlin@example.com | 139 0000 2222\r\n工作经历\r\n远帆科技 | 运营 | 2022.07 - 至今\r\n- 维护用户数据\r\n专业技能\r\nSQL、Excel  '
    const artifact = await createResumePdf(input, '样稿.pdf', font, template.id)
    expect(checkResumePreflight({ text: input, baseText: input, artifact })).toEqual([])
  })
})
