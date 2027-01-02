const kebab = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const roots = new Set([
  'application', 'features', 'domain', 'data', 'providers', 'components', 'hooks', 'lib',
  'browser-agent', 'browser-extension', 'mail-agent',
])

// Paths here are repository-relative with forward slashes, even on Windows.
export function fileIssue(path) {
  const parts = path.split('/')
  const name = parts.pop()
  const [root, layer, feature, group] = parts
  const test = /\.(test|spec)\./i.test(name)
  if (test && (root === 'app' || !name.endsWith('.test.ts'))) {
    return '测试放在 src 或 scripts，使用 *.test.ts，确保 Vitest 能发现'
  }
  // App Router owns filenames and segment syntax such as (app), [id] and @slot.
  if (root === 'app') return
  if (parts.some(part => !kebab.test(part))) return '目录使用小写短横线命名，例如 job-assistant'
  if (root === 'src' && !roots.has(layer)) return '请选择现有 src 分层，新增顶层需同步更新目录约定'
  if (root === 'src' && layer === 'features' && (!feature || ['lib', 'hooks'].includes(feature))) {
    return '请选择具体业务模块，例如 src/features/resume'
  }
  if (!/\.(?:tsx?|mjs)$/.test(name)) return '代码使用 .ts、.tsx 或 .mjs'
  const base = name.replace(/(?:\.test|\.d)\.ts$|\.(?:tsx?|mjs)$/, '')
  if (test) return kebab.test(base) ? undefined : '测试名使用小写短横线，例如 resume-preflight.test.ts'
  if (root === 'src' && base.toLowerCase() === 'index') return '不要添加 index 汇总文件，按职责命名并直接导入'
  if (layer === 'features' && feature === 'applications') {
    const entries = ['MailWorkbench.tsx', 'MailWorkbenchHeader.tsx', 'AddJobsDrawer.tsx']
    if (group ? !['jobs', 'mail', 'website', 'history', 'hooks'].includes(group) : !entries.includes(name)) {
      return '投递业务归入 jobs、mail、website、history，跨任务 Hook 放在 hooks'
    }
  }
  if (root === 'src' && parts.includes('hooks')) {
    if (!['features', 'application', 'hooks'].includes(layer) || parts.includes('lib')) {
      return 'Hook 放到业务模块或应用的 hooks/，通用 Hook 放在 src/hooks/'
    }
    if (!/^use-[a-z0-9]+(?:-[a-z0-9]+)*\.tsx?$/.test(name)) return 'Hook 使用 hooks/use-xxx.ts，包含 JSX 时用 .tsx'
    return
  }
  if (name.endsWith('.tsx')) {
    if (!/^[A-Z][A-Za-z0-9]*$/.test(base)) return '组件使用 PascalCase.tsx，例如 ResumePreflight.tsx'
    if (path === 'src/application/App.tsx') return
    if (root !== 'src' || !['components', 'features'].includes(layer) || parts.includes('lib')) {
      return '组件应放在 features 的业务视图目录或 components，不能放在 lib 或应用编排层'
    }
    return
  }
  if (!kebab.test(base)) return '文件使用小写短横线命名，例如 revision-ranges.ts'
  if (root !== 'src' || name.endsWith('.d.ts')) return
  if (base.startsWith('use-')) return 'Hook 移到所属模块的 hooks/ 目录'
  if (layer === 'features' && !parts.includes('lib') && !/-(types|context)$/.test(base)) {
    return '业务逻辑放到所属模块的 lib/，视图旁只保留组件、测试、*-types.ts 和 *-context.ts'
  }
}

// Use directory entries as the source of truth. existsSync alone accepts an
// incorrectly cased import on Windows that a Linux build cannot resolve.
export function indexPaths(paths, issues) {
  const index = new Map()
  for (const path of paths) {
    const key = path.toLowerCase()
    const previous = index.get(key)
    if (previous && previous !== path) issues.push(`${path} 与 ${previous} 仅大小写不同，无法跨平台共存`)
    index.set(key, path)
  }
  return (requested, fail) => {
    const actual = index.get(requested.toLowerCase())
    if (actual && requested !== actual) fail(`导入路径大小写不一致，实际文件为 ${actual}`)
    return actual
  }
}
