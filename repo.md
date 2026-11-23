The desk is one original Short per call, made by four Grok bots, priced before it starts. The files below are a repo you can commit. The site is a preview, not a live checkout.

xAI’s current Imagine models are `grok-imagine-image-2.0` at $0.06 per 1K medium image, and `grok-imagine-video-1.5-lite` at $0.03 per second at 720p, plus $0.01 for the still used as the first frame. [Imagine overview](https://docs.x.ai/developers/model-capabilities/imagine), [pricing](https://docs.x.ai/developers/pricing), read 2026-11-23. A typical 8-second Short is about $0.33 at xAI’s list price. This desk sells that call at $0.60. Prompt tokens are capped in the quote, not metered live.

Grok Bot’s own rule is the same line as before: a skill is the recipe, a routine is the timer, and publish stays behind approval. [Skills and routines](https://docs.x.ai/grok-bot/skills-routines-and-automations)

## Repo

Commit these as a new repository. Do not put a real key in it.

```md README.md
# Desk

One original marketing Short for a small business, per paid call.
Four Grok bots write the prompt, make the still, and animate it.
The desk never posts the file.

## Models

Pinned on purpose. Do not swap these without changing `src/rates.js`.

| Bot | Model | List price |
|---|---|---|
| Scout, Writer | grok-4.7 | token rates, capped at 2 cents inside a Short quote |
| Still | grok-imagine-image-2.0 | $0.06 per 1K medium image |
| Editor | grok-imagine-video-1.5-lite | $0.03 per second at 720p, plus $0.01 image input |

Prices checked 2026-11-23 against https://docs.x.ai/developers/pricing

## What a call does

1. Writer asks grok-4.7 for an original 8-second prompt. No copied video.
2. Still asks grok-imagine-image-2.0 for a 9:16 first frame.
3. Editor asks grok-imagine-video-1.5-lite to animate that frame, with audio.
4. The wallet is debited only after the video URL returns. A failure debits $0.

## Run the server

```bash
cp .env.example .env
npm install
npm test
npm start
```

`POST /v1/jobs` with `XAI_API_KEY` unset returns 503. It does not invent a video.

## Boundary

This is not a YouTube uploader. Publish, comment, and delete are not endpoints.
```

```txt .env.example
XAI_API_KEY=
XAI_BASE_URL=https://api.x.ai/v1
PORT=8787
MARKUP_NUMERATOR=9
MARKUP_DENOMINATOR=5
```

```gitignore .gitignore
node_modules/
.env
data/
*.mp4
*.png
```

```json package.json
{
  "name": "desk",
  "private": true,
  "type": "module",
  "scripts": {
    "start": "node src/server.js",
    "test": "node --test test/quote.test.js"
  },
  "engines": {
    "node": ">=20"
  }
}
```

```js src/rates.js
// List prices in cents. Source: https://docs.x.ai/developers/pricing
// Checked 2026-11-23. A price change belongs here, not in the UI.

export const MODELS = {
  prompt: "grok-4.7",
  still: "grok-imagine-image-2.0",
  video: "grok-imagine-video-1.5-lite"
};

export const LIST = {
  stillCents: 6,
  imageInputCents: 1,
  videoCentsPerSecond: 3,
  promptCapCents: 2
};

export const LIMITS = {
  duration: 8,
  resolution: "720p",
  aspect: "9:16",
  markupNumerator: 9,
  markupDenominator: 5
};

export function wholesaleCents() {
  return LIST.promptCapCents
    + LIST.stillCents
    + LIST.imageInputCents
    + LIST.videoCentsPerSecond * LIMITS.duration;
}

export function quoteCents() {
  const raw = wholesaleCents() * LIMITS.markupNumerator;
  return Math.ceil(raw / LIMITS.markupDenominator);
}
```

```js src/bots.js
import { MODELS, LIMITS } from "./rates.js";

const BASE = process.env.XAI_BASE_URL || "https://api.x.ai/v1";

function key() {
  const value = process.env.XAI_API_KEY;
  if (!value) {
    const error = new Error("XAI_API_KEY is missing");
    error.status = 503;
    throw error;
  }
  return value;
}

async function xai(path, body) {
  const response = await fetch(BASE + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + key()
    },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error?.message || "xAI request failed");
    error.status = 502;
    throw error;
  }
  return data;
}

export async function writePrompt(business) {
  const data = await xai("/responses", {
    model: MODELS.prompt,
    input: [
      {
        role: "system",
        content: "Write one original 8-second vertical ad prompt. No real person. No copied film. No logos you were not given. Return JSON with keys prompt and card."
      },
      {
        role: "user",
        content: business
      }
    ]
  });
  const text = data.output_text || data.output?.[0]?.content?.[0]?.text || "";
  return { model: MODELS.prompt, text };
}

export async function makeStill(prompt) {
  const data = await xai("/images/generations", {
    model: MODELS.still,
    prompt,
    aspect_ratio: LIMITS.aspect,
    resolution: "1k",
    quality: "medium",
    n: 1
  });
  const url = data.data?.[0]?.url;
  if (!url) throw Object.assign(new Error("Still returned no URL"), { status: 502 });
  return { model: MODELS.still, url };
}

export async function animate(prompt, imageUrl) {
  const started = await xai("/videos/generations", {
    model: MODELS.video,
    prompt,
    image: { url: imageUrl },
    duration: LIMITS.duration,
    aspect_ratio: LIMITS.aspect,
    resolution: LIMITS.resolution
  });
  const requestId = started.request_id;
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    const result = await fetch(BASE + "/videos/" + requestId, {
      headers: { "Authorization": "Bearer " + key() }
    }).then((response) => response.json());
    if (result.status === "done") {
      return { model: MODELS.video, url: result.video?.url, requestId };
    }
    if (result.status === "failed" || result.status === "expired") {
      throw Object.assign(new Error("Video generation failed"), { status: 502 });
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  throw Object.assign(new Error("Video timed out"), { status: 504 });
}
```

```js src/server.js
import { createServer } from "node:http";
import { quoteCents, MODELS } from "./rates.js";
import { writePrompt, makeStill, animate } from "./bots.js";

const jobs = new Map();
const wallets = new Map();

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/v1/quote") {
      return send(res, 200, { cents: quoteCents(), models: MODELS, posts: false });
    }
    if (req.method !== "POST" || req.url !== "/v1/jobs") {
      return send(res, 404, { error: "Not found" });
    }
    const idempotency = req.headers["idempotency-key"];
    if (!idempotency) return send(res, 400, { error: "Idempotency-Key required" });
    if (jobs.has(idempotency)) return send(res, 200, jobs.get(idempotency));

    const body = await readBody(req);
    const business = String(body.business || "").trim();
    if (business.length < 8 || business.length > 280) {
      return send(res, 400, { error: "Business description must be 8 to 280 characters" });
    }

    const user = String(req.headers["x-user"] || "demo");
    const price = quoteCents();
    const balance = wallets.get(user) ?? 0;
    if (balance < price) return send(res, 402, { error: "Balance short", cents: price });
    wallets.set(user, balance - price);

    try {
      const written = await writePrompt(business);
      const still = await makeStill(written.text);
      const video = await animate(written.text, still.url);
      const job = {
        id: idempotency,
        cents: price,
        models: MODELS,
        still: still.url,
        video: video.url,
        status: "drafted"
      };
      jobs.set(idempotency, job);
      return send(res, 201, job);
    } catch (error) {
      wallets.set(user, (wallets.get(user) ?? 0) + price);
      return send(res, error.status || 502, { error: "Generation failed. Debit reversed." });
    }
  } catch {
    return send(res, 400, { error: "Bad request" });
  }
});

if (process.argv[1] && process.argv[1].endsWith("server.js")) {
  server.listen(process.env.PORT || 8787);
}

export { server };
```

```js test/quote.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { quoteCents, wholesaleCents } from "../src/rates.js";

test("an 8 second Short quotes 60 cents", () => {
  assert.equal(wholesaleCents(), 33);
  assert.equal(quoteCents(), 60);
});
```

```md skills/writer.md
---
name: desk-writer
description: Write one original 8-second vertical ad prompt for a small business.
---

# Writer

Use grok-4.7. Return one prompt and one 6-word card.
The film is original. No real person, no copied clip, no logo the business did not supply.
Do not render. Hand the prompt to Still.
```

```md skills/still.md
---
name: desk-still
description: Make one 9:16 first frame with Grok Imagine Image.
---

# Still

Use grok-imagine-image-2.0, 1K, medium, 9:16, one image.
The frame must be usable as the first frame of an 8-second Short.
Do not animate. Hand the URL to Editor.
```

```md skills/editor.md
---
name: desk-editor
description: Animate the still into one 8-second 720p Short with Grok Imagine Video.
---

# Editor

Use grok-imagine-video-1.5-lite. Duration 8. Resolution 720p. Aspect 9:16.
The still is the first frame. Audio stays on.
Poll until done, failed, or 10 minutes. Do not upload.
```

```md skills/uploader.md
---
name: desk-uploader
description: Write the title pack. Never publish.
---

# Uploader

Write a title under 60 characters, a description, and a pinned-comment draft.
Status is always drafted. There is no publish tool.
```

## The desk

Feeling: a film floor, not a form. Motion only. No 3D. The play is the bot rail lighting in order, once, while a call runs.

The phone frame is the product. Generate stays disabled until the business line is filled. The quote is $0.60, from the same integer formula as `src/rates.js`. A short balance returns the refusal state and does not pretend a file exists. This page does not call xAI.

```html desk.html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Desk</title>
<style>
  :root {
    --paper: #f4f1ea;
    --ink: #1c1917;
    --muted: #57534e;
    --line: #d6d3d1;
    --card: #fffcf7;
    --accent: #9a3412;
    --accent-ink: #fff7ed;
    --radius: 8px;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font: 14px/1.45 system-ui, sans-serif;
    color: var(--ink);
    background: var(--paper);
  }
  main { max-width: 960px; margin: 0 auto; padding: 24px 16px 32px; }
  h1 { font-size: 32px; line-height: 1.1; margin: 0 0 8px; font-weight: 650; }
  h2 { font-size: 20px; line-height: 1.2; margin: 0 0 8px; font-weight: 650; }
  p { margin: 0; }
  .lede { max-width: 38em; color: var(--muted); }
  .layout { display: grid; gap: 16px; margin-top: 24px; }
  .phone {
    background: var(--ink);
    color: var(--card);
    border-radius: 24px;
    padding: 16px;
    min-height: 560px;
    display: flex;
    flex-direction: column;
  }
  .top { display: flex; justify-content: space-between; align-items: baseline; }
  .brand { font-size: 20px; font-weight: 650; }
  .screen {
    margin-top: 16px;
    background: #292524;
    border-radius: var(--radius);
    min-height: 320px;
    position: relative;
    overflow: hidden;
  }
  .frame {
    position: absolute;
    inset: 24px 48px;
    border-radius: var(--radius);
    background:
      linear-gradient(160deg, #44403c 0%, #1c1917 70%);
  }
  .card-text {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: 24px;
    font-size: 20px;
    font-weight: 650;
  }
  .bots { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 16px; }
  .bot { border: 1px solid #44403c; border-radius: var(--radius); padding: 8px; }
  .bot strong { display: block; }
  .bot span { color: #a8a29e; }
  .bot.on { border-color: #fdba74; }
  .panel {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 16px;
  }
  label { display: block; font-weight: 650; margin: 16px 0 8px; }
  textarea, button {
    width: 100%;
    border-radius: var(--radius);
    font: inherit;
  }
  textarea {
    border: 1px solid var(--line);
    padding: 8px 16px;
    min-height: 96px;
    color: var(--ink);
    background: white;
  }
  .actions { display: flex; gap: 8px; margin-top: 16px; }
  button {
    border: 1px solid var(--line);
    background: white;
    padding: 8px 16px;
    cursor: pointer;
  }
  button.primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  button:hover { filter: brightness(0.97); }
  button:active { transform: translateY(1px); }
  button:disabled { opacity: 0.45; cursor: not-allowed; filter: none; transform: none; }
  .quote { font-size: 20px; font-variant-numeric: tabular-nums; margin-top: 16px; }
  .note { color: var(--muted); margin-top: 8px; }
  .state { margin-top: 16px; padding: 16px; border-radius: var(--radius); background: #f5f5f4; }
  .state.error { background: #fff1f2; }
  .hide { display: none; }
  @media (min-width: 800px) {
    .layout { grid-template-columns: 360px 1fr; align-items: start; }
  }
  @media (prefers-reduced-motion: reduce) {
    button { transition: none; }
  }
</style>
</head>
<body>
<main>
  <h1>Four Grok bots. One Short.</h1>
  <p class="lede">A small business types one line. Writer, Still, and Editor make an original 8-second film. Uploader writes the title and stops. Nothing is posted.</p>
  <div class="layout">
    <section class="phone" aria-label="Phone preview">
      <div class="top">
        <div class="brand">Desk</div>
        <div id="balance">$5.00</div>
      </div>
      <div class="screen">
        <div class="frame" id="frame"></div>
        <div class="card-text" id="card">Your line becomes the card.</div>
      </div>
      <div class="bots" id="bots">
        <div class="bot" data-bot="writer"><strong>Writer</strong><span>grok-4.7</span></div>
        <div class="bot" data-bot="still"><strong>Still</strong><span>Imagine Image</span></div>
        <div class="bot" data-bot="editor"><strong>Editor</strong><span>Imagine Video</span></div>
        <div class="bot" data-bot="uploader"><strong>Uploader</strong><span>draft only</span></div>
      </div>
    </section>
    <section class="panel">
      <h2>New call</h2>
      <p>8 seconds · 9:16 · 720p · Grok Imagine Video 1.5 Lite</p>
      <label for="business">Business</label>
      <textarea id="business" maxlength="280" placeholder="Ghost Chat. A quiet desk app for people who want one clear answer, not ten tabs."></textarea>
      <p class="quote" id="quote">Quote $0.60</p>
      <p class="note" id="note">Frozen before the call. A failed job debits $0.</p>
      <div class="actions">
        <button class="primary" id="go" type="button">Generate</button>
        <button id="add" type="button">Add $5</button>
      </div>
      <div class="state hide" id="loading">Writer is drafting the prompt.</div>
      <div class="state hide" id="empty">No film yet. One call makes one original Short.</div>
      <div class="state error hide" id="error"></div>
      <div class="state hide" id="done"></div>
    </section>
  </div>
</main>
<script>
(function () {
  var PRICE = 60;
  var balance = 500;
  var busy = false;
  var order = ["writer", "still", "editor", "uploader"];
  var lines = [
    "Writer is drafting the prompt.",
    "Still is making the first frame.",
    "Editor is animating 8 seconds.",
    "Uploader wrote the title. Not posted."
  ];

  function money(cents) { return "$" + (cents / 100).toFixed(2); }
  function show(id, on) { document.getElementById(id).classList.toggle("hide", !on); }
  function paint() {
    var text = document.getElementById("business").value.trim();
    var short = balance < PRICE;
    document.getElementById("balance").textContent = money(balance);
    document.getElementById("go").disabled = busy || short || text.length < 8;
    document.getElementById("add").disabled = busy;
    document.getElementById("note").textContent = short
      ? "Balance is short. Add funds. No bot is called."
      : "Frozen before the call. A failed job debits $0.";
  }
  function light(name) {
    document.querySelectorAll(".bot").forEach(function (bot) {
      bot.classList.toggle("on", bot.getAttribute("data-bot") === name);
    });
  }

  document.getElementById("business").addEventListener("input", function (event) {
    var text = event.target.value.trim();
    document.getElementById("card").textContent = text
      ? text.slice(0, 42)
      : "Your line becomes the card.";
    paint();
  });
  document.getElementById("add").addEventListener("click", function () {
    balance += 500;
    show("error", false);
    paint();
  });
  document.getElementById("go").addEventListener("click", function () {
    if (balance < PRICE) {
      show("error", true);
      document.getElementById("error").textContent = "Balance short. Nothing was generated.";
      return;
    }
    busy = true;
    show("empty", false);
    show("error", false);
    show("done", false);
    show("loading", true);
    paint();
    var step = 0;
    light(order[0]);
    var timer = setInterval(function () {
      step += 1;
      if (step < order.length) {
        light(order[step]);
        document.getElementById("loading").textContent = lines[step];
        return;
      }
      clearInterval(timer);
      balance -= PRICE;
      busy = false;
      show("loading", false);
      document.getElementById("done").textContent = "Drafted. grok-imagine-video-1.5-lite · 8s · debited $0.60. Upload stays yours.";
      show("done", true);
      paint();
    }, 700);
  });

  show("empty", true);
  paint();
})();
</script>
</body>
</html>
```

## Still wrong

- The page is a preview. It does not take money or call xAI.
- `src/bots.js` follows the documented video poll. The text-response field path needs one live call before you trust it.
- Wallets in `src/server.js` are memory only. A restart forgets them.
- I could not press the buttons in a real browser from here.

Lesson: A model name in the corner did not prove which bot was working.
Rule: Light one bot at a time, in the order the call actually runs, and name the model on that step.
Applies to: web
