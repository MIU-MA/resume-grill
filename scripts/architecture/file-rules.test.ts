import { expect, it, vi } from 'vitest'
import { fileIssue, indexPaths } from './file-rules.mjs'

it.each([
  'app/(app)/[id]/page.tsx',
  'app/api/test-connection/route.ts',
  'src/application/App.tsx',
  'src/features/resume/ResumeReviewView.tsx',
  'src/features/resume/resume-review-types.ts',
  'src/features/workspace/app-shell-context.ts',
  'src/features/resume/lib/revision-ranges.ts',
  'src/features/resume/hooks/use-resume-review.ts',
  'src/features/applications/history/lib/application-agenda.ts',
  'src/features/applications/MailWorkbench.tsx',
  'src/features/applications/records-workbench.test.ts',
  'src/hooks/use-confirmation.tsx',
  'src/browser-extension/chrome.d.ts',
  'src/browser-agent/ego-cdp-runtime.mjs',
  'scripts/architecture/file-rules.test.ts',
])('允许仓库已有的合法形态 %s', path => {
  expect(fileIssue(path)).toBeUndefined()
})

it.each([
  ['src/Utils/date.ts', '目录'],
  ['src/utils/date.ts', '分层'],
  ['src/features/Button.tsx', '模块'],
  ['src/features/lib/bookmarks.ts', '模块'],
  ['src/features/hooks/use-bookmarks.ts', '模块'],
  ['src/domain/hooks/use-bookmarks.ts', 'Hook'],
  ['src/features/resume/lib/hooks/use-draft.tsx', 'Hook'],
  ['src/features/resume/resume-card.tsx', 'PascalCase'],
  ['src/features/resume/lib/ResumeCard.tsx', '组件'],
  ['src/features/resume/lib/resumeCard.ts', '小写'],
  ['src/features/resume/revision-ranges.ts', 'lib/'],
  ['src/features/resume/hooks/resume-review.ts', 'use-'],
  ['src/features/resume/lib/use-resume-review.ts', 'hooks/'],
  ['src/features/applications/JobPicker.tsx', '投递'],
  ['src/application/JobPicker.tsx', '组件'],
  ['src/domain/index.ts', '汇总'],
  ['src/domain/Application.test.ts', '测试名'],
  ['src/domain/application.spec.ts', 'Vitest'],
  ['src/features/resume/resume-card.test.tsx', 'Vitest'],
  ['app/api/status/route.test.ts', 'Vitest'],
])('指出 %s 的具体改法', (path, hint) => {
  expect(fileIssue(path)).toContain(hint)
})

it('按磁盘目录中的真实大小写校验同一份导入路径，保留真实路径供依赖图使用', () => {
  const file = 'src/features/resume/ResumeCover.tsx'
  const fail = vi.fn()
  const lookup = indexPaths([file], [])
  expect(lookup(file, fail)).toBe(file)
  expect(lookup(file + 'x', fail)).toBeUndefined()
  expect(fail).not.toHaveBeenCalled()
  expect(lookup('src/features/Resume/resumeCover.tsx', fail)).toBe(file)
  expect(fail).toHaveBeenCalledWith(expect.stringContaining(file))
})

it('拒绝在 Windows 上会冲突的路径，同时允许不同模块使用同名文件', () => {
  const issues: string[] = []
  indexPaths(['src/domain/resume.ts', 'src/data/resume.ts', 'src/domain/Resume.ts'], issues)
  expect(issues).toHaveLength(1)
  expect(issues[0]).toContain('仅大小写不同')
})
