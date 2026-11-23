# DESIGN.md — Shorts Desk (YouTube Automation by Grok Bots)

## 1. Design tokens (use only these in CSS)

```css
:root{
  --bg:#0B0B0C;        /* black background */
  --panel:#141416;     /* near-black panels */
  --raised:#1B1B1E;    /* inputs and controls on a panel */
  --line:#2A2A2E;      /* 1px hairline borders */
  --ink:#FFFFFF;       /* primary text */
  --muted:#A1A1AA;     /* secondary text */
  --red:#E5262B;       /* actions, active step, working eyes */
  --red-press:#B91C1F; /* pressed states */
  --done:#15803D;      /* green, "done" only */
  --warn:#B45309;      /* amber, warnings only */
  --radius:8px;
}
```

Red, white, black and grey only, plus green for "done" and amber for warnings. No other colors.

## 2. Reference (`design/reference.png`)

Main screen, 16:9, dark studio look: left sidebar with the app's own simple mark (a red rounded square with a white step-bracket, not a play button or any existing logo), a "Your workflow" checklist, a focused step editor, a 9:16 phone preview on the right, and a four-bot team row below the two columns. Each bot has a rounded-head robot avatar with two eye lights (red when working, white when idle) and one job detail: Writer a pen, Still a camera, Editor a film strip, Uploader an upload arrow.

## 3. Type & spacing

- Font: `system-ui, -apple-system, sans-serif`; sizes 32 (h1), 20 (h2), 14 (body, `tabular-nums`).
- Spacing steps of 8: 8, 16, 24, 32. One radius: 8px.
- Buttons: hover brightens, active shifts 1px with `--red-press` on primary, disabled at 45% opacity; focus ring `2px solid var(--red)`.
- Panels have empty, loading and error states; bots only show as working when the local server really runs a job.

## 4. Layout

- Desktop (≥850px): sidebar 240px; content grid steps left / preview right (minmax(0,1.55fr) 360px); bot team full-width below.
- 390px phone: single column stacked steps → preview → bots; no sideways scrolling; 44px touch targets.
