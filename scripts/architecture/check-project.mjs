import { isBuiltin } from 'node:module'
import { posix as path } from 'node:path'
import ts from 'typescript'
import { fileIssue, indexPaths } from './file-rules.mjs'

const code = /\.[cm]?[jt]sx?$/i
const mockMethods = new Set(['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'])

function imports(source, test) {
  const result = []
  function add(node, specifier, typeOnly = false) {
    if (!specifier || !ts.isStringLiteralLike(specifier)) return
    result.push({
      specifier: specifier.text,
      typeOnly,
      line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
    })
  }
  function visit(node) {
    // With verbatimModuleSyntax, "import { type T }" still loads the module.
    if (ts.isImportDeclaration(node)) add(node, node.moduleSpecifier, !!node.importClause?.isTypeOnly)
    else if (ts.isExportDeclaration(node)) add(node, node.moduleSpecifier, node.isTypeOnly)
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node, node.argument.literal, true)
    else if (ts.isCallExpression(node)) {
      const callee = node.expression
      const mock = test && ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)
        && ['vi', 'vitest'].includes(callee.expression.text) && mockMethods.has(callee.name.text)
      const tsLoader = ts.isIdentifier(callee) && callee.text === 'tsImport'
        && node.arguments[1]?.getText(source) === 'import.meta.url'
      if (mock || tsLoader || callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require')) {
        add(node, node.arguments[0])
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return result
}

function resolveImport(file, specifier, lookup, exists, fail) {
  const base = specifier.startsWith('@/') ? path.join('src', specifier.slice(2))
    : specifier.startsWith('.') ? path.join(path.dirname(file), specifier) : null
  if (!base) return null
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    const actual = lookup(candidate, fail)
    if (actual) return actual
  }
  return exists(base) ? base : false
}

function checkDependency(from, to, entry, fail) {
  if (to.endsWith('.test.ts')) fail('正式代码不能导入测试')
  if (!from.startsWith('scripts/') && to.startsWith('scripts/')) fail('应用与业务代码不能依赖开发脚本')
  if (from.startsWith('src/domain/') && (
    /^src\/(application|features|lib|providers|mail-agent|browser-agent|hooks|components)\//.test(to)
    || isBuiltin(to) || /^(react(?:-dom)?(?:\/|$)|next(?:\/|$)|idb-keyval$)/.test(to)
  )) fail('domain 只能依赖领域契约和纯规则')
  if (from.startsWith('src/') && to.startsWith('app/')) fail('src 不能反向导入 Next.js 路由入口')
  if (from.startsWith('src/lib/') && /^src\/(features|application)\//.test(to)) fail('共享基础设施不得反向依赖业务或应用')
  if (/^src\/(hooks|components)\//.test(from) && /^src\/(features|application)\//.test(to)) fail('通用交互不得依赖业务或应用')
  if (from.startsWith('src/features/') && to.startsWith('src/application/') && !entry.typeOnly) fail('业务模块不得在运行时依赖应用编排')
  if (/^src\/(features|components|hooks|application)\//.test(from) && (/^src\/(mail-agent|browser-agent)\//.test(to) || isBuiltin(to))) fail('浏览器层不得依赖本机执行器或 Node 实现')
  if (/^src\/(mail-agent|browser-agent)\//.test(from) && /^src\/(features|application|components|hooks)\//.test(to)) fail('执行器不得依赖浏览器业务实现')
  if (from.startsWith('src/browser-extension/') && (isBuiltin(to) || /^src\/(?!domain\/|browser-extension\/)/.test(to))) fail('扩展只能依赖领域契约和扩展内部实现')
  if (!from.startsWith('src/browser-extension/') && !from.startsWith('scripts/') && to.startsWith('src/browser-extension/')) fail('工作台通过消息使用扩展，不直接导入扩展实现')
}

function checkCycles(graph, issues) {
  const visited = new Set()
  const active = new Set()
  function visit(file, path = []) {
    if (active.has(file)) {
      issues.push(`运行时循环依赖：${[...path.slice(path.indexOf(file)), file].join(' -> ')}`)
      return
    }
    if (visited.has(file)) return
    active.add(file)
    for (const target of graph.get(file) ?? []) visit(target, [...path, file])
    active.delete(file)
    visited.add(file)
  }
  for (const file of graph.keys()) visit(file)
}

// All paths are project-relative, so fixtures and both CI operating systems
// exercise the same path resolution without writing to the checkout.
export function checkProject(paths, read, exists = () => false) {
  const issues = []
  const graph = new Map()
  const lookup = indexPaths(paths, issues)
  for (const from of paths) {
    if (!code.test(from)) continue
    const issue = fileIssue(from)
    if (issue) issues.push(`${from} ${issue}`)
    const source = ts.createSourceFile(from, read(from), ts.ScriptTarget.Latest, true)
    const test = from.endsWith('.test.ts')
    const edges = new Set()
    graph.set(from, edges)
    for (const entry of imports(source, test)) {
      const fail = reason => issues.push(`${from}:${entry.line} ${reason} (${entry.specifier})`)
      const target = resolveImport(from, entry.specifier, lookup, exists, fail)
      if (target === false) { fail('本地导入不存在'); continue }
      if (test) continue
      if (!entry.typeOnly && target && code.test(target)) edges.add(target)
      checkDependency(from, target ?? entry.specifier, entry, fail)
    }
  }
  checkCycles(graph, issues)
  return { issues, count: graph.size }
}
