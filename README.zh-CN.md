<p align="center">
  <img src="assets/icon.svg" width="64" height="64" alt="prototype-design">
</p>

<h1 align="center">prototype-design</h1>

<p align="center">
  用这个 Agent Skill 在单个 HTML 文件中创建和迭代交互式产品原型，方便产品与研发一起核对页面流转、场景状态、业务规则与版本变更。
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="https://yyguo0314.github.io/prototype-design-site/">官网</a> · <a href="https://yyguo0314.github.io/prototype-design-site/#demo">在线体验</a> · <a href="#安装与更新">安装与更新</a>
</p>

[![在旅行 App 中收藏目的地，给收藏按钮添加批注，再验证改稿后的按钮仍能收藏](docs/usage.webp)](docs/usage.mp4)

<p align="center">
  <a href="docs/usage.mp4">观看完整演示（48 秒，MP4）</a> · 从 0:23 开始看如何给按钮添加批注，并让 AI 按批注改稿。
</p>

---

## 核心理念

- **单文件零构建** — 每份原型都是独立的 `.html` 文件，直接用现代浏览器打开即可，无需启动服务。
- **产品评审与设计交付** — 在同一份原型里核对视觉基调、页面流转、边界情况、业务规则与版本差异。
- **减少 Token 消耗** — 复用 [`assets/`](assets/) 中的组件，用零依赖 Node.js 脚本同步，避免每次迭代重复生成相同代码。

## 核心能力

新标签页默认打开交互预览，也可以通过链接指定起始视图和页面。**在同一标签页刷新**会回到上次的视图和页面，使用无限画布时还会恢复缩放比例和位置。恢复功能需要浏览器允许会话存储。

顶部左侧是**目录**和**无限画布 / 预览**切换，右侧是**编辑、批注、更多工具和设置**。点 **⋯** 查看批注记录、说明和变更，预览时还可以在这里切换尺寸或开始流程导览。

- **无限画布** — 点左下角的百分比恢复到 100%，点**全览**查看所有页面，还可以继续缩小。低于 29% 时，在页面上滚动也能缩放画布。放大到 29% 及以上后，滚轮恢复页内滚动，按住 Ctrl 或 ⌘ 滚动仍可缩放。
- **页面目录** — 两种视图都可以打开**目录**。预览时，选中页面会直接切换预览内容，底部选页框同步更新。画布中，点击页面可单独定位，点击分组会自动缩放居中并淡化无关连线。点**全览**清除筛选并查看所有页面。点击连线或标签可高亮两端。
- **主题和语言** — 在画布或预览右上角打开设置，选择明亮、暗黑或跟随系统，以及简体中文、English 或跟随系统。两项默认跟随系统，分别记住选择。系统语言按浏览器偏好顺序匹配中文和英文，无匹配时使用英文。原型设计、作者文案和批注保持原样。
- **单屏交互预览（Play）** — 同一次打开期间，往返画布和预览会保留当前页面、滚动位置、表单和业务状态。切换预览尺寸可核对不同机型或网页断点下的文字折行与按钮间距。点击静态区域可高亮可操作控件。
- **预览导航** — 在预览底部用上一页、下一页或下拉框切换页面。旁边的场景下拉框可切换**默认**、**无内容**、**加载中**、**异常**或自定义场景。异常时可重试。
- **互斥的审阅模式**
  - **编辑（`E`）** — 就地修改文案，改动记入历史，页面重新渲染时自动回放。
  - **批注（`A`）** — 点选元素写下意见。仅在批注或查看批注记录时显示批注角标。**复制给 AI** 会导出待处理批注的固定 ID、定位信息、意见原文和文案编辑记录。
  - **说明（`S`）** — 在页面元素上标注业务规则与边界条件。在抽屉底部预览或复制 Markdown 格式的**产品摘要**，用于需求文档或评审纪要。
  - **变更（`C`）** — 查看本轮改动与原因。页面可见的新增和调整项会显示青绿色数字角标，编号与抽屉列表一致。已移除项仅保留在列表中。向产品摘要传入同一份版本数据即可附上变更记录。

### 按批注改稿与复验

