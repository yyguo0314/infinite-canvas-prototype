<p align="center">
  <img src="assets/icon.svg" width="64" height="64" alt="infinite-canvas-prototype">
</p>

<h1 align="center">infinite-canvas-prototype</h1>

<p align="center">
  用这个 Agent Skill 在单个 HTML 文件中创建和迭代交互式产品原型，方便产品与研发一起核对页面流转、场景状态、业务规则与版本变更。
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

---

## 核心理念

- **单文件零构建** — 每份原型都是独立的 `.html` 文件，直接用现代浏览器打开即可，无需启动服务。
- **产品评审与设计交付** — 在同一份原型里核对视觉基调、页面流转、边界情况、业务规则与版本差异。
- **减少 Token 消耗** — 复用 [`assets/`](assets/) 中的组件，用零依赖 Node.js 脚本同步，避免每次迭代重复生成相同代码。

## 核心能力

- **无限画布** — 在点阵画布上平移缩放，通过悬浮的**页面目录**浏览分组页面，按需折叠**视觉概览卡**。用**流程筛选**聚焦一条业务线，其他连线原位淡化。点击连线或标签即可定位并高亮两端。
- **单屏交互预览（Play）** — 所有屏幕共享内存状态。切换**预览尺寸**，核对不同机型或网页断点下的文字折行与按钮间距。内容按所选尺寸重新排版，再等比缩放到可用区域，画布屏幕和连线保持原位。点击静态区域可高亮可操作控件，也可开启**流程导览**。
- **多场景状态切换** — 可切换**正常态**、**空态**、**加载态**和支持重试的**错误态**，也可按业务扩展场景。
- **互斥的审阅模式**
  - **编辑（`E`）** — 就地修改文案，改动记入历史，页面重新渲染时自动回放。
  - **批注（`A`）** — 点选 DOM 元素添加批注，保留修改、解决与删除历史，支持导出 Markdown 交给 AI 继续改稿。
  - **说明（`S`）** — 在页面元素上标注业务规则与边界条件。在抽屉底部预览或复制 Markdown 格式的**产品摘要**，用于需求文档或评审纪要。
  - **变更（`C`）** — 查看本轮改动与原因。页面可见的新增和调整项会显示 `Δ` 角标，已移除项仅保留在抽屉列表中。向产品摘要传入同一份版本数据即可附上变更记录。

## 立即体验示例

下载 [`yiyue-prototype.html`](yiyue-prototype.html) 后用现代浏览器直接打开即可，零依赖。在**画布**中体验页面分组、目录定位和视觉概览。

在左下角的缩放控件旁选择**前往我的**或**返回推荐**，点击对应的连线或标签定位两端，再选**全部**恢复双向显示。

进入**交互预览**，在**小屏 375 × 812**、**标准 390 × 844**（默认）和**大屏 430 × 932** 之间切换。打开一篇文章，对比各档尺寸下的标题排版和操作按钮。还可以体验五步流程导览和错误态重试，用 `E`、`A`、`S`、`C` 试用四种审阅模式。

批注与编辑历史保存在当前浏览器的本地存储中。直接分享 HTML 文件不会携带个人批注，如需分享反馈请导出 Markdown。直接打开本地文件（`file://`）时，不同浏览器的存储策略可能不同。

## 安装方式

