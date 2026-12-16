<p align="center">
  <img src="assets/icon.svg" width="64" height="64" alt="prototype-design">
</p>

<h1 align="center">prototype-design</h1>

<p align="center">
  Build and refine interactive product prototypes in a single HTML file. This agent skill helps product and engineering teams review screen flows, states, business rules, and changes between versions together.
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="https://yyguo0314.github.io/prototype-design-site/">Website</a> · <a href="https://yyguo0314.github.io/prototype-design-site/#demo">Live demo</a> · <a href="#install-or-update">Install or update</a>
</p>

[![Save a destination in the travel app, annotate the save button, and check that the redesigned button still works](docs/usage-en.webp)](docs/usage-en.mp4)

<p align="center">
  <a href="docs/usage-en.mp4">Watch the full demo (48 seconds, MP4)</a> · At 0:23, see how to add a note and ask AI to revise the button.
</p>

---

## Why This Skill

- **Zero build step** — Open a single, self-contained `.html` file in any modern browser. No server is required.
- **Product reviews and design handoff** — Review the visual style, screen flows, edge cases, business rules, and changes between versions in one place.
- **Lower token use** — Reuse the modules in [`assets/`](assets/) and sync them with a dependency-free Node.js script to avoid regenerating the same code on every iteration.

## Features

New tabs open in Play unless the link specifies a different view or screen. **Reloading the same tab** restores the last view and screen, including zoom and pan in Infinite Canvas, when browser session storage is available.

Use **Pages** and the **Infinite Canvas / Play** switch on the left. **Edit**, **Annotate**, **⋯** and **Settings** stay on the right. Open **⋯** for Notes, Specs and Changes. In Play, this menu also offers viewport sizes and a guided walkthrough.

- **Infinite Canvas** — Click the percentage at bottom left to reset zoom to 100%. Use **Fit** to see all pages, then keep zooming out if needed. Below 29%, scrolling over a screen zooms the canvas. At 29% or above it scrolls the screen. Hold Ctrl or ⌘ to zoom over a screen at any scale.
- **Page Directory** — Open **Pages** in either view. In Play, choosing a page updates the preview and bottom picker. In Canvas, focus an individual page or select a group to frame its pages and dim unrelated connectors. **Fit** clears the filter and restores the overview. Click a line or label to highlight both endpoints.
- **Theme and language** — Open Settings at the top right in Canvas or Play. Choose Light, Dark or System and Simplified Chinese, English or System. Both settings start on System and are saved independently. The first supported browser language wins, with English as the fallback. Product designs, authored text and notes stay intact.
- **Interactive Play Mode** — Switch between Canvas and Play without losing the active screen, scroll position, form drafts or product state during the session. Change the viewport size to compare text wrapping and control spacing at different phone sizes or web breakpoints. Click a static area to highlight available controls.
- **Play navigation** — Use the bottom page picker or the previous and next buttons to change screens. The adjacent scenario dropdown offers **Normal**, **Empty**, **Loading**, retryable **Error** and product-specific scenarios.
- **Mutually exclusive review modes**
  - **Edit (`E`)** — Edit text in place. Changes are logged and reapplied when screens render again.
  - **Annotate (`A`)** — Attach notes to elements. Note badges appear only while annotating or viewing Notes. **Copy for AI** exports open notes with stable IDs, targets, original feedback and the direct text edit log.
  - **Specs (`S`)** — Attach business rules and edge cases to screen elements. Use the drawer footer to preview or copy a **Product Summary** in Markdown for requirements documents and review notes.
  - **Changelog (`C`)** — Review what changed and why. Visible additions and updates have teal badges numbered to match the drawer. Removed items appear only in the drawer list. Pass the same release data to the product summary to include the changelog.

### Revise and verify individual notes

