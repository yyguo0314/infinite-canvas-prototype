---
name: prototype-design
description: Build or iterate on single-file interactive HTML product prototypes with a grouped canvas, light and dark themes, Chinese and English review tools, page directory, clickable flows, visual overviews, Play previews at phone sizes and web breakpoints, guided demos, scenarios, requirements, version change highlights, product summaries, copy editing, and persistent review notes.
metadata:
  version: "0.3.1"
---

# Prototype Design（原型设计）

Deliver one high-fidelity, self-contained `.html` file that opens offline in a modern browser.
Inline all CSS, JavaScript, images and fonts. Require no build step, server or external dependency.

For a new prototype, start with [starter.html](templates/starter.html). Run
`node scripts/inline-assets.mjs templates/starter.html --out prototype.html` with a new output
path, set a unique `data-prototype-id` and replace the sample branding, screens and interactions.
Keep the template's header and Canvas zoom bar intact. Use the shared tool styles and scope
product styling to the screens and visual samples.

## Choose the scope（按任务启用能力）

Use the same bundled components for all scopes. Keep working features when iterating.

- **探索稿 / 快速验证** — Include Play, Infinite Canvas, the page directory, preferences, real interactions,
  direct editing (`E`), DOM annotations (`A`) and click hints (`preview-hints`).
  Do not invent business rules, walkthroughs or visual samples to fill optional modules.
- **正式评审稿** — Add only relevant capabilities from the confirmed product design.
  These can include grouped pages, flow connectors, scenarios, phone sizes
  or web breakpoints, visual overview, requirements (**说明 S**), product summary and walkthrough.
