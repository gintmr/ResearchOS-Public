<div align="center">
  <img src="public/research-os-logo.svg" alt="Research OS logo" width="112" />

# Research OS

**A local-first research control center for AI researchers.**

在一个高密度工作台中管理研究目标、文献、方法、实验、证据与下一步行动。

[中文](#中文) · [English](#english)
</div>

---

<a id="中文"></a>

## 中文

### 项目目标

Research OS 是面向个人 AI researcher 的本地科研操作系统。它帮助你在多个项目之间切换时，快速回答这些问题：

- 这个项目为什么做，论文故事是什么？
- 已经比较了哪些方法与 Benchmark？
- 哪些实验已经完成，协议、Seed 和结果是什么？
- 当前 Insight 由哪些实验支撑？
- 最近记录了什么，接下来应该做什么？

它不替代训练框架，也不要求改变现有实验目录。Research OS 负责把分散在代码、日志、表格和笔记中的研究上下文整理成可编辑、可追溯的项目视图。

<p align="center">
  <img src="public/readme/overview.png" alt="Research OS overview" width="100%" />
</p>

### 推荐工作流

```text
定义研究问题
  → 整理 Related Work / Docs / Benchmark / Baseline
  → 录入或导入实验结果
  → 将 Insight 关联到具体实验表
  → 在 Journal 中记录 Remark 与 Todo
  → 导出上下文，继续实验或写作
```

### 面板说明

| 面板 | 用途 | 推荐用法 |
|---|---|---|
| **Overview** | 项目定位、评测任务与最佳预期 | 只保留能帮助你快速恢复上下文的三项核心信息。 |
| **Related Work** | 尚未必复现、但值得跟踪的相关工作 | 记录论文链接、核心思想、与当前项目的关系及代码状态。 |
| **Docs** | 与项目高度相关的长文档 | 保存推导、设计说明和技术笔记；正文支持 Markdown、代码块与 LaTeX。 |
| **Benchmark** | 定义数据集与评测协议 | 明确任务、输入、输出、数据划分、样本量和指标，避免错误比较。 |
| **Baseline** | 记录已比较的方法与内部变体 | 卡片只显示简要定位；完整方法原理放入 Markdown 详情。 |
| **Insight** | 保存由实验得到的研究主张 | 为每条 Insight 选择证据表格并添加 Tag，使结论可回到原始结果。 |
| **Journal** | 统一管理 Remark 与 Todo | Remark 记录观察与决策；Todo 记录下一步实验。卡片与时间轴视图可切换。 |
| **Experiment** | 管理多组实验子表 | 按协议分组；选择需要展示的表格，拖拽排版，按列排序并折叠行列。 |

### 长内容与知识卡片

Docs、Benchmark 和 Baseline 使用同一套卡片结构：`标题 + Tag + 简介 + Markdown 正文 + 可选链接`。面板保持紧凑，点击卡片后再阅读完整内容。

<p align="center">
  <img src="public/readme/knowledge-card.png" alt="Research OS knowledge card" width="92%" />
</p>

### Journal：研究记忆与下一步

Remark 与 Todo 共享统一的卡片编辑体验。首次保存时间作为记录时间；Todo 完成后可直接勾选。时间轴视图支持拖拽、缩放和复位，适合回顾研究过程。

<p align="center">
  <img src="public/readme/journal.png" alt="Research OS journal" width="100%" />
</p>

### Experiment：多表实验画布

一个项目可以包含多组独立实验表。每张表保留自己的协议、列定义、Seed、指标和记录；画布支持同时展示多表、横向或纵向排列、调整宽度、拖拽排序、逐列排序以及行列折叠。

<p align="center">
  <img src="public/readme/experiments.png" alt="Research OS experiments" width="100%" />
</p>

### 编辑、AI 与评论

- **Preview**：只读渲染 Markdown 与 LaTeX。
- **Markdown**：在原位置编辑，切回 Preview 时自动保存。
- **AI**：使用面板专属上下文生成可审阅修改，不应覆盖未要求删除的内容。
- **Comments**：框选页面文字添加评论；支持多条评论、图片粘贴与图片查看器。

<p align="center">
  <img src="public/readme/comments.png" alt="Research OS comments" width="100%" />
</p>

### 本地部署

#### 环境要求

- Node.js `>= 22.13.0`
- npm
- 可选：已登录的 Codex CLI，用于 AI 编辑与导入

#### 安装

```bash
git clone https://github.com/gintmr/ResearchOS-Public.git
cd ResearchOS-Public
npm install
```

#### 启动公开配置

```bash
npm run dev:public
```

#### 启动私人配置

```bash
npm run dev:private
```

浏览器访问 `http://localhost:3000`。两种配置使用同一套网页代码，但数据彼此隔离：

| 配置 | 实时数据库 | 上传文件 | 可同步备份 |
|---|---|---|---|
| Public | `data/public/runtime/` | `data/public/uploads/` | `data/public/state/` |
| Private | `private-data/runtime/` | `private-data/uploads/` | `private-data/state/` |

> Research OS 当前仅面向本地单用户部署。SQLite 是本地运行数据库；可同步的 state 快照用于 GitHub 备份与跨设备恢复。

The public profile restores the fictional **AuroraTrace** starter project from the versioned snapshot on its first launch. It contains no private research data. To rebuild that starter snapshot intentionally, run `npm run seed:public-demo`.

### AI 使用

`npm run dev:private` 和 `npm run dev:public` 会同时启动网页与本地 Codex bridge。也可以直接在项目目录启动终端代理：

```bash
npm run agent
```

AI 写入采用“生成提案 → 校验 → 人工确认”的方式。请勿向公开配置导入私密实验、API Key、PHI 或未脱敏医疗数据。

### 导入与导出

- **Initialization Template**：让 Codex 扫描一个研究目录并按固定 schema 输出项目 Markdown。
- **Project Context**：导出完整项目上下文，供 Codex、写作或迁移使用。
- **Experiment CSV**：导出单张实验表用于统计分析。
- **Project Backup JSON**：保存可恢复的结构化项目备份。

推荐的新项目导入流程：

1. 从 Research OS 导出 Initialization Template。
2. 将模板交给目标项目目录中的 Codex 填写。
3. 把生成的 Markdown 粘贴到 Research OS 的导入窗口。
4. 审核解析结果后创建或更新项目。

### GitHub 双仓库同步

同一个本地目录可以同步到私人仓库和经过过滤的公开仓库：

```bash
# 当前源码快照 + 私人数据备份（自动排除所有视频）
npm run sync:private

# 自动生成脱敏公开快照并推送
npm run sync:public
```

日常修改建议：

```bash
git add -A
git commit -m "Describe the change"
npm run sync:private && npm run sync:public
```

不要直接把当前工作分支推送到任一远端。`sync:private` 会从当前已跟踪文件生成无视频快照；`sync:public` 会在临时目录中执行白名单复制、私人数据剔除、隐私扫描和类型检查。

### GitHub Pages 只读 Demo

公开仓库内置 GitHub Actions，可将公开示例发布为与本地站点同 UI 的只读 Demo。编辑、AI、新建、删除、导入与评论功能会被隐藏或禁用。

1. 先运行 `npm run sync:public`。
2. 打开公开仓库 **Settings → Pages**，将 Source 设为 **GitHub Actions**。
3. 等待 `Deploy read-only demo to GitHub Pages` 工作流完成。
4. 访问 `https://gintmr.github.io/ResearchOS-Public/`。

本地验证静态 Demo：

```bash
npm run build:pages
```

### 数据与安全

- SQLite 实时数据库与上传目录默认不进入 Git。
- 私人同步提交的是当前源码与便携 state 备份的净化快照，而不是运行中的数据库文件或旧 Git 历史。
- `video/` 目录以及常见视频扩展名在两个仓库中都会被排除。
- 公开同步只包含公开白名单路径与公开示例数据。
- GitHub 私人仓库不是端到端加密保险箱；密钥、口令、PHI 与未脱敏临床数据不得提交。

---

<a id="english"></a>

## English

### Purpose

Research OS is a local-first research control center for individual AI researchers. It keeps the question, literature, methods, benchmarks, experiments, evidence, decisions, and next actions of each project in one dense workspace.

It does not replace your training stack. It turns scattered code, logs, tables, and notes into an editable and traceable research memory, so you can resume any project without reconstructing its context from scratch.

### Recommended workflow

```text
Define the research question
  → organize Related Work / Docs / Benchmarks / Baselines
  → import or enter experiment results
  → link Insights to experiment tables
  → record Remarks and Todos in Journal
  → export context for the next experiment or paper draft
```

### Panels

| Panel | Purpose | Recommended use |
|---|---|---|
| **Overview** | Positioning, evaluation tasks, and best expectation | Keep only the context needed to understand the project quickly. |
| **Related Work** | Relevant methods that may not be reproduced | Track the paper, core idea, project relationship, and code status. |
| **Docs** | Long-form project knowledge | Store derivations, design notes, Markdown, code blocks, and LaTeX. |
| **Benchmark** | Dataset and protocol definitions | Record task, input, output, split, sample count, and metric. |
| **Baseline** | Evaluated methods and internal variants | Keep cards concise and place full explanations in Markdown details. |
| **Insight** | Research claims derived from evidence | Link each claim to the experiment tables that support it. |
| **Journal** | Time-aware Remarks and Todos | Record observations, decisions, and the next executable actions. |
| **Experiment** | Multi-table experiment workspace | Group by protocol, arrange tables, sort columns, and collapse rows or columns. |

### Editing and AI

- **Preview** renders Markdown and LaTeX as read-only content.
- **Markdown** edits content in place and saves when returning to Preview.
- **AI** opens a panel-aware assistant that produces reviewable changes.
- **Comments** attach text and images to selected source text without replacing it.

### Local setup

Requirements: Node.js `>= 22.13.0`, npm, and optionally an authenticated Codex CLI.

```bash
git clone https://github.com/gintmr/ResearchOS-Public.git
cd ResearchOS-Public
npm install
npm run dev:public
```

Open `http://localhost:3000`.

Use the private profile when working with personal research data:

```bash
npm run dev:private
```

Public and private profiles share application code but use separate SQLite databases, upload directories, and portable state backups.

### AI and terminal agent

The development command starts both the web app and the local Codex bridge. For repository-level work, run:

```bash
npm run agent
```

AI changes follow a proposal, validation, and human-review flow. Never place API keys, PHI, or unpublished sensitive data in the public profile.

### Import and export

- **Initialization Template** guides Codex through a research repository.
- **Project Context** exports the complete project as Markdown.
- **Experiment CSV** exports individual result tables.
- **Project Backup JSON** provides a lossless structured backup.

### Dual-repository sync

From the same local working directory:

```bash
npm run sync:private  # current source snapshot + private backup; videos excluded
npm run sync:public   # audited, filtered public snapshot
```

For a normal code update:

```bash
git add -A
git commit -m "Describe the change"
npm run sync:private && npm run sync:public
```

Never push the canonical working branch directly to either remote. Private sync creates a video-free snapshot of the currently tracked files; public sync builds and audits a separately filtered snapshot.

### Read-only GitHub Pages demo

The public snapshot includes a GitHub Actions workflow that exports the same interface as a static, read-only demo. Editing, AI, creation, deletion, import, and comments are disabled.

1. Run `npm run sync:public`.
2. In the public repository, choose **Settings → Pages → Source: GitHub Actions**.
3. Wait for `Deploy read-only demo to GitHub Pages`.
4. Open `https://gintmr.github.io/ResearchOS-Public/`.

Run `npm run build:pages` to verify the export locally.

### Privacy model

- Runtime SQLite databases and uploads are excluded from Git.
- Private sync stores a sanitized current-source snapshot and portable state backup, without runtime databases, old Git history, or videos.
- Public sync includes only allowlisted source paths and public example data.
- A private GitHub repository is not end-to-end encrypted storage; do not commit credentials, PHI, or unredacted sensitive datasets.

---

<div align="center">
  Built for local, evidence-aware research workflows.
</div>
