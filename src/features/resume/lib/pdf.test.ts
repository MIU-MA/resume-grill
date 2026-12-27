import { describe, expect, it } from 'vitest'
import { extractTextFromFile, reconstructPdfPage } from './pdf'

it.each(['image.png', 'archive.zip', 'resume.pdf.exe'])('拒绝把非简历文件当文本读取：%s', async name => {
  await expect(extractTextFromFile(new File(['not a resume'], name))).rejects.toThrow('请选择 PDF')
})
it('空文件和超大文件在解析之前直接拒绝', async () => {
  await expect(extractTextFromFile(new File([], 'resume.pdf'))).rejects.toThrow('文件为空')
  const oversized = new File(['test'], 'resume.pdf')
  Object.defineProperty(oversized, 'size', { value: 10 * 1024 * 1024 + 1 })
  await expect(extractTextFromFile(oversized)).rejects.toThrow('不能超过 10 MB')
})
it('继续支持大小写扩展名及文本、Markdown，旧 doc 明确说明转换方法', async () => {
  expect((await extractTextFromFile(new File(['简历正文'], 'resume.TXT'))).text).toBe('简历正文')
  expect((await extractTextFromFile(new File(['# 简历'], 'resume.md'))).text).toBe('# 简历')
  await expect(extractTextFromFile(new File(['legacy'], 'resume.doc'))).rejects.toThrow('另存为 .docx')
})

describe('reconstructPdfPage', () => {
  it('restores visual lines and separates distant columns', () => {
    const text = reconstructPdfPage([
      { str: '工作经历', width: 48, height: 12, transform: [12, 0, 0, 12, 20, 700] },
      { str: '示例科技', width: 48, height: 12, transform: [12, 0, 0, 12, 20, 670] },
      { str: '2021-2024', width: 60, height: 12, transform: [12, 0, 0, 12, 360, 670] },
      { str: '- 负责会员产品规划', width: 120, height: 12, transform: [12, 0, 0, 12, 20, 640] },
      { str: '推动三个版本上线', width: 96, height: 12, transform: [12, 0, 0, 12, 145, 640] },
    ])

    expect(text.split('\n')).toEqual([
      '工作经历',
      '示例科技',
      '2021-2024',
      '- 负责会员产品规划推动三个版本上线',
    ])
  })

  it('joins wrapped skill and nested project bullets into complete statements', () => {
    const text = reconstructPdfPage([
      { str: '技术能力', width: 48, height: 12, transform: [12, 0, 0, 12, 50, 700] },
      { str: '•', width: 5, height: 11, transform: [11, 0, 0, 11, 60, 675] },
      { str: '语言与基础：熟悉 TypeScript，具备组件化、模块化、异步编', width: 330, height: 11, transform: [11, 0, 0, 11, 70, 675] },
      { str: '程和数据结构与算法基础。', width: 130, height: 11, transform: [11, 0, 0, 11, 70, 663] },
      { str: '项目经历', width: 48, height: 12, transform: [12, 0, 0, 12, 50, 630] },
      { str: 'o', width: 5, height: 11, transform: [11, 0, 0, 11, 90, 605] },
      { str: '实现安全预览与版本管理；每次生成自动保存版', width: 260, height: 11, transform: [11, 0, 0, 11, 101, 605] },
      { str: '本，支持预览、恢复、重命名和删除。', width: 190, height: 11, transform: [11, 0, 0, 11, 101, 593] },
    ])

    expect(text.split('\n')).toEqual([
      '技术能力',
      '- 语言与基础：熟悉 TypeScript，具备组件化、模块化、异步编程和数据结构与算法基础。',
      '项目经历',
      '- 实现安全预览与版本管理；每次生成自动保存版本，支持预览、恢复、重命名和删除。',
    ])
  })
})

describe('PDF 阅读顺序', () => {
  const item = (str: string, x: number, y: number, width = 72) =>
    ({ str, width, height: 11, transform: [11, 0, 0, 11, x, y] })

  it('整行标题后分别读取左右栏，不把侧栏联系方式插进工作经历', () => {
    const left = ['联系方式', 'zhou@example.com', '138 0000 1111', '教育背景', '江海大学']
    const right = ['工作经历', '远帆科技', '负责订单分析', '项目经历', '会员留存分析']
    const rows = left.flatMap((s, i) => [item(right[i], 210, 700 - 25 * i), item(s, 32, 700 - 25 * i)])
    const text = reconstructPdfPage([item('个人简历', 32, 745, 450), ...rows, item('个人作品链接', 32, 520, 340)])
    expect(text.split('\n')).toEqual(['个人简历', ...left, ...right, '个人作品链接'])
  })

  it('侧栏只有标题时保留每行的标题和正文顺序', () => {
    const titles = ['教育背景', '工作经历', '项目经历', '专业技能']
    const body = ['江海大学', '远帆科技', '会员留存分析', '数据可视化']
    const rows = titles.flatMap((s, i) => [item(s, 32, 700 - 25 * i), item(body[i], 210, 700 - 25 * i)])
    expect(reconstructPdfPage(rows).split('\n')).toEqual(titles.flatMap((s, i) => [s, body[i]]))
  })

  it('紧跟列表的标题不被拼到上一条经历', () => {
    expect(reconstructPdfPage([item('- 订单分析', 42, 600), item('项目经历', 42, 585)])).toBe('- 订单分析\n项目经历')
  })

  it('重新导入紧凑排版时不合并项目日期、正文、技能和作品链接', () => {
    const lines = [
      '会员留存分析 | 2024.03 - 2024.09', '按渠道拆分新客，比较 7 日和 30 日留存。',
      'Excel、SQL、Figma、英语 CET-6', '作品集 案例与调研报告 (https://example.com/lin-work)', '个人主页 https://example.com/lin',
    ]
    expect(reconstructPdfPage(lines.map((s, i) => item(s, 42, 600 - 15 * i)))).toBe(lines.join('\n'))
  })
})