[下载最新版 ZIP](https://github.com/yyguo0314/infinite-canvas-prototype/releases/latest/download/infinite-canvas-prototype.zip)

### 方式一 · 使用 Skills CLI（推荐）

需要 Node.js（建议 22.20+）。默认安装到当前项目，加 `-g` 可全局安装。

```sh
npx skills add yyguo0314/infinite-canvas-prototype
```

### 方式二 · 手动 `git clone`

手动安装只需 Git。根据使用的 Agent 选择一个技能目录。

```sh
# Codex 及使用共享技能目录的 Agent
git clone https://github.com/yyguo0314/infinite-canvas-prototype.git ~/.agents/skills/infinite-canvas-prototype

# Claude Code
git clone https://github.com/yyguo0314/infinite-canvas-prototype.git ~/.claude/skills/infinite-canvas-prototype

# Codex 兼容路径
git clone https://github.com/yyguo0314/infinite-canvas-prototype.git ~/.codex/skills/infinite-canvas-prototype
```

## 单文件内嵌与迭代

[`scripts/inline-assets.mjs`](scripts/inline-assets.mjs) 仅使用 Node.js 内置模块，无需 `npm install`。脚本只将 [`assets/`](assets/) 中的代码同步到带有成对 `@inline` / `@end-inline` 标记的块中。已有内嵌代码需先用这两个标记成对包裹。业务逻辑、稳定标识和内嵌图片应放在标记块外。

新建原型时，在独立的 `<style>` 或 `<script>` 标签中逐行放置占位符。首次运行会展开空占位符，并自动补齐匹配的 `@end-inline` 结束标记。

```html
<style>
/* @inline:assets/flows.css */
/* @inline:assets/viewport-switcher.css */
/* @inline:assets/review.css */
/* @inline:assets/specs.css */
/* @inline:assets/changelog.css */
</style>
<script>
// @inline:assets/flows.js
// @inline:assets/viewport-switcher.js
// @inline:assets/review.js
// @inline:assets/specs.js
// @inline:assets/changelog.js
</script>
```

按需选择一种同步方式，再对要交付的文件执行 `--check`。校验只读，组件不同步或标记异常时返回非零退出码。

```sh
# 原地同步并校验源文件
node scripts/inline-assets.mjs yiyue-prototype.html
node scripts/inline-assets.mjs --check yiyue-prototype.html

# 或另存并校验新文件，保留源文件不变
node scripts/inline-assets.mjs yiyue-prototype.html --out review.html
node scripts/inline-assets.mjs --check review.html
```

## 常用快捷键

| 快捷键 | 功能说明 |
| :--- | :--- |
| `E` | 切换就地文案 **编辑** 模式 |
| `A` | 切换持久化 DOM **批注** 模式 |
| `S` | 切换 **需求说明** 模式与产品摘要抽屉 |
| `C` | 切换 **本轮变更** 高亮模式（不拦截 `Cmd+C` / `Ctrl+C` 复制） |
| `←` / `→` | Play 流程导览开启时切换上一步 / 下一步 |
| `Esc` | 优先取消当前文案或批注草稿。无草稿时关闭当前抽屉、审阅模式、页面目录或流程导览，焦点回到对应按钮。 |

## 目录结构

```text
.
├── SKILL.md                  # Skill 规范、核心架构与组件接入指南
├── README.md                 # 英文说明文档（默认）
├── README.zh-CN.md           # 简体中文说明文档
├── scripts/
│   └── inline-assets.mjs     # 零依赖单文件资产内嵌与校验脚本
├── assets/                   # 可直接内嵌的零依赖 CSS/JS 组件
│   ├── icon.svg              # Skill 图标
│   ├── canvas-nav.{js,css}   # 画布分组与页面目录
│   ├── flows.{js,css}        # 双向流程连线与端点定位
│   ├── style-overview.{js,css} # 可折叠视觉概览卡
│   ├── preview-hints.{js,css}  # Play 静态点击可操作提示
│   ├── viewport-switcher.{js,css} # Play 多机型与网页断点尺寸预览
│   ├── walkthrough.{js,css}  # Play 流程导览条
│   ├── review.{js,css}       # 文案直编（E）与持久化 DOM 批注（A）
│   ├── specs.{js,css}        # 需求说明（S）与产品摘要导出
│   └── changelog.{js,css}    # 本轮变更高亮（C）
└── yiyue-prototype.html      # 完整的单文件交互示例原型
```

完整的编写与组件接入规范请阅读 [`SKILL.md`](SKILL.md)。
