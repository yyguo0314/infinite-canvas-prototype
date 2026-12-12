<img src="assets/icon.svg" width="64" height="64" alt="">

# infinite-canvas-prototype

生成可直接在浏览器打开的单文件 HTML 产品原型。无限画布支持分组、折叠视觉概览和双向流程定位，页面目录可在画布中定位或在 Play 中切屏。Play 提供自由交互和可选的流程导览，场景栏支持正常、空态、加载和可重试的错误态。

工具栏按顺序提供 **编辑 <kbd>E</kbd>**、**批注 <kbd>A</kbd>**、**说明 <kbd>S</kbd>**、**变更 <kbd>C</kbd>** 和 **批注记录**。这些模式与 Play 流程导览互斥。窄屏可横滑工具栏。

## 版本变更高亮

打开[意阅示例](yiyue-prototype.html)，按 **C** 查看本轮改动和原因。可按新增、调整、移除筛选。点击条目或 Δ 角标即可在画布或预览中定位。已移除或当前场景不可见的内容仍保留在抽屉中。按 Escape 关闭并恢复焦点。输入文字、中文组词和使用 Cmd+C 或 Ctrl+C 时不会触发变更模式。

接入时，在评审组件之后调用 `PrototypeChangelog.mount({ version, updatedAt, items, locate, onToggle })`，复用页面定位能力。日期和布局回调可选。将同一份版本数据传给 `summary.changelog`，**说明 S** 的产品摘要就会在页面、流程、场景、业务规则和演示路径后追加「本轮变更记录」。摘要可预览和复制，适合粘贴到需求文档或评审纪要。

## 生成与迭代单文件

用 Node.js 运行[内嵌脚本](scripts/inline-assets.mjs)，无需安装依赖。首次在独立的样式和脚本标签内逐行放置占位符，例如 `/* @inline:assets/changelog.css */` 和 `// @inline:assets/changelog.js`。脚本自动补齐结束标记。已有内嵌内容需先用同路径的 `@inline` 和 `@end-inline` 成对包住。

```sh
# 原地同步
node scripts/inline-assets.mjs yiyue-prototype.html
# 或另存为独立副本，保留源文件
node scripts/inline-assets.mjs yiyue-prototype.html --out review.html
# 交付前只读检查实际交付的文件
node scripts/inline-assets.mjs --check review.html
```

迭代时修改 [assets](assets/) 中的组件并重新同步，保留原型里的业务数据、稳定标识和图片。检查发现不同步或标记异常会返回非零退出码。通过后可直接用浏览器打开 HTML。

[接入与验收规范](SKILL.md)
