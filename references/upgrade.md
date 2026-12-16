# Upgrading existing prototypes（旧原型迁移）

## Inspect before editing

Run `node scripts/inline-assets.mjs --view <file>` from the skill directory on the original
UTF-8 HTML. Append the narrowest known query first. This never executes or changes the prototype.

| Append | Use for |
| --- | --- |
| No options | Discover screen IDs and original line numbers |
| `--screen detail` | Locate a screen by ID |
| `--element save` | Look up a control by ID |
| `--screen detail --element save` | Disambiguate a control shared by several screens |
| `--notes feedback.md` | Locate annotation targets and recognizable direct edits in the **Copy for AI** Markdown export |
| `--styles` or `--styles --product-ink` | Inspect host style blocks, shared selectors, variable definitions and uses |
| `--logic` or `--logic state.saved` | Map host functions, callers, state access and possible affected pages |
| `--lines 1054`, `--lines 1048-1056` or `--lines 45,88-97,310` | Read original locations in source order, once per line or fold |
| `--full` | Inspect the full folded file when necessary |

- Use stable [starter](../templates/starter.html) IDs (`data-screen-id`, `data-proto-el`,
  `data-editable`). The index recognizes HTML screens and common renderer maps and route
  catalogs. Computed IDs and embedded apps may yield only references or possible actions.
  Check the screen, selector, state, handler, styles and callers of shared renderers.
  For clipped or ambiguous results, follow the original line numbers with `--lines`.
  Verify computed targets in the rendered scenario before editing.
- `--notes` merges overlapping source lines and flags misses. Read the original export
  for feedback, scope, edits and exact IDs. For pasted feedback, query the screen and
  control directly. A missing target never authorizes dropping a note.
- Back up before migration. Patch the source, preserving embedded data. Never write view
  output back. Even `--full` folds managed blocks, large data scripts, data URIs and long
  lines. A range inside a fold returns its summary.
- Unmarked files work. Small files without recognizable screens may default to folded text.
  Invalid markers anywhere can stop a query. Repair only the reported boundaries and retry.

### Global design and business changes

- Trace a shared color, variable, selector or property with `--styles '#183d3a'`,
  `--styles --product-ink`, `--styles .stop` or `--styles border-radius`. Follow aliases,
  theme overrides and media queries. Edit the common product definition once. Keep tool
  styles separate. Inline attributes, script-generated styles and the computed cascade
  require checking representative screens in the browser.
- Trace functions, literal actions or fields with `--logic render`, `--logic save` or
  `--logic state.saved`. Collect related source ranges, then update the shared rule
  and affected callers together. Inspect dynamic dispatch, aliases, inline handlers
  and embedded frames separately. Exercise each affected path and an unaffected one.
- Both views omit managed components and embedded data. They are static search aids.
  Confirm matches against original code and refresh line numbers after edits.

## Preserve identity and storage

- Keep the same `<html data-prototype-id="…">`, storage origin, screen IDs, surviving `data-proto-el` targets, `data-selector` values and `data-editable` keys. For local files use the original browser profile and file path. A backup or `--out` copy can have a different history.
- Inspect the old review handlers, storage keys and event format before replacing them. Connect any saved legacy data before switching storage. Preserve existing event IDs, note links, edits, deletions and verdicts. Never clear the journal to make an upgrade pass.
- Current review stores one event per key under `prototype-review/v1/` plus the encoded prototype ID and a slash. Keep compatible records in place. Preserve unreadable originals and verify migrated history against a copy. If storage is unavailable, copy the history before closing the page.
- Historical `color` edits remain readable in full history. Replay only text edits and include only text changes in the direct edit log for AI. Request new visual changes through notes.
- Keep the tab's view record separate from review history and product data. Use [camera restoration](wiring.md#camera) once before first layout. Keep the original Chinese tool defaults in mind when upgrading files that lacked preference assets.

## Replace managed blocks safely

For existing code, identify the exact extent of each component. Enclose **only that component** in both matching markers before running the [bundler](../scripts/inline-assets.mjs).

```html
<style>
/* @inline:assets/camera.css */
/* existing camera CSS */
/* @end-inline:assets/camera.css */
</style>
<script>
// @inline:assets/camera.js
// existing camera JS
// @end-inline:assets/camera.js
</script>
```

- Move host initialization, business logic, IDs and images outside managed blocks. The sync replaces everything between the markers. Do not wrap mixed application code.
- For new pairs use the [opening placeholders in load order](wiring.md#inline-assets). A bare marker cannot precede old code. Remove duplicates and repair mismatched, nested or crossed blocks before syncing. Avoid literal closing tags in assets.
- Inline preferences in the head before first paint. Load remaining scripts after markup. Replace old review handlers and mount each component once, with review before specs and changelog.

## Replace obsolete host controls

- **Camera.** Remove old grid, pointer capture, pan, wheel, animation and stage transform handlers and CSS transform transitions. Drop legacy minimum scales, minus-button redirects to Fit and resize handlers that reset manual zoom. The compatibility method `setFitScale()` no longer limits zoom. Restore a saved free pose without animation or a subsequent auto-fit.
- **Toolbar.** Asset sync leaves host markup intact. When upgrading the tools, match the [starter](../templates/starter.html) header and zoom bar. Preserve product branding, existing IDs and bindings. Remove host style overrides, including any auto margin after the brand that pushes the directory to the right. Keep the [view switch and review slots](wiring.md#preferences) separate, place secondary actions in More tools and leave Settings outside the scrolling strip.
- **Directory.** Keep one [top directory](wiring.md#canvas-directory) in both views. Remove Play rules or handlers that hide it or force a switch to Canvas on page selection. Use the same ordered pages and navigation callback for the directory and the bottom Play picker with previous/next.
- **Play.** Replace segmented scenario buttons with one native select when scenarios apply. Keep stable option values, include custom states and sync the selection on changes, guide preparation and retry.
- **Canvas.** Remove the standalone flow bar, `filterContainer` binding, old filter callbacks and reserved space. Filter via [directory groups](wiring.md#canvas-directory). Fit restores all routes. Omit a separate All button. Leave only zoom controls and Fit in the Canvas footer.

## Embedded screens

- Below 29% in Canvas, keep a thumbnail hit layer above iframes so wheel events reach the camera. Preserve product scrolling at normal scales and in Play. When forwarding wheel input through a review overlay, skip `event.defaultPrevented` events already handled by the camera.
- Forward click fallthrough inside the embedded screen as well as the Play margin. With proxy elements call `PrototypePreviewHints.show(surface, selector, accepts)`. The optional third argument receives each proxy and should check that its source control is reachable in the embedded document. Run this check on hint requests, outside the scroll loop.
- Clear hints on actions, scrolling, page changes and review activation. Keep real product and review actions operative. Apply the gesture exclusions in [review](wiring.md#review), [flows](wiring.md#flows), [requirements](wiring.md#requirements) and [changelog](wiring.md#changelog) as applicable.

## Verify the migration

Sync the original file, run `node scripts/inline-assets.mjs --check --require-core <file>` and follow the [delivery checklist](verification.md). Reopen at the original path and check history, text replay and the main flow. One click or wheel gesture must produce one response. For a feedback revision also follow the [iteration workflow](../SKILL.md#iteration-workflow).
