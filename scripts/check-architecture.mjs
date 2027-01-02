import { readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkProject } from './architecture/check-project.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

function files(directory) {
  return readdirSync(resolve(root, directory), { withFileTypes: true }).flatMap(entry => {
    const path = `${directory}/${entry.name}`
    return entry.isDirectory() ? files(path) : [path]
  })
}

const { issues, count } = checkProject(
  ['app', 'src', 'scripts'].flatMap(files),
  path => readFileSync(resolve(root, path), 'utf8'),
  path => statSync(resolve(root, path), { throwIfNoEntry: false })?.isFile(),
)
if (issues.length) {
  process.stderr.write(`${issues.join('\n')}\n`)
  process.exitCode = 1
} else {
  process.stdout.write(`命名、目录和依赖检查通过（${count} 个源文件）。\n`)
}
