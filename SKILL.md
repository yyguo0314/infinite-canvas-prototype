---
name: infinite-canvas-prototype
description: Build or iterate on single-file interactive HTML product prototypes with a pan-and-zoom canvas, clickable multi-screen flows, scenario switching, in-place copy editing, and persistent DOM annotation history.
---

# Infinite Canvas Interactive Prototype Skill（无限画布交互原型技能）

Build high-fidelity, runnable product prototypes in a single self-contained `.html` file (zero build step, opens directly in a modern browser) so product flows, live interactions, edge states, and DOM-level review annotations all live in one place.

---

## 1. Core Architecture（核心架构约定）

Every generated prototype MUST include these 5 layers in a single `.html` file (using Tailwind CSS CDN + Lucide Icons CDN, vanilla JS state, zero external build dependencies):

1. **Infinite Canvas Viewport（无限画布层）**
   - Dot-grid background (`radial-gradient`), smooth mouse-drag panning on empty space, cursor-centered wheel zooming (`35%`–`150%`), and bottom-left zoom controls (`-` / `%` / `+` / `适配全览 Fit`).
   - Lay out all core screens side-by-side (`x` spaced ~100px apart) on a transformable `#canvas-stage`.
   - Keep overview arrows in the space between cards, with separate tracks for reciprocal navigation. A click on the line or trigger label brings the actual navigation control and destination element into view and highlights them together. Highlight the corresponding line when the user triggers navigation from the screen.

2. **Real Interactive Screens + Play Mode（真实交互 + 单屏预览）**
   - Every screen is real interactive HTML/JS backed by a shared in-memory `state` object (not static mockups).
   - Forms, tabs, filters, checkboxes, creation drawers, and cross-screen selections MUST actually mutate `state` and re-render in sync across screens.
   - Include a top toolbar mode toggle: **无限画布 (Canvas)** vs. **交互预览 (Play)** (centered single-screen walkthrough with quick screen switcher pills).
   - In Play, the fallthrough path of a click on static content briefly outlines visible, wired controls in the current screen or open dialog. Inline [preview-hints.css](assets/preview-hints.css) and [preview-hints.js](assets/preview-hints.js), then call `PrototypePreviewHints.show(surface, selector)` with a selector for the prototype's working controls. Let real actions and review modes handle their own clicks.

3. **Scenario State Switcher（多场景状态切换）**
   - Include a top toolbar segmented control: **正常态 (Normal)** | **空态 (Empty)** | **加载态 (Loading)**.
   - **Normal**: Rich, realistic domain data (never `Lorem ipsum`).
   - **Empty**: Clean empty-state illustrations/icons, zeroed KPIs, and working primary CTA to create the first item.
   - **Loading**: Crisp `animate-pulse` skeleton blocks matching the real layout geometry.

4. **Direct Edit Mode — Shortcut `E`（直接编辑文案）**
   - Put `data-editable="ScreenName > selector"` on the text-only element. Wrap the label in its own span if a button also has an icon. Keep that identifier stable across renders and scenarios when it refers to the same text.
   - Click a label to select and edit its text in place. Save with **保存**, Enter, or by clicking elsewhere. Escape or **取消** restores the original text. The editor gives Chinese IME composition priority over shortcuts. Use annotations to request visual changes.
   - Review modes are mutually exclusive. The review handler intercepts clicks in screens while editing or annotating so picking a button for review leaves the product state intact. Journal each text edit, replay it after a screen re-renders, and include its before and after values in history and AI export. Legacy color entries remain readable in full history.

5. **Real-DOM Annotation & AI Feedback Loop — Shortcut `A`（DOM 批注与回流闭环）**
   - Mark major interactive blocks and controls with `data-proto-el="<id>"` and `data-selector="ScreenName > css.selector"`. Keep targets unique within a screen and reuse their identifiers across Canvas and Play.
   - Hover to see the highlighted target and selector. Click to open a focused description field. A description is the only input. **保存**, Ctrl/Cmd+Enter, or leaving the composer saves a nonempty description and adds a numbered pin. Click a pin or **修改** in the drawer to change the description. Escape or **取消** discards the current draft.
   - **批注记录** provides positioning, editing, resolving, reopening, and removing. **历史** retains the original descriptions, revisions, state changes, and direct edits with timestamps. Deleted notes remain in history. History and current notes load from browser storage and survive switching modes, scenarios, and reopening the same page.
   - Keep export actions in a fixed drawer footer below the scrollable list. **预览导出** shows the exact Markdown text for checking or manual copying. **复制给 AI** is the primary action and copies open notes and text edits with their screen and DOM target. The history tab previews and copies the full history.

```markdown
## UI Prototype Annotations (For AI Coding Agent)
File: prototype.html

### #1 · screen-auth
- Selector: AuthScreen > button.btn-login-primary
- Element: login-primary
- Feedback: 将主按钮改为炭黑色，文案改为「立即登录」。

### Direct Edit Log (Sync to Source)
screen-home · 直接编辑 · WorkspaceHome > h2.board-title
文案：旧标题 → 新标题
```