1. Copy the Markdown from **Notes** and tell your agent which notes to address. The agent adds their IDs to `noteIds` on the corresponding changelog items. [Integration example](SKILL.md#wire-the-changelog-into-the-html接入本轮变更)
2. Reopen the same file in your browser. Expand a note marked **To verify** to see what changed and why. Select **Show change** to try the control. Removed items show the reason for removal. Use **More** to edit or delete the note.
3. Return to **Notes** and choose **Pass** or **Needs work** for each revision. Passing resolves the note. A failed check puts it back in the next AI export. **History** retains the changes and results across revisions.

Notes and edit history live in browser storage. Keep the same browser profile, file path and prototype ID. Sharing the HTML includes the changelog and reference IDs. Personal feedback and verification history stay in the browser. Storage policies for local files (`file://`) vary by browser.

## Install or update

[Choose your agent](https://yyguo0314.github.io/prototype-design-site/#install) · [Download the latest ZIP](https://github.com/yyguo0314/prototype-design/releases/latest/download/prototype-design.zip) · [Release history](https://github.com/yyguo0314/prototype-design/releases)

### Option 1 · Latest release (recommended)

With Node.js 22.20.0 or later, run this command to install globally for Codex. Run it again to update or migrate from an extracted ZIP.

```sh
npx skills@latest add https://github.com/yyguo0314/prototype-design/releases/latest/download/prototype-design.zip -g -a codex --copy
```

For Claude Code or Cursor, replace `codex` with `claude-code` or `cursor`. For a project installation, run the command in the project without `-g` each time. Open a new conversation after updating. Existing HTML files keep their embedded components until you sync them.

If you used the previous name, install `prototype-design`, check that it appears in your agent, then disable the old skill to avoid duplicate entries. Back up any local edits first.

Check `metadata.version` in the installed `SKILL.md`. To roll back, replace the URL with the ZIP asset link from the desired release. Run the command above again to resume tracking the latest release.

### Option 2 · Follow the development branch with Git

Choose one directory for your agent. To update, run `git pull --ff-only` inside the clone.

```sh
# Codex and agents that use the shared skills directory
git clone https://github.com/yyguo0314/prototype-design.git ~/.agents/skills/prototype-design

# Claude Code
git clone https://github.com/yyguo0314/prototype-design.git ~/.claude/skills/prototype-design

# Codex compatibility path
git clone https://github.com/yyguo0314/prototype-design.git ~/.codex/skills/prototype-design
```

## Bundling & Iterating on Prototypes

Describe the product or change in your own words. The agent can infer screens and groups without an annotation export. These commands are also available for manual use.

```sh
node scripts/inline-assets.mjs --init prototype.html --title "Orders" --size 1440x900 --group "Sales" --screen list=Orders --screen detail=Details
node scripts/inline-assets.mjs --check --require-core prototype.html
```

`--init` creates a new offline file with a unique identity, toolbar, review tools and linked navigation. It refuses to replace existing files. Fill product styles, screen content, state and interactions at the printed locations. Repeat `--group` and `--screen` in order. The [two-screen example](templates/starter.html) still works with `templates/starter.html --out example.html`. For large embedded gzip data, opt in to the [background archive reader](references/wiring.md#embedded-archives).

### Read only the code you need

Run one [read-only query](references/upgrade.md#inspect-before-editing) from the skill directory. With no extra options, `--view` lists screen IDs and source lines. If you know the target, go straight to it.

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

Omit the term after `--styles` or `--logic` for an overview. [Trace shared styles or business logic](references/upgrade.md#global-design-and-business-changes) and read related ranges together. Verify dynamic references in the browser.

Save the **Copy for AI** Markdown as `feedback.md`. The query locates code. Check the original feedback before editing. For ambiguous or dynamic references, use the source line numbers from the result, e.g. `--lines 1048-1056` or `--lines 1054`. Use `--full` for the previous folded view. Never overwrite the HTML with query output.

### Sync embedded assets

[`scripts/inline-assets.mjs`](scripts/inline-assets.mjs) uses only built-in Node.js modules. No `npm install` is needed. It syncs code from [`assets/`](assets/) only inside matching `@inline` / `@end-inline` blocks. Wrap existing inline code in both markers before syncing. Keep prototype logic, stable IDs, and embedded images outside these blocks.

For a new prototype, place each placeholder on its own line inside a dedicated `<style>` or `<script>` tag. The first run expands empty placeholders and adds the matching `@end-inline` markers.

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

Place the preferences script in the document head and the other scripts after the markup. To [upgrade an existing prototype](references/upgrade.md#replace-obsolete-host-controls), match the [template's header and zoom bar](templates/starter.html) and follow the [toolbar wiring guide](references/wiring.md#preferences). The sync script only updates marked assets and leaves host markup and product logic intact.

Replace `prototype.html` with the path to your prototype. Run the sync command for your workflow, then use `--check` on the file you plan to share. This read-only check exits with a nonzero status if a block is stale or a marker is invalid.

```sh
# Sync and check the original file
node scripts/inline-assets.mjs prototype.html
node scripts/inline-assets.mjs --check prototype.html

# Or write and check a separate file, leaving the original untouched
node scripts/inline-assets.mjs prototype.html --out review.html
node scripts/inline-assets.mjs --check review.html
```

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `E` | Toggle in-place copy **Edit** mode |
| `A` | Toggle persistent DOM **Annotate** mode |
| `S` | Toggle **Requirements (Specs)** mode and product summary drawer |
| `C` | Toggle **Changelog** highlight mode (`Cmd+C` / `Ctrl+C` are never intercepted) |
| `←` / `→` | Move between steps while Play **Walkthrough** is active |
| `Esc` | Close More tools or Settings first, then discard the current draft on the next press. With no draft, close the active drawer, review mode, directory, or walkthrough and return focus to its button. |

## Preparing a release

Set `metadata.version` in [SKILL.md](SKILL.md) to `X.Y.Z`. Increment the patch for fixes, the minor for compatible features, and the major for breaking changes. Build the ZIP and verify its contents and bundled components with Node.js, `zip`, `unzip` and `diff`.

```sh
sh scripts/package-skill.sh
sh scripts/package-skill.sh --check
```

Compare the target commit with the previous stable release. Summarize the user-facing changes in one Markdown file with two headings, `## 简体中文` followed by `## English`. Cover the same changes in both sections and use `###` for subheadings. The [website](https://yyguo0314.github.io/prototype-design-site/#changelog) shows the section matching its current language.

Save the notes as `release-notes.md`. At the release commit, create an annotated tag with `VERSION` set to `metadata.version` (without the `v`). Use `--cleanup=verbatim` to preserve Markdown headings that Git would otherwise strip as comments.

```sh
git tag -a "v${VERSION:?}" --cleanup=verbatim -F release-notes.md
```

The [release workflow](.github/workflows/release.yml) runs checks on `main` and on manual runs. Pushing the new tag publishes its notes and the tagged commit’s `prototype-design.zip` for the website and CLI. To add a translation to an existing release, edit its GitHub Release description directly.

## Repository Structure

```text
.
├── SKILL.md                  # Skill instructions, architecture rules, and integration guides
├── README.md                 # Documentation (English, default)
├── README.zh-CN.md           # Documentation (Simplified Chinese)
├── references/               # Wiring, migration and verification guides
├── templates/starter.html    # Minimal Play and Canvas example
├── scripts/
│   ├── package-skill.sh      # Build and verify the release ZIP
│   ├── inline-assets.mjs     # Create, inspect, bundle and verify prototypes
│   ├── init.mjs              # Prepare named screens and groups from the starter
│   ├── style-view.mjs        # Locate shared styles and variable references
│   └── logic-view.mjs        # Trace state, actions and function calls
├── assets/                   # Reusable zero-dependency CSS/JS modules
│   ├── icon.svg              # Skill icon
│   ├── archive.js            # Optional gzip reader with local fallback
│   ├── preferences.{js,css} # Toolbar, theme and language settings
│   ├── camera.{js,css}       # Canvas zoom, pan and scroll retention
│   ├── canvas-nav.{js,css}   # Canvas sections & page directory
│   ├── flows.{js,css}        # Bidirectional flow connectors & endpoint focus
│   ├── style-overview.{js,css} # Collapsible visual overview card
│   ├── preview-hints.{js,css}  # Static-click interactive control hints in Play
│   ├── viewport-switcher.{js,css} # Phone sizes & web breakpoints in Play
│   ├── walkthrough.{js,css}  # Guided Play walkthrough bar
│   ├── review.{js,css}       # Copy editing (E) & persistent DOM annotations (A)
│   ├── specs.{js,css}        # Requirements mode (S) & product summary export
│   └── changelog.{js,css}    # Iteration change highlights (C)
└── docs/                     # Walkthrough, animated preview and decision records
```

For full authoring and wiring conventions, see [`SKILL.md`](SKILL.md).
