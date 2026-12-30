import { expect, it } from 'vitest'
import { addResumeContent, moveResumeSection, resumeOutline } from './editor-outline'

const text = '林同学\nlin@example.com\n\n教育背景\n  江海大学\n\n项目经历\n- 订单\n  分析\n项目经历\n课程设计'
it('移动同名模块不丢段落、空行、缩进或换行，抬头不可移动', () => {
  expect(resumeOutline(text).map(s => s.title)).toEqual(['个人概况','教育背景','项目经历','项目经历'])
  const moved = moveResumeSection(text, 3, 1)
  expect(moved).toContain('课程设计\n\n教育背景')
  expect(moveResumeSection(moved, 1, 3)).toBe(text)
  expect(moveResumeSection(text, 1, 0)).toBe(text)
})
it('已有模块追加正文，新标题插在末尾', () => {
  expect(addResumeContent(text, '教育背景', '硕士')).toContain('江海大学\n硕士\n\n项目经历')
  expect(addResumeContent(text, '个人简介', '产品经理')).toBe(text + '\n\n个人简介\n产品经理')
  expect(addResumeContent('', '个人简介', '产品经理')).toBe('个人简介\n产品经理')
})