1. 在**批注记录**中复制 Markdown 给 AI，指定本轮要改的意见。AI 在新版原型的变更项中用 `noteIds` 引用实际处理的批注。[接入示例](SKILL.md#wire-the-changelog-into-the-html接入本轮变更)
2. 用同一浏览器重新打开原文件。展开**待复验**的批注，查看改动和原因。点击**定位改动**可操作对应控件，已移除项可直接查看原因。修改或删除意见时，点该条批注的**更多**。
3. 回到批注记录逐条选择**通过**或**未通过**。通过后批注标为已解决，未通过会回到待处理。**历史**保留各轮改动与复验结果。

批注和编辑历史保存在浏览器本地。请沿用同一浏览器配置、文件路径和原型 ID。直接分享 HTML 时，接收方可见原型变更和引用 ID，个人批注原文与复验记录留在本机。直接打开本地文件（`file://`）时，不同浏览器的存储策略可能不同。

## 安装与更新

[在官网选择助手](https://yyguo0314.github.io/prototype-design-site/#install) · [下载最新版 ZIP](https://github.com/yyguo0314/prototype-design/releases/latest/download/prototype-design.zip) · [历史版本](https://github.com/yyguo0314/prototype-design/releases)

### 方式一 · 安装最新正式版（推荐）

使用 Node.js 22.20.0 或更高版本。以 Codex 全局安装为例，首次安装、从解压目录迁移和后续更新都运行同一条命令。

```sh
npx skills@latest add https://github.com/yyguo0314/prototype-design/releases/latest/download/prototype-design.zip -g -a codex --copy
```

使用 Claude Code 或 Cursor 时，将 `codex` 换成 `claude-code` 或 `cursor`。项目级安装和更新都要进入项目目录并去掉 `-g`。更新后新开对话即可使用。已有 HTML 中的组件需在下次迭代时单独同步。

如果安装过旧名称的技能，请先备份本地修改。安装 `prototype-design` 并确认助手能识别后，停用旧入口，避免重复。

查看安装目录中 `SKILL.md` 的 `metadata.version` 即可确认版本。回退时，将命令里的地址换成历史版本对应的 ZIP 附件链接。再次运行上面的命令即可恢复跟踪最新版。

### 方式二 · 用 Git 跟踪开发分支

按助手选择一个目录克隆仓库，后续在克隆目录中执行 `git pull --ff-only` 更新。

```sh
# Codex 及使用共享技能目录的 Agent
git clone https://github.com/yyguo0314/prototype-design.git ~/.agents/skills/prototype-design

# Claude Code
git clone https://github.com/yyguo0314/prototype-design.git ~/.claude/skills/prototype-design

# Codex 兼容路径
git clone https://github.com/yyguo0314/prototype-design.git ~/.codex/skills/prototype-design
```

## 单文件内嵌与迭代

直接用自然语言描述产品或改动即可。AI 会按需求选择页面、分组和查询范围，无需先写批注。也可以手动运行以下命令。

```sh
node scripts/inline-assets.mjs --init prototype.html --title 订单管理 --size 1440x900 --group 销售 --screen list=订单列表 --screen detail=订单详情
node scripts/inline-assets.mjs --check --require-core prototype.html
```

`--init` 只创建新文件，自动分配独立 ID，接好工具栏、评审工具和页面导航。按提示的源码位置补齐产品样式、页面内容、状态和交互。可按顺序多次指定 `--group` 和 `--screen`。原来的[双页面示例](templates/starter.html)仍可通过 `templates/starter.html --out example.html` 展开。内嵌大型 gzip 数据时，可按需接入[后台解压组件](references/wiring.md#embedded-archives)。

### 局部读取原型

在技能目录中按需选择一条[只读查询](references/upgrade.md#inspect-before-editing)。单独使用 `--view` 可查看页面 ID 和源码行号。已知目标时直接查页面、控件或批注即可。

```sh
node scripts/inline-assets.mjs --view prototype.html
node scripts/inline-assets.mjs --view prototype.html --screen detail
node scripts/inline-assets.mjs --view prototype.html --element title
node scripts/inline-assets.mjs --view prototype.html --screen detail --element title
node scripts/inline-assets.mjs --view prototype.html --styles --product-ink
node scripts/inline-assets.mjs --view prototype.html --logic state.screen
node scripts/inline-assets.mjs --view prototype.html --lines 45,88-97,310
node scripts/inline-assets.mjs --view prototype.html --notes feedback.md
```

单独使用 `--styles` 或 `--logic` 可查看概览。[全局改样式或跨页面重构](references/upgrade.md#global-design-and-business-changes)时，先定位共享规则或调用关系，再一次读取多段源码。动态引用还需在浏览器中核对。

将「复制给 AI」导出的 Markdown 保存为 `feedback.md`。`--notes` 仅定位代码，修改前请核对反馈原文。遇到同名控件或动态生成的标识，可按查询结果中的原始行号补读，例如 `--lines 1048-1056` 或 `--lines 1054`。加 `--full` 可查看旧版的完整折叠视图。请勿用查询结果覆盖原文件。

### 同步内嵌资源

[`scripts/inline-assets.mjs`](scripts/inline-assets.mjs) 仅使用 Node.js 内置模块，无需 `npm install`。脚本只将 [`assets/`](assets/) 中的代码同步到带有成对 `@inline` / `@end-inline` 标记的块中。已有内嵌代码需先用这两个标记成对包裹。业务逻辑、稳定标识和内嵌图片应放在标记块外。

新建原型时，在独立的 `<style>` 或 `<script>` 标签中逐行放置占位符。首次运行会展开空占位符，并自动补齐匹配的 `@end-inline` 结束标记。

```html
<script>
// @inline:assets/preferences.js
</script>
<style>
/* @inline:assets/preferences.css */
/* @inline:assets/camera.css */
/* @inline:assets/canvas-nav.css */
/* @inline:assets/flows.css */
/* @inline:assets/viewport-switcher.css */
/* @inline:assets/review.css */
/* @inline:assets/specs.css */
/* @inline:assets/changelog.css */
</style>
<script>
// @inline:assets/camera.js
// @inline:assets/canvas-nav.js
// @inline:assets/flows.js
// @inline:assets/viewport-switcher.js
// @inline:assets/review.js
// @inline:assets/specs.js
// @inline:assets/changelog.js
</script>
```

将偏好脚本放在页面头部，其余组件脚本放在原型内容之后。[升级已有原型](references/upgrade.md#replace-obsolete-host-controls)时，对照[模板](templates/starter.html)调整顶栏和缩放栏，再按[工具栏接入说明](references/wiring.md#preferences)绑定操作。同步脚本只更新标记内的资源，保留原有页面和业务逻辑。

将 `prototype.html` 换成你的原型文件路径。按需选择一种同步方式，再对要交付的文件执行 `--check`。校验只读，组件不同步或标记异常时返回非零退出码。

```sh
# 原地同步并校验源文件
node scripts/inline-assets.mjs prototype.html
node scripts/inline-assets.mjs --check prototype.html

# 或另存并校验新文件，保留源文件不变
node scripts/inline-assets.mjs prototype.html --out review.html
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
| `Esc` | 先关闭更多工具或设置菜单，再取消当前草稿。无草稿时关闭当前抽屉、审阅模式、页面目录或流程导览，焦点回到对应按钮。 |

## 准备发版

在 [SKILL.md](SKILL.md) 中将 `metadata.version` 设为 `X.Y.Z`。修复问题递增补丁版本，新增兼容功能递增次版本，不兼容变更递增主版本。使用 Node.js、`zip`、`unzip` 和 `diff` 在本地打包并校验安装包内容和组件内嵌功能。

```sh
sh scripts/package-skill.sh
sh scripts/package-skill.sh --check
```

对比上一个正式版和待发布提交，将用户可感知的变化整理到同一份 Markdown 文件中。依次使用 `## 简体中文` 和 `## English` 两个标题，两段说明覆盖相同的变更，段内小标题从 `###` 开始。[官网更新日志](https://yyguo0314.github.io/prototype-design-site/#changelog) 只展示当前语言对应的内容。

将说明保存为 `release-notes.md`。在待发布提交上，将 `VERSION` 设为 `metadata.version` 的值（不带 `v`），再创建附注标签。加上 `--cleanup=verbatim` 可防止 Git 把 Markdown 标题当作注释删除。

```sh
git tag -a "v${VERSION:?}" --cleanup=verbatim -F release-notes.md
```

[发版工作流](.github/workflows/release.yml) 在 `main` 分支变更或手动运行时执行校验。推送新标签后，工作流使用标签附注作为发布说明，将对应提交打包为 `prototype-design.zip`，供官网和命令行共用。给已有版本补译时，直接编辑该版本的 GitHub Release 正文即可。

## 目录结构

```text
.
├── SKILL.md                  # Skill 规范、核心架构与组件接入指南
├── README.md                 # 英文说明文档（默认）
├── README.zh-CN.md           # 简体中文说明文档
├── references/               # 组件接入、迁移及验证指南
├── templates/starter.html    # 预览和画布的双页面示例
├── scripts/
│   ├── package-skill.sh      # 构建并校验发布用 ZIP
│   ├── inline-assets.mjs     # 创建、查询、内嵌和校验单文件原型
│   ├── init.mjs              # 按指定页面和分组生成原型骨架
│   ├── style-view.mjs        # 定位共享样式和变量引用
│   └── logic-view.mjs        # 追踪状态、操作和函数调用
├── assets/                   # 可直接内嵌的零依赖 CSS/JS 组件
│   ├── icon.svg              # Skill 图标
│   ├── archive.js            # 可选的 gzip 后台解压与本地回退
│   ├── preferences.{js,css} # 工具栏、主题与语言设置
│   ├── camera.{js,css}       # 画布缩放、平移与滚动位置保留
│   ├── canvas-nav.{js,css}   # 画布分组与页面目录
│   ├── flows.{js,css}        # 双向流程连线与端点定位
│   ├── style-overview.{js,css} # 可折叠视觉概览卡
│   ├── preview-hints.{js,css}  # Play 静态点击可操作提示
│   ├── viewport-switcher.{js,css} # Play 多机型与网页断点尺寸预览
│   ├── walkthrough.{js,css}  # Play 流程导览条
│   ├── review.{js,css}       # 文案直编（E）与持久化 DOM 批注（A）
│   ├── specs.{js,css}        # 需求说明（S）与产品摘要导出
│   └── changelog.{js,css}    # 本轮变更高亮（C）
└── docs/                     # 使用视频、动态预览和决策记录
```

完整的编写与组件接入规范请阅读 [`SKILL.md`](SKILL.md)。