### Wire the Flow Component into the HTML（接入流程连线）

Inline [flows.css](assets/flows.css) and [flows.js](assets/flows.js). Put an empty `<svg id="flow-svg"></svg>` directly inside the positioned, transformable `#canvas-stage`. Declare a flow with the real trigger and destination using the same `data-screen-id` and `data-proto-el` used for review.

```js
const flowLayer = PrototypeFlows.mount({
  stage: document.querySelector('#canvas-stage'),
  svg: document.querySelector('#flow-svg'),
  flows: [{
    id: 'open-profile',
    label: '点击「我的」',
    from: { screen: 'home', target: 'nav-profile' },
    to: { screen: 'profile', target: 'profile-heading' }
  }],
  locate({ bounds }) {
    fitCanvasToBounds(bounds); // Implement with the prototype's existing pan/zoom functions.
  }
});
```

- Use real target identifiers wherever possible. A screen boundary is the fallback when a visible screen lacks that target in the current scenario. Connections between hidden screens are omitted.
- `bounds` encloses both endpoints in untransformed stage coordinates, with `left`, `top`, `right`, `bottom`, `width` and `height`. In `fitCanvasToBounds`, fit that rectangle inside the unobstructed canvas area with padding, accounting for an open review drawer, then aim the camera at its center. Return a promise if localization needs to wait for layout or camera animation. The component highlights both endpoints after the camera moves. Fit-to-bounds may temporarily zoom below the manual zoom range to show both endpoints.
- Call `flowLayer.refresh()` after screens, scenarios, view modes or layout change. Call `flowLayer.highlight(flowId)` when a product control triggers that transition. If the host starts canvas gestures in capture, exclude targets inside `#flow-svg`.
- Verify reciprocal lines stay clear of screen content and each other. Move a trigger away from the card center, change zoom and switch scenarios. Activating the line still locates the exact trigger and destination.

### Wire the Review Components into the HTML（接入批注与直接编辑）

Inline [review.css](assets/review.css) in a `<style>` and [review.js](assets/review.js) in a `<script>` after the prototype markup. Use the inlined implementation when generating or upgrading a prototype. For upgrades, replace the old review handlers and connect any saved legacy data that exists before switching storage.

- Give `<html>` a stable `data-prototype-id` unique to this prototype and add an empty `<div data-review-tools></div>` in the top toolbar outside screen content. Place `data-screen-id` on each card that contains the targets and pins. Use the same screen ID for the same screen in both views.
- Call `const review = PrototypeReview.mount({ locate })` once after the toolbar and initial screens exist. Implement `locate(screenId, targetId)` with the prototype's existing navigation and pan/zoom functions. Return after the selected screen has rendered and is ready to locate. The component pulses the pin or target after navigation.
- Call `review.refresh()` after screen HTML, scenario or view changes. Keep product controls and canvas gestures separate from review controls. Viewport handlers that start gestures in capture must ignore `[data-icr-mode="edit"] [data-screen-id]`, `[data-icr-mode="note"] [data-screen-id]`, and `.icr-pin`.
- If the preview host overlays a fixed bottom toolbar, set `--review-panel-bottom` to clear it so the export footer remains visible.
- The journal uses browser-local storage. For iterations that need the same history, keep the prototype ID, storage origin, and stable target IDs. For files opened directly, keep the same browser profile and file path. The history tab can copy the record when storage is unavailable.
- Verify using the generated HTML. Create a note from a real button, revise and resolve it, then reload and check both versions in history. With a long list, verify the footer stays at the bottom while records scroll. Open the export preview and compare its text to the copy action. Edit a button label and switch scenarios or modes. Verify the text survives and the button performs its normal action after leaving review mode.

---

## 2. Visual Design Discipline（视觉与审美硬约束）

- **Aesthetic**: Follow Apple HIG / Linear / Raycast minimalism — crisp `1px solid #E5E7EB` borders, generous whitespace, clear typographic hierarchy (`Inter` + system CJK fonts), monochrome charcoal primary actions (`#111827`), and restrained accent colors (`#4F46E5` reserved strictly for annotation/focus highlights).
- **Anti-Slop Rules**:
  - NO generic neon purple/pink gradients or heavy drop shadows.
  - NO placeholder `Lorem ipsum` or dead/unwired buttons.
  - NO browser native `alert()` / `confirm()` / `prompt()` — use in-page toasts or modals.
- **Responsive Toolbar**: Keep the top bar single-line and show uppercase `<kbd>` hints after the labels **编辑 E** and **批注 A**. Allow horizontal scrolling when space is tight.

---

## 3. Iteration Workflow（二次按批注修改规范）

When the user pastes exported annotations back into chat:
1. Locate the exact `data-selector` / `data-proto-el` elements in the existing `.html` file.
2. Apply the open feedback and scoped direct edits. For direct edits, compare the before and after values against the current source to identify changes already applied or superseded by a later source revision.
3. Keep the prototype identity and the identifiers of surviving targets. Open notes with removed targets stay in the drawer and history. Confirm each addressed annotation briefly with what changed.
