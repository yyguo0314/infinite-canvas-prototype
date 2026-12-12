<p align="center">
  <img src="assets/icon.svg" width="64" height="64" alt="infinite-canvas-prototype">
</p>

<h1 align="center">infinite-canvas-prototype</h1>

<p align="center">
  Build and refine interactive product prototypes in a single HTML file. This agent skill helps product and engineering teams review screen flows, states, business rules, and changes between versions together.
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

---

## Why This Skill

- **Zero build step** — Open a single, self-contained `.html` file in any modern browser. No server is required.
- **Product reviews and design handoff** — Review the visual style, screen flows, edge cases, business rules, and changes between versions in one place.
- **Lower token use** — Reuse the modules in [`assets/`](assets/) and sync them with a dependency-free Node.js script to avoid regenerating the same code on every iteration.

## Features

- **Infinite Canvas** — Pan and zoom on a dot grid, browse grouped screens in the floating **Page Directory**, and collapse the **Style Overview** card. Use the **Flow Filter** to focus on one business flow. Other connectors fade in place. Click a line or label to highlight both endpoints.
- **Interactive Play Mode** — Screens share in-memory state. Use the **Viewport Switcher** to compare text wrapping and control spacing at different phone sizes or web breakpoints. The screen reflows at the selected size and scales to fit. Canvas screens and connectors stay in place. Click a static area to highlight available controls or start a guided **Walkthrough**.
- **Scenario Switcher** — Switch between **Normal**, **Empty**, **Loading**, and retryable **Error** states, or add product-specific scenarios.
- **Mutually exclusive review modes**
  - **Edit (`E`)** — Edit text in place. Changes are logged and reapplied when screens render again.
  - **Annotate (`A`)** — Attach notes to DOM elements, track revisions, resolutions, and deletions, and export feedback as Markdown for an AI agent.
  - **Specs (`S`)** — Attach business rules and edge cases to screen elements. Use the drawer footer to preview or copy a **Product Summary** in Markdown for requirements documents and review notes.
  - **Changelog (`C`)** — Review what changed and why. Visible additions and updates get `Δ` badges. Removed items appear only in the drawer list. Pass the same release data to the product summary to include the changelog.

## Try the Demo

Download [`yiyue-prototype.html`](yiyue-prototype.html) and open it directly in a modern browser. No dependencies are required. In **Canvas**, explore the screen groups, page directory, and style overview.

Choose **前往我的** (Go to Profile) or **返回推荐** (Back to Feed) beside the zoom controls. Click the matching line or label to locate both endpoints. Choose **全部** (All) to restore both directions.

In **Play**, switch between **375 × 812**, **390 × 844** (default), and **430 × 932**. Open an article and compare its headline and action buttons across sizes. Try the five-step walkthrough, recover from the error state, and test the four review modes with `E`, `A`, `S`, and `C`.

The current browser saves notes and edit history in local storage. The HTML file itself contains no personal notes. Export the Markdown to share feedback. Storage policies for local files (`file://`) vary by browser.

## Installation

[Download the latest ZIP](https://github.com/yyguo0314/infinite-canvas-prototype/releases/latest/download/infinite-canvas-prototype.zip)

### Option 1 · Skills CLI (Recommended)

The CLI requires Node.js (22.20+ recommended). It installs into the current project by default. Add `-g` for a global installation.

```sh
npx skills add yyguo0314/infinite-canvas-prototype
```

### Option 2 · Manual `git clone`

Manual installation requires only Git. Choose the skills directory for your agent.

```sh
# Codex and agents that use the shared skills directory
git clone https://github.com/yyguo0314/infinite-canvas-prototype.git ~/.agents/skills/infinite-canvas-prototype

# Claude Code
git clone https://github.com/yyguo0314/infinite-canvas-prototype.git ~/.claude/skills/infinite-canvas-prototype

# Codex compatibility path
git clone https://github.com/yyguo0314/infinite-canvas-prototype.git ~/.codex/skills/infinite-canvas-prototype
```

## Bundling & Iterating on Prototypes

[`scripts/inline-assets.mjs`](scripts/inline-assets.mjs) uses only built-in Node.js modules. No `npm install` is needed. It syncs code from [`assets/`](assets/) only inside matching `@inline` / `@end-inline` blocks. Wrap existing inline code in both markers before syncing. Keep prototype logic, stable IDs, and embedded images outside these blocks.

For a new prototype, place each placeholder on its own line inside a dedicated `<style>` or `<script>` tag. The first run expands empty placeholders and adds the matching `@end-inline` markers.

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

Run the sync command for your workflow, then use `--check` on the file you plan to share. This read-only check exits with a nonzero status if a block is stale or a marker is invalid.

```sh
# Sync and check the original file
node scripts/inline-assets.mjs yiyue-prototype.html
node scripts/inline-assets.mjs --check yiyue-prototype.html

# Or write and check a separate file, leaving the original untouched
node scripts/inline-assets.mjs yiyue-prototype.html --out review.html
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
| `Esc` | Discard the current text or note draft first. With no draft, close the active drawer, review mode, directory, or walkthrough and return focus to its button. |

## Repository Structure

```text
.
├── SKILL.md                  # Skill instructions, architecture rules, and integration guides
├── README.md                 # Documentation (English, default)
├── README.zh-CN.md           # Documentation (Simplified Chinese)
├── scripts/
│   └── inline-assets.mjs     # Zero-dependency single-file HTML asset bundler & checker
├── assets/                   # Reusable zero-dependency CSS/JS modules
│   ├── icon.svg              # Skill icon
│   ├── canvas-nav.{js,css}   # Canvas sections & page directory
│   ├── flows.{js,css}        # Bidirectional flow connectors & endpoint focus
│   ├── style-overview.{js,css} # Collapsible visual overview card
│   ├── preview-hints.{js,css}  # Static-click interactive control hints in Play
│   ├── viewport-switcher.{js,css} # Phone sizes & web breakpoints in Play
│   ├── walkthrough.{js,css}  # Guided Play walkthrough bar
│   ├── review.{js,css}       # Copy editing (E) & persistent DOM annotations (A)
│   ├── specs.{js,css}        # Requirements mode (S) & product summary export
│   └── changelog.{js,css}    # Iteration change highlights (C)
└── yiyue-prototype.html      # Full standalone interactive demo prototype
```

For full authoring and wiring conventions, see [`SKILL.md`](SKILL.md).
