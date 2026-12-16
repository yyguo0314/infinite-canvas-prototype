# Delivery checklist（交付前验证）

Check the exact HTML being delivered. Run the shared checks and the sections for enabled features.
Use disposable review data for destructive checks or simulated verdicts. Never record a verdict for the user.

## File and product behavior

- [ ] For existing HTML, confirm the [targeted view](upgrade.md#inspect-before-editing) matches the intended screen and control. Check uncertain targets in the rendered scenario. Sync with `node scripts/inline-assets.mjs <file>` and require exit 0 from `node scripts/inline-assets.mjs --check --require-core <file>`. For `--out`, check the output path.
- [ ] Open offline in a fresh tab without cached dependencies. Verify images, fonts, scripts and styles. Exercise the main flow, every actionable button, form drafts, filters, selections and dependent screens. Use realistic copy and in-page messages and confirmations.
- [ ] Check that startup leaves every menu, drawer, guide and review mode closed. Compare the toolbar with the [starter](../templates/starter.html). On desktop, check the brand, Pages and segmented view switch on the left, with Edit, Annotate, key hints, More tools and Settings on the right. On phones keep one row with Pages and all actions reachable.

## Camera, reload and Play

- [ ] Open a fresh tab in Play at the starting screen. Test `#view=canvas&page=home` with a valid page, then a missing page. After changing pages, panning and zooming below Fit, reload that same link. Confirm view, page and exact free pose resume. A fresh tab honors the link again. Blocked storage must allow normal startup.
- [ ] In Canvas check the bottom-left zoom buttons, percentage, divider and Fit icon. Click the percentage to restore 100%. Zoom out past Fit with minus and the wheel. Check sub-percent labels, cursor anchoring, the 150% cap, resizing and view switches. Fit must include all sections, visible fit children and any visual overview, allowing for open tools.
- [ ] Wheel in both directions over thumbnails below 29%. At 29% and above check native product scrolling and Ctrl/Meta + wheel zoom. Check iframe hit layers and review overlays for double handling. Play scrolls at every size.
- [ ] Reverse a transition midway, pan rapidly and switch views with input pending. Inspect frame intervals, connector alignment and the final pose. Pending input must not move the next view.
- [ ] Repeat with loading skeletons, review pins and a long notes list. Expect static placeholders at overview scale and animation in detail. After rapid page selections check the final page and number of live screens.
- [ ] Toggle views and sizes with nested scroll regions, an open dialog, edits and a form draft. Preserve the same DOM, current page, scroll offsets, dialog, drafts and state. Check previous/next at both ends and picker updates after product navigation.
- [ ] Click static content and the Play margin. Only visible, enabled controls in the active screen or topmost dialog briefly light up. Include embedded controls. Actions, scroll, navigation and entering review clear hints without stealing clicks.
- [ ] If Full view is enabled, verify the unscaled Back to preview button, Escape inside the product with dialog priority, and restoration of preview size and focus.

### Large prototypes

- [ ] Compare the same screens, controls and saved notes at normal speed and with CPU
  throttling. Time first use, first Canvas entry, uncached and cached page picks, and
  dense annotations. For rapid selection, report both the total and the wait after the
  last input. Repeat and report medians. Include the first opening of deferred panels.
- [ ] For [embedded archives](wiring.md#embedded-archives), alternate cold starts with and without the worker.
  Compare unthrottled time to real interaction and main-thread long tasks separately.
  Check whether CPU throttling affects both threads before interpreting slowdowns.
  Force worker denial, a partial result and a timeout. Verify one local retry and
  cleanup. After worker exit, use a real control and open an uncached screen offline.
  Check that bad data shows a load error and retired bundle URLs are revoked.
- [ ] At the first visible frame, check target identity and hit testing before any
  settling delay. Confirm the real target responds, pins follow scroll and scenario changes, and
  edited text survives reload. A thumbnail or dismissed loading overlay alone is insufficient.
- [ ] With saved preferences and notes, reload the local file repeatedly and reopen
  it in the same tab. Check the saved language and theme, notes, pins and edits.
  Count events at the host's normal first read or later. A diagnostic read at document
  start can itself cause Chrome to return empty storage. Compare with the original
  file in an isolated profile. Never clear or rewrite the journal to make a test pass.

## Theme and language

- [ ] Check Light, Dark and system appearance with English, Simplified Chinese and system language. Change system preferences and reload. Confirm separate choices persist per prototype when storage works. Test browser language order, Chinese variants and fallback to English.
- [ ] Check dynamic labels, titles, accessibility labels, summary and history headings. Compare AI and product summary previews in both languages. Preserve product screens, samples, authored labels, rules, guide content, notes, edits, AI field names and IDs.
- [ ] Switch in place with dialogs, drafts, filters, zoom, a guide step or review mode active. Menus must appear above drawers and remain reachable at narrow widths. Escape dismisses Settings or More tools first.

## Directory, flows and visual overview

- [ ] Switch views with the directory open. The panel closes, the Pages button stays visible and the current page is preserved. Check the view and Fit icons after changing languages on desktop.
- [ ] In Play select a page from the directory. Stay in Play, keep the scenario, and check the bottom picker and previous/next buttons. Switch back via the picker and check the current directory row. Group headings are read-only and Canvas zoom stays hidden.
- [ ] In Canvas, use only the top directory for page navigation. Fit a group including pages without routes, pan and select it again. Select a single page and navigate outside the group. Check stale filters clear.
- [ ] Check reciprocal tracks clear screen content and one another. Move a trigger off center, change zoom and scenarios, scroll and resize. Activate the line and label by pointer and keyboard. Both real endpoints must come into view and highlight, including with a drawer open.
- [ ] Trigger the route from the product. Check the matching highlight, boundary fallback for a missing target and omission of hidden screens. Dimmed routes stay in layout and cannot activate. Fit or an unknown filter restores all routes.
- [ ] Collapse and reopen the visual overview. Verify the product palette, type and control samples. Keep it left of the screens, clear of connectors, included in Fit and hidden in Play.

## Scenarios, sizes and walkthrough

- [ ] Use the native Play select to check realistic Normal data, an actionable Empty state, matching Loading skeletons and a working Error retry. Confirm the picker follows retry, custom states and guide preparation.
- [ ] Test a long heading at two sizes, the largest preset on a narrow host with the guide open, and web breakpoints where applicable. Verify actual content reflow, uniform fitting, reachable buttons, pins, badges and highlights. Return to Canvas and check both connector directions.
- [ ] Start the closed guide, move in both directions, skip rapidly across delayed steps and exit during preparation. Only the current step may change the visible target. Verify real controls still work, the target clears the guide, and exit, Canvas or review activation clears the highlight.

## Editing, annotations, history and phones

- [ ] Pick a real button with E and A. Neither action should trigger product behavior. Save and cancel edits, change scenarios and views, then reload. Verify replay, original and edited text in history, and normal product actions after leaving review.
- [ ] Hover a target, create a note, edit via its violet badge, revise, resolve, reopen and delete test notes. Confirm stable Note IDs and both versions in history after reload. Check pin visibility on scrolling and resizing. Test legacy color entries in full history only.
- [ ] With a long list, keep the export footer fixed while rows scroll. Compare **预览导出** and **复制给 AI** exactly. Include only open notes and direct text edits. Check history preview and copy include all events. When storage is blocked, verify history can still be copied.
- [ ] On a phone hide inline key hints. Check the four primary actions, Chinese IME, newline, Save, Cancel and keyboard dismissal. Keep the note input and Save visible above the software keyboard. One save creates one note.
- [ ] Exercise Enter for editing, Ctrl/Cmd+Enter for notes, click-away save and Escape cancellation. Empty descriptions must not save. With no draft, Escape closes records or exits the mode and restores toolbar focus.

## Requirements and product summary

- [ ] Open S, locate a rule and an amber badge in both views and check matching numbers. Confirm missing targets leave readable rules and screen clicks cannot trigger product actions. Switching to E or A closes the drawer.
- [ ] With summary data, compare the read-only preview and copied Markdown. Check copy confirmation and manual selection on clipboard failure. Without summary data, keep the rules-only drawer.
- [ ] Check page titles, all named routes regardless of filter, scenarios, rules, guide and optional changes. Omit empty sections, routes without endpoint titles, implementation details, personal feedback and internal IDs.

## Changelog and shortcuts

- [ ] Open C and verify version, optional date, counts and filters. Teal numbers stay stable across filters and views. Locate in both directions. Removed or unavailable items remain readable. Removed items have no pin.
- [ ] Open a revision at its original path and origin. Addressed open notes should await verification once per version, untouched open notes stay in the AI export, and earlier history remains available. Locate a change, close the drawer and exercise its control in Play.
- [ ] In a test journal, verify a failed check, revision of a pending note or reopening returns it to AI export. A pass resolves it. Reloading the same version must not requeue changes. Keep real verdicts for the reviewer.
- [ ] Check mutual exclusion among E, A, records, S, C and the guide. Clear old highlights and pins, block product actions during inspection and restore focus on Escape. Test guide arrow keys and Escape outside text entry.
- [ ] Check shortcuts during text entry, Chinese IME composition, repeated keys and modified shortcuts, including Cmd+C and Ctrl+C. Keep editing, copying and composition functional.

Report what was exercised, outstanding failures and any untested devices, storage contexts or interactions.
