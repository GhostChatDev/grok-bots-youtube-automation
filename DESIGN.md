# DESIGN.md — Shorts Desk (YouTube Automation by Grok Bots)

## 1. Visual Reference (`design/reference.jpg`)
Shorts Desk is a dark, studio-grade YouTube Shorts automation workspace powered by four Grok bots (`Writer`, `Still`, `Editor`, `Uploader`) with YouTube Red accents:
- **App Shell**: Left sidebar (`240px` desktop, stacked top bar under `960px`) + main workspace with a top status header and a 2-column content grid (`minmax(0, 1.55fr) 360px` on desktop, single column on tablet and phone).
- **Left Column**:
  - **Your workflow**: 4-step interactive checklist (`01 Write your brief`, `02 Plan your first frame`, `03 Plan the motion`, `04 Prepare your title pack`) with a progress bar and per-step status pill (`In progress`, `Done`, `To do`).
  - **Active Step Editor**: Focused form card for the selected step with clear labels, helper prompt, and `Previous` / `Mark complete & continue` actions.
  - **Bot Pipeline & Job Activity**: Live Grok bot pipeline card under the step editor so the left column stays balanced with the right column and shows real job state for each bot.
- **Right Column**:
  - **Short preview (9:16)**: Vertical phone preview card with live brief/title preview and key metadata (`Vertical · 9:16`, `8 seconds`, `Manual only`).
  - **Meet your bots (THE TEAM)**: Compact 4-bot roster (`Writer`, `Still`, `Editor`, `Uploader`) with live status badges driven by the active step, local draft progress, and actual Grok job status (`Idle`, `Editing`, `Running`, `Ready`, `Attention`).
  - **Generate with Grok**: Paid xAI pipeline trigger (`POST /v1/jobs`), live quote & wallet balance (`/v1/quote`), `Check last job`, cost reconciliation when uncertain, and returned prompt/video/title-pack outputs.
  - **Make a local video**: Device-only 8-second vertical WebM canvas generator with optional first-frame image zoom.
  - **Your draft**: Local storage status, title-pack generator, JSON export, reset, and optional private recovery-code backup (`/v1/draft-backups`) so a second browser can restore only when given the user's secret recovery code.

## 2. Color Tokens (CSS Variables)
- `--bg: #101010` (studio carbon background)
- `--panel: #181818` (card surface)
- `--raised: #202020` (elevated control and input surface)
- `--line: #303030` (1px hairline border)
- `--ink: #f6f6f6` (primary text, >15:1 contrast on `--bg`)
- `--muted: #aaaaaa` (secondary text, >6.5:1 contrast on `--panel`)
- `--red: #ff3038` (YouTube Red primary accent, active step badge, progress fill, primary CTA)

## 3. Typography & Spacing Scale
- **Font Stack**: `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Type Scale** (strictly 3 sizes per visual system rules):
  - `32px` (`line-height: 1.15`, `letter-spacing: -0.03em`) — Hero heading (`h1`)
  - `20px` (`line-height: 1.25`) — Card titles and brand header (`h2`)
  - `14px` (`line-height: 1.5`, `font-variant-numeric: tabular-nums`) — Body copy, labels, badges, inputs, and buttons (`h3`, `body`)
- **Spacing Scale** (steps of 8px only): `8px`, `16px`, `24px`, `32px`
- **Corner Radius**: `--radius: 8px` across all cards, buttons, badges, and inputs.

## 4. Motion, States & Privacy Invariants
- **Transitions**: `160ms ease` on border color, background, transform, and progress width; `button:hover:not(:disabled)` brightens subtly, `button:active:not(:disabled)` translates `1px`, `:focus-visible` shows a `2px solid var(--red)` ring.
- **Bot Status Reflection**: Each bot (`Writer`, `Still`, `Editor`, `Uploader`) updates its status pill from actual state:
  - When a Grok server job is running/completed/failed, the bot pills show the real server job state (`Running`, `Complete`, `Failed`, `Ready`).
  - During local planning, each bot reflects whether its step has saved content, is currently active, or is completed.
- **Privacy by Default**: Drafts stay in `localStorage` / `IndexedDB` on the user's device. Cross-browser backup via `/v1/draft-backups` is strictly opt-in behind an explicit recovery code and is never exposed automatically to an unauthenticated browser.
