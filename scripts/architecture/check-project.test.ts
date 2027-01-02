import { expect, it } from 'vitest'
import { checkProject } from './check-project.mjs'

function inspect(files: Record<string, string>) {
  return checkProject(Object.keys(files), (path: string) => files[path]).issues
}

it('在 Windows 和 Linux 上都能定位 mock、相对路径和样式引用的大小写错误', () => {
  const issues = inspect({
    'src/features/resume/ResumeCover.tsx': '',
    'src/features/resume/cover.test.ts': [
      "vi.mock('./resumeCover')",
      "vi.importActual('@/features/resume/old-cover')",
      "vi.doMock(import('./ResumeCover'))",
      "vi.mock('next/dynamic')",
    ].join('\n'),
    'app/layout.tsx': "import './Globals.css'",
    'app/globals.css': '',
  })
  expect(issues).toHaveLength(3)
  expect(issues[0]).toContain('cover.test.ts:1 导入路径大小写不一致')
  expect(issues[1]).toContain('cover.test.ts:2 本地导入不存在')
  expect(issues[2]).toContain('app/layout.tsx:1 导入路径大小写不一致')
})

it('识别脚本的 tsImport、静态模板字符串和 require，跳过运行时拼接的路径', () => {
  const issues = inspect({
    'scripts/demo.mjs': [
      "await tsImport('../src/domain/gone.ts', import.meta.url)",
      'await import(`./missing.mjs`)',
      "require('./other')",
      'await import(`./${name}.mjs`)',
      "await tsImport('./exists.ts', import.meta.url)",
    ].join('\n'),
    'scripts/exists.ts': '',
  })
  expect(issues).toHaveLength(3)
  for (const [index, issue] of issues.entries()) expect(issue).toContain(`demo.mjs:${index + 1} 本地导入不存在`)
})

it('仅整条 import type 或 export type 会被擦除，行内 type 保留运行时边', () => {
  const issues = inspect({
    'src/application/types.ts': "import '@/features/resume/ResumeCover'",
    'src/features/resume/ResumeCover.tsx': [
      "import type { A } from '@/application/types'",
      "export type { B } from '@/application/types'",
      "type C = import('@/application/types').C",
      "import { type D } from '@/application/types'",
      "export { type E } from '@/application/types'",
    ].join('\n'),
  })
  expect(issues.filter(issue => issue.includes('运行时依赖应用编排'))).toHaveLength(2)
  expect(issues).toContainEqual(expect.stringContaining('ResumeCover.tsx:4'))
  expect(issues).toContainEqual(expect.stringContaining('ResumeCover.tsx:5'))
  expect(issues.filter(issue => issue.includes('运行时循环依赖'))).toHaveLength(1)
})

it('纯类型引用和测试不会引入运行时循环，也不会被当成正式代码', () => {
  expect(inspect({
    'src/domain/a.ts': "import type { B } from './b'",
    'src/domain/b.ts': "import './a'",
    'src/domain/a.test.ts': "import 'node:fs'; vi.mock('@/features/resume/ResumeCover')",
    'src/features/resume/ResumeCover.tsx': "export type { A } from '@/domain/a'",
  })).toEqual([])
})

it('正式代码不能依赖测试、开发脚本或反向导入路由', () => {
  const issues = inspect({
    'src/features/resume/ResumeCover.tsx': [
      "import './cover.test'",
      "import '../../../scripts/demo.mjs'",
      "import '../../../app/api/status/route'",
    ].join('\n'),
    'src/features/resume/cover.test.ts': '',
    'scripts/demo.mjs': '',
    'app/api/status/route.ts': '',
  })
  expect(issues).toHaveLength(3)
  expect(issues[0]).toContain('正式代码不能导入测试')
  expect(issues[1]).toContain('不能依赖开发脚本')
  expect(issues[2]).toContain('反向导入')
})

it('通用布局、领域规则、执行器和扩展各自遵循本层的依赖范围', () => {
  const issues = inspect({
    'src/components/layout/Frame.tsx': "import '@/features/resume/ResumeCover'",
    'src/features/resume/ResumeCover.tsx': "import 'fs'",
    'src/domain/rule.ts': "import 'react-dom/client'",
    'src/mail-agent/send.ts': "import '@/components/layout/Frame'",
    'src/browser-extension/popup.ts': "import '@/lib/cache'",
    'src/lib/cache.ts': '',
  })
  expect(issues).toHaveLength(5)
  for (const hint of ['通用交互', '浏览器层', 'domain 只能', '执行器不得', '扩展只能']) {
    expect(issues).toContainEqual(expect.stringContaining(hint))
  }
})
