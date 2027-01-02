<p align="center"><img src="public/favicon.svg" width="56" height="56" alt="Resume Grill"></p>
<h1 align="center">Resume Grill</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&amp;logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react&amp;logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&amp;logoColor=white" alt="TypeScript 6">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss&amp;logoColor=white" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A522.13-339933?logo=nodedotjs&amp;logoColor=white" alt="Node.js ≥ 22.13">
  <img src="https://img.shields.io/badge/Vitest-4-729b1b?logo=vitest&amp;logoColor=white" alt="Vitest 4">
   <a href="https://linux.do/"><img src="https://img.shields.io/badge/LINUX%20DO-社区-f5c76b?labelColor=555" alt="LINUX DO 社区"></a>
</p>

本地优先的求职工作台：改简历、找岗位、准备投递、练习面试。各功能可以独立使用。

文档处理：PDF.js / pdf-lib / mammoth · 本地存储：IndexedDB · 邮件：Nodemailer。

## 功能

| 功能 | 支持内容 |
| --- | --- |
| 简历库 | PDF／DOCX／TXT／Markdown、粘贴文字、多份简历；主干与岗位版本关系、版本比较和重新打开 |
| 简历检查 | 独立检查与逐条修改；技术关键词覆盖雷达、事实补充；复用资料新建简历，支持上传照片 |
| 简历修改 | 在原 PDF 上修改，或用八套模板重排，支持多页 PDF 和可编辑的 Word 导出 |
| 职位清单 | 浏览预置与缓存岗位，多关键词筛选、本地收藏、加入投递清单 |
| 岗位整理 | 网页提取、多职位选择、CSV／TSV 与招聘正文导入 |
| AI 找岗位 | 交给 AI 动态读取官网、关键词搜索、失败自动换源；按简历核对匹配依据，支持暂停、继续与重试 |
| 邮箱投递 | 只填邮箱直接投递；可根据 JD 核对修改、生成岗位版 PDF 并随邮件发送 |
| BOSS 投递 | 搜索岗位、读取 JD、将原 PDF 转成图片；一次确认后逐个投递，核对招呼与图片回执，可从新标签页查看最近批次 |
| 官网填写 | 独立扩展填写、资料复用、附件上传、批量任务与多段经历 |
| 投递记录 | 邮件状态、手动登记、列表与看板、到期跟进和面试日程筛选 |
| 岗位详情 | 集中查看 JD、投递附件快照、邮件内容、岗位练习与真实面试笔记 |
| 面试准备 | 选择练习内容、调整优先级、回答要点与准备标记 |
| 模拟面试 | 按回答追问、单题重答与历史回答、代码／架构草稿、结构提示、计时、语音输入；按面试类型和风格调整追问 |
| 面试复盘 | 问答回看、知识与表达问题、反问建议、改写对比与多次练习 |
| 待复习 | 自动收集问题、SM-2 闪卡日程、自测检验、5 分钟盲点突击；真实面试笔记／转写复盘并加入复习 |
| 配置与导出 | 自备模型接口和 Key、连接测试、Markdown／JSON 导出 |

真实面试录音可通过已配置服务的音频转写接口导入，需单独填写该服务支持的转写模型；也可直接粘贴文字。录音转写和模型检验仅在主动操作时调用，可能产生服务商费用。关键词覆盖仅作字面检查，不代表 ATS 通过概率。复习日程参考 [SM-2 原始算法](https://super-memory.com/english/ol/sm2.htm)。

设置中可切换深浅主题。多页 PDF 按可视区加载；小屏练习页使用顶部选择器，桌面支持 ↑／↓ 或 J／K 切换、空格加入练习清单。

## 界面

![邮箱投递与投递清单](docs/screenshots/applications.jpg)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/resume-edit.jpg" alt="简历段落修改"><br>简历修改</td>
    <td width="50%"><img src="docs/screenshots/job-assistant.jpg" alt="岗位匹配演示"><br>岗位匹配</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/interview.jpg" alt="模拟面试演示"><br>模拟面试</td>
    <td><img src="docs/screenshots/report.jpg" alt="面试复盘演示"><br>面试复盘</td>
  </tr>
</table>

## 启动

需要 Node.js ≥ 22.13，推荐 Node.js 24。

```bash
npm ci
npm run dev
```

打开 [localhost:3000](http://localhost:3000)，点击「试用示例简历」体验。模型功能需在「设置 → 模型」填写 Base URL、API Key 和 Model。

读取官网或发送邮件时，将启动命令换成 `npm run dev:local`，按页面提示连接本机。扩展安装、模型配置和部署步骤见[使用说明](docs/getting-started.md)。

BOSS 投递另运行 `npm run boss:ego`（ego）或 `npm run boss:preview`（Chrome），打开终端输出的工作台链接。连接并登录 BOSS 后，选简历、搜索并勾选岗位，再点「准备投递 → 核对本批投递」。整批确认后，BOSS 发送账号默认招呼，工作台发送简历图片并写回投递记录。

BOSS 搜索使用官网登录状态，无需模型 Key。你也可以在官网调整城市和其他筛选，再回工作台点「读取岗位」。

准备后会跳到批次核对。招呼语草稿可保存默认模板，也可用模型根据完整 JD 和简历拟一条开场消息，核对后复制到 BOSS。

换标签页后，用本机服务输出的工作台链接进入「BOSS 投递 → 查看最近批次」，选中批次即可查看结果。查看历史只需连接本机服务。 [BOSS 投递说明](docs/boss-preview.md)

## 文档

[使用与配置](docs/getting-started.md) · [简历模板与导出](docs/resume-templates.md) · [投递记录](docs/application-tracking.md) · [邮箱投递](docs/email-applications.md) · [官网扩展](docs/website-automation.md) · [官网适配](docs/website-adaptation.md) · [招聘目录](docs/career-directory.md) · [参与开发](CONTRIBUTING.md)

代码入口在 `src/application/`，业务按模块放在 `src/features/`。投递模块分为职位 `jobs/`、邮件 `mail/`、官网填写 `website/` 和记录 `history/`；AI 找岗位独立放在 `job-assistant/`。按任务查找入口、放置新文件或检查依赖时，参阅[架构与文件命名](docs/architecture.md)、[业务模块说明](src/features/README.md)和[开发约定](AGENTS.md)。

[MIT License](LICENSE)
