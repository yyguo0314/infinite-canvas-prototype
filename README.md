<p align="center">
  <img src="assets/icon.svg" width="64" height="64" alt="infinite-canvas-prototype">
</p>

<h1 align="center">infinite-canvas-prototype</h1>

<p align="center">
  Build and refine interactive product prototypes in a single HTML file. This agent skill helps product and engineering teams review screen flows, states, business rules, and changes between versions together.
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="https://yyguo0314.github.io/infinite-canvas-prototype-site/">Website</a> · <a href="https://yyguo0314.github.io/infinite-canvas-prototype-site/#demo">Live demo</a> · <a href="#install-or-update">Install or update</a>
</p>

[![Open a destination, save it, and check the updated collection in Play mode](docs/usage.webp)](docs/usage.mp4)

<p align="center">
  <a href="docs/usage.mp4">Watch the 24-second walkthrough (MP4)</a>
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

The current browser saves notes and edit history in local storage. The HTML file itself contains no personal notes. Export the Markdown to share feedback. Storage policies for local files (`file://`) vary by browser.

## Install or update

[Choose your agent](https://yyguo0314.github.io/infinite-canvas-prototype-site/#install) · [Download the latest ZIP](https://github.com/yyguo0314/infinite-canvas-prototype/releases/latest/download/infinite-canvas-prototype.zip) · [Release history](https://github.com/yyguo0314/infinite-canvas-prototype/releases)

### Option 1 · Latest release (recommended)

With Node.js 22.20.0 or later, run this command to install globally for Codex. Run it again to update or migrate from an extracted ZIP.

```sh
npx skills@latest add https://github.com/yyguo0314/infinite-canvas-prototype/releases/latest/download/infinite-canvas-prototype.zip -g -a codex --copy
```

For Claude Code or Cursor, replace `codex` with `claude-code` or `cursor`. For a project installation, run the command in the project without `-g` each time. Open a new conversation after updating. Existing HTML files keep their embedded components until you sync them.

Check `metadata.version` in the installed `SKILL.md`. To roll back, replace the URL with the ZIP asset link from the desired release. Run the command above again to resume tracking the latest release.

### Option 2 · Follow the development branch with Git

Choose one directory for your agent. To update, run `git pull --ff-only` inside the clone.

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
| `Esc` | Discard the current text or note draft first. With no draft, close the active drawer, review mode, directory, or walkthrough and return focus to its button. |

## Preparing a release

Set `metadata.version` in [SKILL.md](SKILL.md) to `X.Y.Z`. Increment the patch for fixes, the minor for compatible features, and the major for breaking changes. Build the ZIP and verify its contents and bundled components with Node.js, `zip`, `unzip` and `diff`.

```sh
sh scripts/package-skill.sh
sh scripts/package-skill.sh --check
```

The [release workflow](.github/workflows/release.yml) validates changes on `main` and manual runs. Pushing a new matching tag such as `v1.0.0` publishes `infinite-canvas-prototype.zip` from the tagged commit. Use an annotated tag for release notes. The website and CLI use this same asset.

## Repository Structure

```text
.
├── SKILL.md                  # Skill instructions, architecture rules, and integration guides
├── README.md                 # Documentation (English, default)
├── README.zh-CN.md           # Documentation (Simplified Chinese)
├── scripts/
│   ├── package-skill.sh      # Build and verify the release ZIP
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
└── docs/                     # README video and animated preview
```

For full authoring and wiring conventions, see [`SKILL.md`](SKILL.md).