- **按批注改稿** — Preserve `data-prototype-id`, the original file path, surviving control IDs and review history.
  Add or update **本轮变更 (C)** with a new prototype version and exact `noteIds`.
  Leave verification verdicts to the reviewer. Follow the [iteration workflow](#iteration-workflow).

## Required reading by task（分任务必读）

Read the indicated sections before their task. Combine rows when tasks overlap.

| Task | Required reference |
| --- | --- |
| Inspect or modify existing HTML | Run `--view` first, then read [local editing](references/upgrade.md#inspect-before-editing) |
| Generate or wire a prototype | [Inline order and events](references/wiring.md#inline-assets), [preferences](references/wiring.md#preferences), [camera](references/wiring.md#camera), [directory](references/wiring.md#canvas-directory), [hints](references/wiring.md#preview-hints) and [review](references/wiring.md#review) |
| Add Canvas features | Relevant [flows](references/wiring.md#flows) and [visual overview](references/wiring.md#style-overview) sections |
| Add Play features | Relevant [scenarios](references/wiring.md#scenarios), [sizes](references/wiring.md#viewport-switcher) and [walkthrough](references/wiring.md#walkthrough) sections |
| Load large embedded gzip data or app bundles | [Optional archive reader](references/wiring.md#embedded-archives) and [performance checks](references/verification.md#large-prototypes) |
| Add rules or a summary | [Requirements and summary](references/wiring.md#requirements) |
| Apply exported notes | [Review and AI export](references/wiring.md#review), [changelog](references/wiring.md#changelog) and [identity](references/upgrade.md#preserve-identity-and-storage) |
| Upgrade legacy HTML or embed screens | [Migration guide](references/upgrade.md) including [iframe handling](references/upgrade.md#embedded-screens), plus affected [wiring](references/wiring.md) sections |
| Deliver any HTML | [Verification checklist](references/verification.md) for shared and enabled features |

## Existing HTML（局部读取与修改）

**Before viewing or changing an existing prototype**, first run the read-only compact view.
Run commands from the skill directory, substituting the actual file path.

```sh
node scripts/inline-assets.mjs --view <file> [--lines N|START-END]
```

Omit the optional range for an overview. Narrow to the original line numbers for local edits.
Skip folded `@inline` assets and large payloads. Never write the compact view back to the file.
Keep host code, stable IDs and embedded data outside managed blocks. Edit shared components
in `assets/` and sync them through [inline-assets.mjs](scripts/inline-assets.mjs).

## Product and interaction rules（产品与交互底线）

- Use real HTML controls backed by one shared in-memory `state`. Static mockups do not qualify.
  Forms, tabs, filters, checkboxes, creation drawers and cross-screen selections must update
  state and re-render dependent screens in sync. Save field values on input.
- Choose typography, palette, component style and hierarchy for the product and its audience.
  Use realistic domain copy, remove `Lorem ipsum` and wire every actionable button.
  Use in-page toasts and dialogs. Never use browser-native `alert()`, `confirm()` or `prompt()`.
- Use **one DOM tree** for both views. In Play, show only the selected frame using CSS.
  Switching views or sizes preserves page, scroll offsets, dialogs, drafts and product state.
  Do not navigate, replace screen markup or reset data to switch views.
- Start with Play visibility in the markup so hidden screens need no initial layout.
  Update only affected screens. For large prototypes or embedded apps, follow the
  [rendering guidance](references/wiring.md#large-prototypes) and measure actual interaction readiness.
- A fresh tab starts in **预览 (Play)** on the starting screen unless the URL hash specifies
  a destination such as `#view=canvas&page=home`. On reload restore view, page and Canvas
  pan and zoom for the same link. Fall back to normal startup if storage or a page is missing.
- Keep the toolbar on **one line** in both views. Group the brand, **目录 (Pages)** and the
  **无限画布 / 预览** switch on the left. Keep **编辑 E**, **批注 A**, **更多工具** and **设置**
  on the right. Put secondary actions in More tools. Keep Settings separate and always visible.
  Start with all menus, drawers, inspection modes and the guide closed.
- Use uppercase `<kbd>` hints for `E`, `A`, `S` and `C`. Hide inline key hints on phones.
  Keep the note input and Save button above the software keyboard. Respect typing and IME.

### Canvas Camera and Scrolling

Use the [camera component](references/wiring.md#camera) for the dot grid, empty-space pan
and cursor-centered zoom through Fit up to 150%. In Canvas use the top directory for page
and group navigation. Keep **− / percentage / +** and **全览 (Fit)** at bottom left. Clicking
the percentage resets zoom to 100%. Fit clears flow filters and includes all sections and the visual overview.

In Play keep **目录** visible. Selecting a page stays in Play and updates the bottom page picker
and previous/next buttons. Group headings are labels only. Hide Canvas zoom, connectors and
overview. Keep the optional scenario select beside the picker. Keep **预览尺寸 (Viewport size)** and
**流程导览** in More tools. Clicking static content or the margin briefly hints only visible,
enabled controls on the current screen or topmost dialog. Preserve product and review clicks.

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

1. Start with `--view`. Respect the requested subset. Match screen, selector and element in
   the original HTML. Display numbers are reading aids. Use the exported creation-event
   `Note ID` for linking. Apply older feedback without an ID and leave it unlinked.
2. Apply only scoped feedback and direct edits. Check before/after values against the source
   to skip already applied or superseded edits. Preserve the prototype ID, file path, storage
   origin, browser-local review history and identifiers of surviving screens and controls.
3. Record the actual changes using the [changelog](#wire-the-changelog-into-the-html接入本轮变更).
   Never write a reviewer verdict. Keep untouched notes out of `noteIds`.
4. Sync and verify the exact file. Exercise changed controls in Play. In the original browser
   check that linked open notes await verification, untouched open notes remain in the AI
   export and old history still opens. Briefly report the result for each addressed note.

### Wire the Changelog into the HTML（接入本轮变更）

Mount [changelog](references/wiring.md#changelog) after review. Give this round a new prototype
`version` and each change a kind, summary, reason and the exact `noteIds` it addresses.
Omit unrelated IDs. Keep original screen and target IDs for removals. Share this release
with the product summary if present. Keep personal feedback and internal IDs out of it.

## Delivery（交付）

Sync and check the **exact file** being delivered. Both commands must exit 0.

```sh
node scripts/inline-assets.mjs <file>
node scripts/inline-assets.mjs --check --require-core <file>
```

Require one CSS/JS pair each for preferences, camera and review and for every other selected
UI component. The optional archive reader uses JS only. Never duplicate an asset.
Complete the [browser checks](references/verification.md)
for the selected scope. Report failures and unverified behavior separately.
