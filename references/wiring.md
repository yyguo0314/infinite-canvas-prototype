# Component wiring（组件接入）

Use only the sections for the capabilities selected in [SKILL.md](../SKILL.md).

| Scope | Sections |
| --- | --- |
| Base | [Inline assets](#inline-assets), [preferences and toolbar](#preferences), [camera](#camera), [directory](#canvas-directory), [preview hints](#preview-hints), [review](#review) |
| Large prototypes | [Rendering](#large-prototypes), [embedded archives](#embedded-archives) |
| Canvas | [Flows](#flows), [style overview](#style-overview) |
| Play | [Scenarios](#scenarios), [viewport switcher](#viewport-switcher), [walkthrough](#walkthrough) |
| Review tools | [Requirements and product summary](#requirements), [changelog](#changelog) |

## Inline assets

[New prototypes](../SKILL.md#choose-the-scope按任务启用能力) can use `--init` to reuse the
[starter](../templates/starter.html) toolbar, zoom, review and navigation. It creates a new
file only. Supply a title and one or more `--screen stable-id=Title` arguments. Quote the
whole pair for spaces. An optional `--group Name` starts a new group. Group labels default
to the product title. Set the design dimensions with `--size WIDTHxHEIGHT` (default 390x844).

Keep frames directly under `#canvas-stage`. Their order, `data-group`, `data-title` and
`data-screen-id` drive both navigation controls. Fill the product hooks in the generated
file. The empty `render()` is called once at startup. Preserve the existing view/fit fields
when adding product state. Wire controls after review handlers and use `locate(screenId)`.
Selectively update dependent content, then call `refreshComponents()`.

For a working two-screen example expand the template with
`node scripts/inline-assets.mjs templates/starter.html --out example.html`.
Its sample regions are replaced only by `--init`. Keep both boundaries when editing the template.

Use [inline-assets.mjs](../scripts/inline-assets.mjs) when generating or upgrading a prototype. It runs with Node.js built-ins only. Keep host code and embedded images outside managed blocks. For a new file, put each opening marker on a line of its own in a dedicated style or script tag. Load preferences in the head. Put the other scripts after the markup and before host initialization.

This example shows all eleven pairs in load order. Keep preferences, camera, review,
preview hints and canvas-nav. For each unused feature omit both assets, its optional slots
and its host calls. Keep one copy of each asset, even when several features share it.

```html
<!-- In the head, before the first paint -->
<script>
// @inline:assets/preferences.js
</script>
<style>
/* @inline:assets/preferences.css */
/* @inline:assets/camera.css */
/* @inline:assets/review.css */
/* @inline:assets/preview-hints.css */
/* @inline:assets/canvas-nav.css */
/* @inline:assets/flows.css */
/* @inline:assets/style-overview.css */
/* @inline:assets/viewport-switcher.css */
/* @inline:assets/walkthrough.css */
/* @inline:assets/specs.css */
/* @inline:assets/changelog.css */
</style>
<!-- After the prototype markup -->
<script>
// @inline:assets/camera.js
// @inline:assets/review.js
// @inline:assets/preview-hints.js
// @inline:assets/canvas-nav.js
// @inline:assets/flows.js
// @inline:assets/style-overview.js
// @inline:assets/viewport-switcher.js
// @inline:assets/walkthrough.js
// @inline:assets/specs.js
// @inline:assets/changelog.js
</script>
```

```sh
node scripts/inline-assets.mjs prototype.html
node scripts/inline-assets.mjs --check --require-core prototype.html
node scripts/inline-assets.mjs prototype.html --out review.html
node scripts/inline-assets.mjs --check --require-core review.html
```

- The first run expands placeholders and adds matching `@end-inline:assets/…` comments. A bare opening marker may precede only another opening marker, the enclosing closing tag, or end of file, allowing blank lines. To wrap existing code, add **both** markers around each asset first.
- Edit components in `assets/`, sync in place or use `--out` for a separate file, then run `--check --require-core` on the exact file being delivered. Check is read-only and must exit 0. Fix stale content by syncing. Repair missing, crossed or nested markers before retrying. Only repository-relative CSS and JS paths under `assets/` are accepted. Avoid literal HTML closing tags inside assets.
- Plain `--check` checks the declared blocks only. Strict mode also checks the three core pairs, matching CSS and JS for each selected UI component, and duplicate declarations. Only [the archive reader](#embedded-archives) is script-only. Verify that the host uses each component with the [delivery checklist](verification.md).
- For an existing file, start with [the compact view and migration steps](upgrade.md). Paths inside markers always start with `assets/`, even though links in this reference use `../assets/`.

### Initialization and events

1. Load preferences in the head. Create toolbar slots, screen markup and the shared product state. Run the host initialization after the component scripts. Mount preferences first, then camera and review. Mount requirements before changelog if both are enabled.
2. Supply the host functions in the examples. Share one asynchronous `locate(screenId, targetId)` across review tools. The page directory can call it with just a screen. Wait for rendering, scrolling and camera movement before resolving. Connectors use their own bounds callback.
3. Mount enabled tools before the first view layout. On view changes, update tool visibility and lay out synchronously inside `camera.setView`. Refresh pins, sections, lines and guide highlights after scroll restoration. On product renders or scenario changes refresh the affected components again.
4. On `document`, `prototype:languagechange` updates dynamic tool labels. `prototype:review-activate` closes competing modes and clears obsolete highlights and hints. `prototype:changelog` carries `{ version, items }` to review on changelog mount. Use the components' events and avoid duplicate host handlers.

### Large prototypes

- Set `data-view="play"` on the viewport before mounting tools. Restore the requested view
  and page in the first layout. Keep the screen list stable and switch the previous and
  next active frames. Refit on size changes, explicit targets and Canvas navigation.
  When Play pages have different origins or a fixed stage masks size changes, refit
  on each selection too. Use `[data-icr-drawer]` on the root to reserve drawer space.
- On the first layout only, if no screens have been displayed, use
  `camera.setView(view, layout, { initial: true })` to skip capturing empty scroll positions.
  Use the normal two-argument call on subsequent switches or with pre-existing offsets.
- When only the selected Play screen needs replay, pass its `[data-screen-id]` element to
  `review.refresh({ playScreen: frame })`. Use `review.refresh()` for Canvas, multi-screen
  renders or changes to hidden content. Initial journal replay and storage updates stay global.
- The requirements and change panels build their rows on first open. Read row elements
  inside `onToggle(true)` or after opening. Change links are registered at mount.
- Build the product DOM once. Update changed rows or labels in place. Measure geometry in
  one pass and apply position changes together. Call each affected tool's `refresh()` once
  after the update. The camera, connectors and badges already handle their own gestures
  and scrolling. Keep full refreshes out of pointer, wheel and scroll handlers.
- For heavy embedded apps, show lightweight previews for inactive pages. Start the selected
  app first, share immutable resources, and defer offscreen work. Keep the first selection
  immediate. During rapid browsing, coalesce only uncached page picks until input pauses.
  Check the request, view and screen again after waiting. Prevent background visibility
  checks from starting skipped loads and stop polling detached frames. Keep cached pages,
  explicit review targets and guide steps immediate. Preserve active drafts.
  Show a real failure state promptly if a required resource cannot load.
  Wait for the app, fonts and blocking overlays to settle. Avoid extra frames on a
  fully loaded page if its controls are already usable. Keep separate readiness
  checks for opening dialogs, media and 3D scenes.
- If unpacking large gzip data blocks startup, try the [archive reader](#embedded-archives)
  while the host initializes. Keep the worker only if [paired measurements](verification.md#large-prototypes)
  show a benefit. Omit the reader entirely for prototypes without compressed data.

### Embedded archives

Inline [archive.js](../assets/archive.js) once, with no CSS. Put the data outside its
managed block. Start one shared load before mounting screens. Both methods accept
gzip-compressed UTF-8 JSON as base64 text, a Blob, an ArrayBuffer or a Uint8Array.
They require browser support for `DecompressionStream('gzip')`.

```html
<script id="records" type="application/octet-stream">REPLACE_WITH_BASE64_GZIP</script>
<script>
// @inline:assets/archive.js
</script>
<script>
const data = document.getElementById('records');
const records = PrototypeArchive.json(data.textContent.trim());
data.remove();
records.then(renderRecords).catch(showLoadError);
</script>
```

Supply the host's render and error handlers. For an existing JSON schema, `json`
returns the parsed value. For a trusted web app bundle, use `unpack` instead.
Its JSON layout is `[entry, cssText, modules, files]`. For example, gzip and
base64-encode this array before embedding it.

```json
["main.js", "p { color: teal }",
  {"main.js": "export const label = '/assets/label.txt'"},
  {"/assets/label.txt": ["text/plain", "Hello", true]}]
```

- Module keys map to JavaScript source. A file is `[mime, base64]` for binary data
  or `[mime, text, true]` for plain text. Known `/assets/` paths in CSS and JS
  (including a numeric `?t=` suffix) become document-owned Blob URLs.
- `await PrototypeArchive.unpack(input, { importPrefix: 'app/' })` returns
  `{ entry, styles, imports, fileMap, dispose }`. Use `styles` for the stylesheet,
  `{ imports }` for the import map and `'app/' + entry` for the entry specifier.
  The default prefix is empty. Use the same prefix as the bundled module imports.
  The host decides what to execute. Keep the URLs until all consumers close,
  then call `dispose()` when retiring the bundle.
- A one-shot Blob worker returns prepared files and modules in batches. On denial,
  errors, incomplete batches or timeout (`timeoutMs`, default 4000), the reader
  releases temporary URLs and retries locally once. Handle rejection if that fails.
  Use `{ worker: false }` for a local baseline or inside an isolated viewer.
  Keep the existing CSP. For an opaque frame, pass the original compressed data
  through its private channel and run the reader in that document.

## Preferences

Inline [preferences.js](../assets/preferences.js) and [preferences.css](../assets/preferences.css) once as shown above. Use the same stable `data-prototype-id` on `<html>` as review. Keep More tools and Settings outside the scrollable strip, above the drawers.

For standalone `file:` pages, keep storage reads out of the document head. Chrome can
return an empty store for the entire page after reopening a file with many Blob URLs.
The tools use system defaults until `PrototypePreferences.mount()` restores the saved
settings. Mount it after the markup and embedded data, before rendering translated
tool labels or opening the review journal.

Reuse the [starter](../templates/starter.html) header and zoom bar. Their layout, icons and
key hints come from the template and shared assets. Avoid per-prototype toolbar overrides.

- Keep `.ic-brand` (optional `img` or `svg` and a `strong` product name), `#directory` and
  `.ic-views` together on the left. Both `[data-view-button]` controls belong inside
  `.ic-views`. Keep `[data-review-tools]` as its sibling on the right.
- Keep `[data-preferences]` and its More tools slots intact, including `[data-review-more]`.
  Bind translated text to the inner spans of icon buttons. Binding `data-ui-en` to the
  whole button replaces its SVG when the language changes.
- For [scenarios](#scenarios), insert this select after `#next` inside `[data-play-pages]`.

```html
<select data-scenario-picker aria-label="场景" data-ui-aria-en="Scenario">
  <option value="normal" data-ui-en="Normal">默认</option>
  <option value="empty" data-ui-en="Empty">无内容</option>
  <option value="loading" data-ui-en="Loading">加载中</option>
  <option value="error" data-ui-en="Error">异常</option>
</select>
```

Run the scenario bindings after the starter's single `PrototypePreferences.mount()` call.

```js
const scenarioPicker = document.querySelector('[data-scenario-picker]');
scenarioPicker.addEventListener('change', () => changeScenario(scenarioPicker.value));
const scenarios = Array.from(scenarioPicker.options, option => ({ get title() { return option.textContent; } }));
```

- Set `scenarioPicker.value = state.scenario` in `updateToolbar()` after every scenario change, including retry and guide preparation. Keep the option values stable and append any custom scenarios.
- Mount once after the host controls exist, before mounting other components. Use `--ic-canvas`, `--ic-grid`, `--ic-surface`, `--ic-border`, `--ic-ink`, `--ic-muted`, `--ic-track`, `--ic-selected` and `--ic-accent` / `--ic-on-accent` for host tools. Replace fixed tool colors and old per-component overrides. Keep the menu outside clipping and stacking contexts. Give product screens and samples their own language, color scheme and palette.
- Mark only text-only tool labels with `data-ui-en` alongside their Chinese text. Use `data-ui-aria-en` and `data-ui-title-en` with Chinese `aria-label` and `title`. Include scenario, view, zoom and preview controls. For generated tools, use `PrototypePreferences.bind(element, zh, en, attribute?)` or recompute dynamic text with `PrototypePreferences.t(zh, en)` on `document`'s `prototype:languagechange`.
- Theme follows system changes until Light or Dark is selected. Language takes the first Chinese or English entry in browser preference order, maps all Chinese variants to Simplified Chinese, and falls back to English. The two settings are saved separately per prototype when browser storage is available. Earlier files without the preference assets keep the original Chinese component defaults.
- Never translate authored page names, flow labels, walkthrough text, rules, user edits, or notes. Keep AI export fields and target identifiers stable. Summary and history headings follow the interface. Switch in place, retaining dialogs, drafts, filters, current guide step, zoom and review mode. Escape closes More tools or Settings before any underlying draft or drawer.

## Camera

Inline [camera.css](../assets/camera.css) and [camera.js](../assets/camera.js). Give the viewport a definite size. Place an empty `<div id="pan-surface" aria-hidden="true"></div>` directly before the stage inside it. Size the stage to its contents. Keep tools outside the stage and pan surface. The camera owns the grid, pointer capture, wheel handling, animation and stage transform.

- Keep the starter's bottom-left `#zoom.ic-zoom` outside the stage, visible only in Canvas. Preserve `#minus`, the `#zoom-value` button (reset to 100%), `#plus`, `.ic-zoom-divider` and `#fit` with its icon and text span. Keep one handler per action.
- Keep the dot grid, smooth empty-space drag and cursor-centered wheel zoom from below Fit up to 150%.
- Lay out all core screens side-by-side (`x` spaced ~100px apart) on a transformable `#canvas-stage`.

```js
const camera = PrototypeCamera.mount({
  viewport: document.querySelector('#viewport'),
  surface: document.querySelector('#pan-surface'),
  stage: document.querySelector('#canvas-stage'),
  zoomLabel: document.querySelector('#zoom-value')
});

function switchView(view, restoredPose = null) {
  camera.setView(view, () => {
    state.view = view;
    workspace.dataset.view = view;
    updateToolbar(); // Keep the current screen selected. Update view controls and Play tools.
    if (restoredPose) {
      state.fitMode = 'free';
      camera.moveTo(restoredPose);
    } else {
      layoutActiveView();
    }
  });
  refreshComponents(); // Refresh pins, directory and flows after scroll offsets are restored.
}

// Run once after mounting, before the first view layout.
const saved = camera.rememberView(() => state.screen);
const link = new URLSearchParams(location.hash.slice(1));
const screenIds = new Set(canvasGroups.flatMap(group => group.pages.map(page => page.screen)));
if (saved && screenIds.has(saved.screen)) {
  state.screen = saved.screen;
  switchView(saved.view, saved.pose);
} else {
  const page = link.get('page');
  state.screen = screenIds.has(page) ? page : startScreen;
  switchView(link.get('view') === 'canvas' ? 'canvas' : 'play');
}
```

- Pass a getter for the live screen ID to `rememberView`. The camera saves the view, screen and Canvas pose to tab-local session storage on page hide. A new link such as `#view=canvas&page=home` sets the starting view and page. Refreshing that same link resumes the user's last selection. Missing pages or unavailable storage fall back to normal startup. Keep business data, form drafts and review state out of this record.
- If the host tracks its own camera pose, restore `{ x, y, scale }` through its normal positioning function with animation off. Keep the host in free positioning mode so startup layout does not immediately fit the page again.
- Keep one DOM tree for both views. Use CSS to show only the selected frame in Play. Mark nested scrolling regions with `data-scroll-key`. The camera remembers offsets on these elements and the screen nodes during synchronous layout. Keep form values in shared state on input. A view toggle must not call product navigation, reset data, replace screen HTML or dismiss a dialog.
- **全览 (Fit)** clears the flow filter and frames all sections and the visual overview, allowing for padding and open tools. Compute the bounds when fitting. Keep layout reads out of wheel and drag handlers. Preserve a free camera pose even below the overview scale.
- For Fit, directory, Play and connector navigation compute offsets in viewport pixels. Return `camera.moveTo({ x, y, scale }, smooth)` from the host's fit function to await smooth navigation. Use `camera.zoomTo(camera.scale * 1.15)` or divide by 1.15 for the zoom buttons. The optional `onGesture(pose)` callback can update host camera state once per frame. Keep product rendering and flow measurement out of this callback.
- Drag or wheel on empty space to pan or zoom. Below 29% in Canvas, wheel over a thumbnail to zoom around the pointer too. At 29% and above, wheel inside screens scrolls the product and Ctrl/Meta + wheel zooms. Play preserves product scrolling at every size. Keep interactive frame controls outside the screen reachable with `pointer-events: auto`.
- On large canvases, keep the loading skeleton visible at overview scale with static placeholders. Animate the detailed view.
- For embedded screens and review overlays, follow the [iframe wheel and hint rules](upgrade.md#embedded-screens).
- If Play offers **原尺寸 (Full view)**, keep a visible **返回预览 (Back to preview)** button outside the scaled screen. Support Escape with focus inside the product, giving open product dialogs first priority. Restore the selected preview size and keyboard focus on return.

## Preview hints

- In Play, clicking static content or the surrounding preview margin briefly outlines visible, enabled controls in the current screen or topmost dialog. Inline [preview-hints.css](../assets/preview-hints.css) and [preview-hints.js](../assets/preview-hints.js). Call `PrototypePreviewHints.show(surface, selector)` on click fallthrough, including inside embedded screens. Call `PrototypePreviewHints.clear()` on actions, scrolling, screen changes and review activation. Leave product and review actions intact.
- Use the active screen or its topmost dialog as `surface` and the product's real control selector. In the host, register `PrototypePreviewHints.clear` for `prototype:review-activate`. The hints API has no mount step. For iframe proxies see [embedded screens](upgrade.md#embedded-screens).

## Review

Inline [review.css](../assets/review.css) in a `<style>` and [review.js](../assets/review.js) in a `<script>` after the prototype markup. Use the inlined implementation when generating or upgrading a prototype.

- Give `<html>` a stable `data-prototype-id` unique to this prototype and add an empty `<div data-review-tools></div>` in the top toolbar outside screen content. Place `data-screen-id` on each card that contains the targets and pins. Use the same screen ID for the same screen in both views.
- Call `const review = PrototypeReview.mount({ locate })` once after the toolbar and initial screens exist. Implement `locate(screenId, targetId)` with the prototype's existing navigation and pan/zoom functions. Return after the selected screen has rendered and is ready to locate. The component pulses the pin or target after navigation.
- Call `review.refresh()` after screen HTML, scenario or view changes. Keep product controls and canvas gestures separate from review controls. Viewport handlers that start gestures in capture must ignore `[data-icr-mode="edit"] [data-screen-id]`, `[data-icr-mode="note"] [data-screen-id]`, and `.icr-pin`.
- Review tracks scrolling and resizing itself, hiding pins when their targets leave the visible area. With Settings closed and outside IME composition, Escape cancels a draft first. With no draft, it closes the records drawer or exits Edit or Annotate and returns focus to the corresponding toolbar button.
- If the preview host overlays a fixed bottom toolbar, set `--review-panel-bottom` to clear it so the export footer remains visible.
- The journal uses browser-local storage. For iterations that need the same history, keep the prototype ID, storage origin, and stable target IDs. For files opened directly, keep the same browser profile and file path. The history tab can copy the record when storage is unavailable.

### Direct editing (E)

- Put `data-editable="ScreenName > selector"` on the text-only element. Wrap the label in its own span if a button also has an icon. Keep that identifier stable across renders and scenarios when it refers to the same text.
- Click a label to select and edit its text in place. Save with **保存**, Enter, or by clicking elsewhere. Escape or **取消** restores the original text. The editor gives Chinese IME composition priority over shortcuts. Use annotations to request visual changes.
- Review modes are mutually exclusive. The review handler intercepts clicks in screens while editing or annotating so picking a button for review leaves the product state intact. Journal each text edit, replay it after a screen re-renders, and include its before and after values in history and AI export. Legacy color entries remain readable in full history.

### DOM annotations (A) and AI feedback

- Mark major interactive blocks and controls with `data-proto-el="<id>"` and `data-selector="ScreenName > css.selector"`. Keep targets unique within a screen and reuse their identifiers across Canvas and Play.
- Hover to see the highlighted target and selector. Click to write a description. **保存**, Ctrl/Cmd+Enter, or leaving the composer saves a nonempty description. Escape or **取消** discards the draft. Violet numbers appear only while annotating or browsing notes. Ordinary product clicks must reach the underlying controls. Click a badge to edit the note.
- **更多工具 → 批注记录** shows the number, feedback and status (**待处理**, **待复验**, **已解决**). Expand a note for linked changes, location and verdicts. **更多** contains **修改** and **删除**. **定位改动** closes the drawer and highlights the changed control for testing. Reopen the drawer to record **通过** (Pass) or **未通过** (Needs work). **历史** keeps the changes and verdicts alongside note revisions, deletions and direct edits.
- Keep export actions in a fixed drawer footer below the scrollable list. **预览导出** shows the exact Markdown text for checking or manual copying. **复制给 AI** exports only notes awaiting work and the direct text edit log. Each **Note ID** is the original creation event ID and survives edits and reopening. The history tab previews and copies all events.

```markdown
## UI Prototype Annotations (For AI Coding Agent)
File: prototype.html

### #1 · screen-auth
- Note ID: 61af576b332c4b26bff9d71d7a295de0
- Selector: AuthScreen > button.btn-login-primary
- Element: login-primary
- Feedback: 将登录按钮文案改为「继续登录」，让用户知道下一步会进入登录流程。

### Direct Edit Log (Sync to Source)
screen-home · 直接编辑 · WorkspaceHome > h2.board-title
文案：旧标题 → 新标题
```

## Canvas directory

Inline [canvas-nav.css](../assets/canvas-nav.css) and [canvas-nav.js](../assets/canvas-nav.js). Build the directory and the Play picker from the same ordered `canvasGroups`. Each section has `title` and `pages`. Each page has a unique `screen` (its `data-screen-id`), `title` and `frame` (the positioned wrapper directly inside the stage). Related sections can share a `flowGroup` for a single parent heading. Use `shortTitle` to shorten a nested heading while keeping its full title on the canvas.

```js
const directory = PrototypeCanvasNav.mount({
  stage, container: document.querySelector('#directory'), groups: canvasGroups, locate,
  locateGroup(bounds, group) {
    flowLayer.setFilter(group.flowGroup || group.title);
    if (!group.pages.some(page => page.screen === state.screen)) state.screen = group.pages[0].screen;
    updateToolbar();
    return fitCanvasToBounds(bounds);
  }
});
```

- Call `directory.refresh(state.view, state.screen, flowLayer.getFilter())` in `updateToolbar()` at startup and on view, page or filter changes. Without flows, omit the filter argument and calls. Switching views closes the panel and keeps the button visible. A page click calls `locate(screen)` in the current view.
- **Play** shows group titles as labels. Populate the bottom `#page-picker` once, using an optgroup per section. Wire selection and previous/next to the same `locate` function. Sync the picker, current directory row and disabled end buttons after every page change, including product actions. Keep the selected scenario.
- **Canvas** hides `[data-play-pages]`. Use the top directory as the only page navigator. A group click fits all member frames, including pages without connectors. Repeated clicks refocus after panning. Clear stale filters on leaving a group. Fit resets the filter with `flowLayer.setFilter(null)`, updates the directory and includes visible `data-canvas-fit` children and the visual overview.

## Flows

Inline [flows.css](../assets/flows.css) and [flows.js](../assets/flows.js). Put an empty `<svg id="flow-svg"></svg>` directly inside the positioned, transformable `#canvas-stage`. Declare each real trigger and destination using the same `data-screen-id` and `data-proto-el` used for review. The page directory handles flow filtering.

- Keep overview arrows in the space between cards, with separate tracks for reciprocal navigation. A click on the line or trigger label brings the actual navigation control and destination element into view and highlights them together. Highlight the corresponding line when the user triggers navigation from the screen.

```js
const flowLayer = PrototypeFlows.mount({
  stage: document.querySelector('#canvas-stage'),
  svg: document.querySelector('#flow-svg'),
  flows: [{
    id: 'open-profile',
    group: '个人中心',
    label: '点击「我的」',
    from: { screen: 'home', target: 'nav-profile' },
    to: { screen: 'profile', target: 'profile-heading' }
  }, {
    id: 'back-feed',
    group: '个人中心',
    label: '返回首页',
    from: { screen: 'profile', target: 'nav-home' },
    to: { screen: 'home', target: 'feed-heading' }
  }],
  locate({ bounds }) {
    return fitCanvasToBounds(bounds); // Use the prototype's existing pan/zoom functions.
  }
});
flowLayer.setView(state.view);
```

- Give related flows the same optional `group` in product language. Match the directory section's `flowGroup` or title. The product summary includes every route, regardless of the current filter.
- Call `flowLayer.setView(view)` at startup and on view changes. Use `setFilter(name)` to keep matching lines and labels interactive and dim the rest in place. `setFilter(null)` or an unknown name restores all routes. Dimmed routes cannot receive clicks or keyboard activation. Keep all routes in track layout.
- **全览 (Fit)** clears the filter and frames the entire canvas. Omit a separate **全部 (All)** control.
- Use real target identifiers wherever possible. A screen boundary is the fallback when a visible screen lacks that target in the current scenario. Connections between hidden screens are omitted.
- Connector `bounds` enclose both endpoints in untransformed stage coordinates. Fit using `left`, `top`, `width` and `height`, which are also available for sections. In `fitCanvasToBounds`, fit that rectangle inside the unobstructed canvas area with padding, accounting for an open review drawer, then aim the camera at its center. Return a promise if localization needs to wait for layout or camera animation. The component highlights both endpoints after the camera moves.
- Call `flowLayer.refresh()` after screens, scenarios, view modes or layout change. Leave scroll refreshes to the component, which batches affected routes by screen. Call `flowLayer.highlight(flowId)` when a product control triggers that transition. A dimmed route stays dimmed and clears the previous highlight. Exclude `#flow-svg` from canvas gesture capture.

## Style overview

- Place a compact, collapsible **视觉概览** card to the left of the screens. Include it in Fit and hide it in Play.
- Inline [style-overview.css](../assets/style-overview.css) and [style-overview.js](../assets/style-overview.js). Reserve a container to the left of the first screen in the stage, outside screen and connector geometry. Hide it using the host's Play view selector.
- Call `PrototypeStyleOverview.mount({ container, colors, typography, controls })`. Pass 6–10 `[label, color]` pairs using product colors or CSS variables. Pass a DOM node or fragment for each set of typography and control samples. Use the product's real text and styles for a few type levels and 3–4 visual-only controls. The card shows semantic labels and swatches. Its summary toggles the card, and `open: false` starts it collapsed.
- Mark the container with `data-style-overview` for pointer access and to exclude sample labels from preference bindings.

## Scenarios

- Show one native select in Play with **默认 (Normal)**, **无内容 (Empty)**, **加载中 (Loading)** and **异常 (Error)**. Bind it to the same scenario state used by the screens, guide and retry action.
- **Normal** uses realistic domain data.
- **Empty** explains why there is no content and offers a working next step suitable for the product.
- **Loading** uses pulsing skeletons that match the final content geometry.
- **Error** explains what failed and provides a working **重试** button. Retry restores Normal directly or through a brief Loading state and keeps the toolbar in sync.
- Add business-specific states when needed, such as signed out or access denied.

## Viewport switcher

Inline [viewport-switcher.css](../assets/viewport-switcher.css) and [viewport-switcher.js](../assets/viewport-switcher.js). Use the existing `[data-viewport-tools]` slot in More tools.

```js
const sizes = PrototypeViewportSwitcher.mount({
  container: document.querySelector('[data-viewport-tools]'),
  presets: [
    { id: 'small', label: '小屏', labelEn: 'Small', width: 375, height: 812 },
    { id: 'standard', label: '标准', labelEn: 'Standard', width: 390, height: 844 },
    { id: 'large', label: '大屏', labelEn: 'Large', width: 430, height: 932 }
  ],
  initial: 'standard',
  onChange: applyPlaySize
});

function applyPlaySize({ width, height }) {
  stage.style.setProperty('--play-width', width + 'px');
  stage.style.setProperty('--play-height', height + 'px');
  if (state.view !== 'play') return;
  layoutActiveView(); // Fit the new layout in the host's available Play area.
  review.refresh();
  specs.refresh();
  changelog.refresh();
  walkthrough.refresh();
}

sizes.setView(state.view);
applyPlaySize(sizes.getPreset());
```

- Use unique IDs, positive finite dimensions and short labels. The buttons append the width and expose the full size in their title. For web layouts, supply product breakpoints such as `768 × 1024`, `1280 × 800` and `1440 × 900`. Use container queries for responsive rules inside the stage. Browser media queries still see the outer window.
- The group starts hidden. Call `setView(view)` on initialization and view changes. Only `'play'` shows it. `initial` defaults to the first preset. `getPreset()` returns the selection. A button click or `select(id)` calls `onChange(preset)` only when the selection changes.
- Scope both size variables to Play in CSS, for example `[data-view="play"] #canvas-stage { width: var(--play-width); height: var(--play-height); }`. Let the active frame and content fill the stage. Reflow at the logical dimensions before fitting with a uniform scale. Leave Canvas geometry intact and refresh the flow layer when returning to Canvas.
- Reserve space for the picker, open drawer, walkthrough and `--review-panel-bottom`.

## Walkthrough

- Offer **流程导览** in Play for a short review path with steps that prepare the real screens and scenarios. Start with the guide closed so the prototype is immediately interactive.
- Inline [walkthrough.css](../assets/walkthrough.css) and [walkthrough.js](../assets/walkthrough.js). Call `PrototypeWalkthrough.mount({ tools, scope, steps, prepare, onLayout })` with `[data-walkthrough-tools]` in More tools and a separate scope containing the screens. Each step has `screen`, `target` (its `data-proto-el`), `title` and a one-sentence `point`. Add scenario or fixture fields as needed by the host.
- In `prepare(step, { signal })`, apply the step's scenario and transient UI state through the host, then switch screens and bring the target into view. Resolve once the DOM is ready. Use the abort signal for delayed work. Keep real product controls operative during the demonstration.
- Call `setView(view)` when the view is initialized or changes and `refresh()` after screen or scenario renders. Fit Play above the guide in `onLayout` so the target remains visible. The guide uses `--review-panel-bottom`, clears its highlight on exit, and closes when review modes activate. Arrow keys move between steps and Escape closes the guide while focus is outside text entry and IME composition.

## Requirements

- Declare static product intent, business rules, interaction triggers, and field or boundary cases. Give rules real DOM targets. Use matching amber badges with plain numbers on the screens and in the screen-grouped drawer.
- Treat **说明** as mutually exclusive with **编辑** and **批注**. The current drawer closes when switching to the other review mode. While **说明** is active, screen clicks are reserved for inspection. A rule or badge click locates and highlights the target in Canvas or Play.
- With product summary data, add **预览摘要** and **复制产品摘要** to the fixed drawer footer below the scrolling rules. The preview is read-only Markdown for product and engineering teams to paste into requirements or review notes. The copy action uses the same text and confirms success in the drawer. If clipboard access fails, open the preview, select its text, and prompt the reader to copy it manually.

- Inline [specs.css](../assets/specs.css) and [specs.js](../assets/specs.js) along with the current [review.js](../assets/review.js). The toolbar uses `[data-review-tools]` and the existing review button styles. The current review component also runs on prototypes that only use **编辑** and **批注**.
- Call `const specs = PrototypeSpecs.mount({ groups, locate })`. Each group has `screen` (its `data-screen-id`), `title`, and `rules`. Each rule has `target` (its `data-proto-el`), `title`, `description`, and `boundary`. Keep rule text specific to the behavior a reviewer needs to verify.
- To enable the footer, pass an optional `summary` on the same mount call. Use the product `title` and an optional one-sentence `description`. The rule groups and numbering come from `groups`.

```js
const specs = PrototypeSpecs.mount({
  groups: specGroups,
  locate,
  summary: {
    title: productName,
    description: productDescription,
    sections: canvasGroups,
    flows,
    scenarios,
    walkthrough: walkthroughSteps
  }
});
```

- Reuse the canvas directory groups for `sections`, the connector declarations for `flows`, and the Play steps for `walkthrough`. The summary resolves flow endpoints to page titles from `sections` and skips routes whose endpoints lack a title. Each `scenarios` entry has a `title` and an optional `description`. Omitted and empty sections are skipped. Omit `summary` for the rules-only drawer.
- The summary reads product names, triggers, scenario descriptions, rule text, and demo points. Keep CSS, Tailwind configuration, hex values, design tokens, DOM selectors, target IDs, and frontend code out of these business text fields.
- Reuse the host's asynchronous `locate(screenId, targetId)`. Resolve after switching to the target screen and bringing the element into view. The host can reveal a scenario-specific element when the rule is selected. The drawer keeps rules readable when a target is absent. Call `specs.refresh()` after view, scenario, or screen DOM changes. Use the optional `onToggle(active)` callback when the host needs to reposition the canvas or Play screen around the drawer.
- Exclude `[data-ics-active] [data-screen-id]` and `.ics-pin` from canvas gesture capture. Use `--review-panel-bottom` to clear any floating host toolbar.

## Changelog

- On iterations, give reviewers a short list of what changed and why. **变更 C** opens **本轮变更** with the version, optional date and counts for **全部 / 新增 / 调整 / 移除**. Match the teal numeric badges in Canvas and Play to the drawer numbers. Keep numbers stable across filters and show the change type separately in the drawer. Keep removed and unavailable items readable in the drawer.
- Editing, annotation, annotation records, requirements, changes and the Play guide are mutually exclusive. Use the existing `prototype:review-activate` event when entering a mode. Close other modes and clear their highlights. While inspecting changes, keep product actions inactive and hide note and requirement pins. Escape closes the drawer and restores focus.

Inline [changelog.css](../assets/changelog.css) and [changelog.js](../assets/changelog.js) with the current review controls. Mount review first, then requirements and changelog. The changelog passes its version and items to the mounted review component. Share the same release with the optional product summary.

```js
const release = {
  version: 'v1.4',
  updatedAt: '2026-12-12',
  items: [{
    screen: 'screen-auth', target: 'login-primary', kind: 'changed',
    title: '登录按钮',
    summary: '按钮文案改为「继续登录」。',
    reason: '让用户知道下一步将进入登录流程。',
    noteIds: ['61af576b332c4b26bff9d71d7a295de0']
  }]
};
const specs = PrototypeSpecs.mount({ groups: specGroups, locate, summary: { ...productSummary, changelog: release } });
const changelog = PrototypeChangelog.mount({ ...release, locate, onToggle: layoutReview });
```

- Set `kind` to `added`, `changed` or `removed`. Keep stable screen and target IDs for locating changes. A removed item stays in the list without a badge. Write the title, change and reason in business language. Passing `summary.changelog` appends **本轮变更记录** to the Markdown. Omit it to keep the previous summary.
- Give each revision a new prototype `version` string. On each change, list the exact exported `Note ID` values it addresses in `noteIds`. One note can span multiple items and one item can address multiple notes. Omit the field for unrelated changes. Keep personal feedback in browser storage and IDs out of the product summary.
- Review records one set of linked changes per note and version. Only the reviewer can pass a change. A failed check, a revised pending note or a reopened note returns to the next AI export. Reopening the same file does not queue the same changes again.
- Use the host's asynchronous `locate(screenId, targetId)` to smoothly focus an available target. Reserve space for the open drawer in Canvas and Play using the optional `onToggle(active)` callback. Call `changelog.refresh()` after rendering, changing scenarios or switching views. Keep the drawer above a floating footer with `--review-panel-bottom`.
- Exclude `[data-icc-active] [data-screen-id]` and `.icc-pin` from gesture capture.
- Plain C must leave input controls, composition, repeated keys and modified shortcuts including Cmd+C and Ctrl+C alone.
