# 架构与文件命名

新增文件时，先找使用它的业务，再选组件、Hook 或逻辑目录。以简历为例，改编辑界面从 [ResumeDocumentEditor](../src/features/resume/ResumeDocumentEditor.tsx) 开始，改段落定位看 [revision-ranges](../src/features/resume/lib/revision-ranges.ts)，改版本生成和下载看 [resume-revision](../src/features/resume/lib/resume-revision.ts)。

## 从任务找到入口

| 要改什么 | 先看哪里 | 继续追踪 |
| --- | --- | --- |
| 页面与导航 | `app/(app)/<路由>/page.tsx` | `src/features/workspace/WorkspaceRoute.tsx` 选择视图，`src/application/App.tsx` 协调跨页状态 |
| 简历导入、编辑、预览 | `features/resume/ResumeImportView.tsx`、`ResumeReviewView.tsx` | `hooks/use-resume-review.ts`、`lib/review-candidates.ts`、`lib/revision-ranges.ts` |
| 简历导出 | `features/resume/lib/resume-pdf.ts`、`resume-word-export.ts` | PDF 排版看 `resume-pdf-*.ts`，可编辑 Word 排版看 `resume-word-*.ts` |
| 职位和投递 | `features/applications/MailWorkbench.tsx` | `jobs/`、`mail/`、`website/`、`history/` 分别负责职位、邮件、官网和记录 |
| AI 找岗位 | `features/job-assistant/` | 匹配与任务执行在该模块的 `lib/`，区别于展示已收录职位的 `applications/jobs/` |
| 面试与复习 | `features/audit/`、`interview/`、`report/`、`knowledge/` | 依次对应练习要点、问答、报告、复习笔记 |
| API 与模型 | `app/api/<接口>/route.ts` | 功能专用处理留在业务模块，模型适配放 `src/providers/` |

表中的 `features/` 相对 `src/`。各业务的详细职责见 [业务模块说明](../src/features/README.md)。

## 文件放在哪里

| 文件用途 | 命名和位置 | 例子 |
| --- | --- | --- |
| 组件 | 所属模块的 `PascalCase.tsx` | `resume/ResumeLibraryList.tsx` |
| React Hook | `hooks/use-小写短横线.ts`，有 JSX 可用 `.tsx` | `resume/hooks/use-resume-pdf.ts` |
| 业务规则、解析、存储、请求、导出 | 模块内的 `lib/小写短横线.ts` | `resume/lib/template-categories.ts` |
| 视图类型、React 上下文 | 可与组件相邻，用 `-types.ts`、`-context.ts` | `resume/resume-review-types.ts` |
| 自动化测试 | 与被测对象同目录，`小写短横线.test.ts` | `resume/lib/revision-ranges.test.ts` |
| 构建或检查脚本 | `scripts/` 下使用小写短横线 | `scripts/check-architecture.mjs` |

- 组件测试把组件名转成小写短横线。场景测试按行为命名，如 `library-management.test.ts`，无须创建同名实现。Vitest 扫描 `src/` 和 `scripts/` 下的 `*.test.ts`。
- 给逻辑文件取能说明用途的名字，例如 `review-candidates.ts`。同一模块中如果有两种“版本”逻辑，就把差异写进名字。不同模块可以有同名文件。
- `app/` 遵循 Next.js 的路由约定，保留 `page.tsx`、`route.ts`、路由组和动态参数等写法。声明文件可用 `.d.ts`。新增业务代码以 TypeScript 为主。
- `src/`、`scripts/` 的源码目录使用小写短横线。导入路径的大小写与磁盘一致，`@/` 指向 `src/`。直接导入所需文件，避免用 `index.ts` 汇总导出。

## 哪些代码可以共享

先放在实际使用的模块。需要让多个模块复用时，按职责选择位置。

| 目录 | 适用场景与依赖边界 |
| --- | --- |
| `src/domain/` | 共享数据契约、校验和纯规则。保持独立于 UI、存储与本机执行器 |
| `src/components/ui/`、`src/components/layout/`、`src/hooks/` | 通用控件、布局与交互。用参数传入业务数据 |
| `src/lib/` | 跨模块基础设施，如存储、模型设置。避免反向导入业务组件 |
| `src/data/` | 应用内置的职位目录等数据。仓库根 `data/` 存放采集快照 |
| `src/application/` | 应用入口与跨模块流程。业务模块仅通过整条 `import type` 或 `export type` 引用编排类型 |
| `src/mail-agent/`、`src/browser-agent/` | 本机执行器。工作台通过接口调用，业务组件不直接导入其实现 |
| `src/browser-extension/` | 独立浏览器扩展。与工作台通过消息交互，共享契约放 `domain/` |

例如，职位收藏只服务于职位清单，放在 `applications/jobs/hooks/use-job-bookmarks.ts`。投递日程计算只服务于投递记录，放在 `applications/history/lib/application-agenda.ts`。两者都保留在各自业务里。

## 提交前验证

1. 运行 `npm run check:architecture`。检查会报告违规路径、错误导入所在行和运行时循环依赖。Windows 和 Linux 的 CI 都会运行它。项目启用了 `verbatimModuleSyntax`，单独使用 `import { type Mode }` 仍会加载模块，仅需类型时写成 `import type { Mode }`。
2. 移动文件时同步修改导入与测试。检查覆盖路径为字面量的 `import`、`require`、`tsImport(路径, import.meta.url)` 和常用 Vitest 模拟调用。运行时拼接的路径和脚本内嵌的示例代码仍需手动搜索并验证。
3. 运行 [完整验证](../CONTRIBUTING.md#提交改动)。修改[文件命名](../scripts/architecture/file-rules.mjs)或[项目依赖](../scripts/architecture/check-project.mjs)规则后，同步补充同目录下的测试。可用 `npm test -- scripts/architecture` 单独验证。

检查器负责可判定的路径和依赖规则。代码是否真正通用、测试是否放在最合适的位置，留给代码评审判断。
