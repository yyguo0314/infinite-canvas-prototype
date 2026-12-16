---
name: prototype-design
description: Build or iterate on single-file interactive HTML product prototypes with a grouped canvas, light and dark themes, Chinese and English review tools, page directory, clickable flows, visual overviews, Play previews at phone sizes and web breakpoints, guided demos, scenarios, requirements, version change highlights, product summaries, copy editing, and persistent review notes.
metadata:
  version: "0.5.0"
---

# Prototype Design（原型设计）

Deliver one high-fidelity offline HTML file with all CSS, JavaScript, fonts and images inline.
It must open in a modern browser without a build, server or external dependency.

## Existing HTML（局部读取与修改）

Infer the target from the user's words. No annotation, ID or command is needed from them.
Run `node scripts/inline-assets.mjs --view <file>` from the skill directory with the narrowest
known query. Omit the query for a page index.

- Local edits use `--screen detail` or `--element save` or both. For exported notes use
  `--notes feedback.md` and confirm scope and edits in the original export.
- Global design uses `--styles` for the palette and shared selectors. Trace a variable,
  selector, color or property with e.g. `--styles --product-ink`. Check theme overrides.
- Cross-screen changes use `--logic` for an overview or `--logic NAME` for a function,
  `state.field` or action. Check readers, writers and shared callers before editing.
- Read related original ranges together, e.g. `--lines 45,88-97,310-312`. Verify
  [static candidates](references/upgrade.md#inspect-before-editing) in affected flows.
  Reserve `--full` for the full folded view.

This read-only view never runs prototype scripts. Never write it back. Keep host code,
IDs and data outside managed blocks. Edit shared code in `assets/` and sync it at delivery.

## Choose the scope（按任务启用能力）

For new work derive titles, groups, IDs and dimensions from the brief. Create a fresh file.

```sh
node scripts/inline-assets.mjs --init prototype.html --title "Orders" --size 1440x900 --group "Sales" --screen list=Orders --screen detail=Details
```

Repeat `--group` and `--screen` in navigation order. The command builds the [starter](templates/starter.html)
with a unique ID and wired base tools. Use the printed line numbers to fill in branding,
scoped CSS, screen contents, `state`, rendering and actions. Navigate with `locate(id)`.
Call `refreshComponents()` after changing rendered markup. Never deliver empty frames.
Keep the shared toolbar, zoom bar and working features intact. Never reinitialize a revision.

- **探索稿 / 快速验证** — Include Play, Infinite Canvas, the page directory, preferences, real interactions,
  direct editing (`E`), DOM annotations (`A`) and click hints (`preview-hints`).
  Do not invent business rules, walkthroughs or visual samples to fill optional modules.
- **正式评审稿** — Add confirmed features as needed, including groups, flows, scenarios, phone
  sizes or web breakpoints, visual overview, requirements (**说明 S**), summary and walkthrough.
- **按批注改稿** — Follow the [iteration workflow](#iteration-workflow) including **本轮变更 (C)**.

## Required reading by task（分任务必读）

Read only matching sections once, using the [wiring index](references/wiring.md).

- With the generated base intact, read only the sections for features you add or change.
  Read Base when wiring the host yourself.
- For local edits, follow only the affected sections.
- For notes, read [review and export](references/wiring.md#review), [changelog](references/wiring.md#changelog)
  and [identity](references/upgrade.md#preserve-identity-and-storage).
- For upgrades or embedded screens, follow [migration and iframe handling](references/upgrade.md).
- For large gzip data or app bundles, read [archives](references/wiring.md#embedded-archives)
  and [performance checks](references/verification.md#large-prototypes).

## Product and interaction rules（产品与交互底线）

- Use real controls and one shared in-memory `state`. Wire all actions. Forms, tabs, filters,
  checkboxes, creation drawers and cross-screen selections update only dependent screens.
  Save field values on input.
- Tailor typography, palette, components, hierarchy and realistic copy to the audience. Remove `Lorem ipsum`.
  Use in-page toasts and dialogs. Never use `alert()`, `confirm()` or `prompt()`.
- Keep **one DOM tree**. Start with Play visibility in markup, showing only the selected frame
  via CSS. Switching views or sizes preserves page, scroll, dialogs, drafts and state without
  navigation or markup replacement. For large prototypes or embedded apps, follow
  [rendering guidance](references/wiring.md#large-prototypes) and measure interaction readiness.
- Fresh tabs open the starting screen in **预览 (Play)** unless overridden by a URL hash
  like `#view=canvas&page=home`.
  Reloading the same link restores view, page and Canvas pan/zoom. Fall back to normal
  startup if storage or a page is missing.
- Keep one toolbar row in both views. Place brand, **目录 (Pages)** and **无限画布 / 预览**
  on the left, **编辑 E**, **批注 A**, **更多工具** and **设置** on the right. Put secondary
  actions in More tools. Settings stays separate and visible. Start with menus, drawers,
  inspection modes and guide closed.
- Use uppercase `<kbd>` hints for `E`, `A`, `S` and `C`. Hide inline key hints on phones.
  Keep the note input and Save button above the software keyboard. Respect typing and IME.

### Canvas Camera and Scrolling

In Canvas use the [camera](references/wiring.md#camera) for the dot grid, empty-space pan
and cursor-centered zoom through Fit up to 150%. Navigate pages and groups via the top
directory. Keep **− / percentage / +** and **全览 (Fit)** at bottom left. Click the percentage
to reset to 100%. Fit clears flow filters and includes all sections and the visual overview.

In Play keep **目录** visible with static group headings. Select pages in place and sync the
bottom picker and previous/next buttons. Keep optional scenarios beside it, **预览尺寸** and
**流程导览** in More tools. Hide zoom, connectors and overview. Clicks on static content or
margins briefly hint only visible, enabled controls on the current screen or topmost dialog.
Preserve product and review clicks.

### Theme and Language（主题和语言）

Follow ADR 0001 for [preferences and toolbar wiring](references/wiring.md#preferences).
Theme and language independently follow the system by default and persist per prototype
when storage is available. Switch Light/Dark and 简体中文/English in place in **tool UI only**.
Localize generic summary and history headings. Preserve product screens, palettes, samples,
authored copy, page and flow names, rules, guide text, edits and user annotations verbatim.
Never translate or rewrite AI export field names, selectors, IDs or original feedback.

## Review and identity（审阅与定位）

- Assign a unique, stable `data-prototype-id` on `<html>` and `data-screen-id` on each screen.
  Mark major controls with `data-proto-el` and `data-selector`. Targets must be unique within
  a screen. Keep `data-editable` stable on text-only labels across renders and scenarios.
- Editing, annotation, records, requirements, changes and walkthrough are mutually exclusive.
  Use `prototype:review-activate` to clear conflicting modes and highlights. Picking elements
  for editing, annotation, requirements or changes must never trigger product actions.
- Journal edits, replay them after rendering, and retain before/after values. Keep history
  local to the reviewer. AI export contains only notes awaiting work and direct text edits.
  Full history remains separately previewable and copyable.

## Iteration Workflow

1. Match screen, selector and element in the original HTML. Link by the creation event's
   `Note ID`. Display numbers are reading aids. Apply older feedback without IDs but leave it unlinked.
2. Apply only scoped feedback and direct edits. Check before/after values against the source
   to skip already applied or superseded edits. Preserve the prototype ID, file path, storage
   origin, browser-local review history and identifiers of surviving screens and controls.
3. Record actual changes below. Never write a reviewer verdict.
4. Sync and verify the exact file. Exercise changed controls in Play. In the original browser
   check that linked open notes await verification, untouched open notes remain in the AI
   export and old history still opens. Briefly report the result for each addressed note.

### Wire the Changelog into the HTML（接入本轮变更）

Mount [changelog](references/wiring.md#changelog) after review. Set a new prototype `version`.
Give each change a kind, summary, reason and only the exact `noteIds` addressed. Keep original
screen and target IDs for removals. Include the release in any product summary, excluding
personal feedback and internal IDs.

## Delivery（交付）

Use [inline-assets.mjs](scripts/inline-assets.mjs) on the **exact delivery file**. Both commands must exit 0.

```sh
node scripts/inline-assets.mjs <file>
node scripts/inline-assets.mjs --check --require-core <file>
```

Require one CSS/JS pair each for preferences, camera and review and for every other selected
UI component. The optional archive reader uses JS only. Never duplicate an asset.
Complete the [browser checks](references/verification.md)
for the selected scope. Report failures and unverified behavior separately.
