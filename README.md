# Ghost Video Agent

An AI-assisted video studio for TikTok and YouTube built on this repository's existing Shorts Desk tooling. It walks one idea through research, scripting, shot listing, media, review, approval, publishing prep, comment drafts and analytics — as a project workflow with saved state.

## Run it

Requires Node.js 22.13+ (the `node:sqlite` module) and FFmpeg on PATH for rendering.

```sh
npm install
cp .env.example .env   # placeholders only; never commit the real .env
npm start              # serves the studio on PORT (default 8787, localhost only)
npm test               # SQLite-backed tests: persistence, approval invalidation, demo-mode refusals
```

The studio UI lives at the served root; the original Shorts Desk page and API remain available (see below). Project data persists in SQLite at `STUDIO_DATA_PATH` (default `data/studio.sqlite`), so refreshing the browser or restarting the server keeps your work. The legacy desk keeps its own `DATA_PATH` (default `data/desk.sqlite`).

## What is real, mock, and not connected

- **Real:** project CRUD, research notes with per-source verification status, editable script/shot list/captions, approval states (editing approved content or changing the destination invalidates the approval), a global publish/reply pause, and demo-mode guards — demo mode refuses paid calls, publishing, and comment sends with a 409, verified by tests.
- **Mock adapters (clearly labeled `mock`):** media generation, publishing and comment fetch. They return stored demo data and perform no network calls.
- **Not connected:** real Grok/xAI media generation, YouTube Data API OAuth upload/comments, TikTok direct publishing, FFmpeg render jobs. The server answers `503 not_connected` for these; `PHASE2.md` documents the build-out. No fake success message is ever shown.

## Environment variables (placeholders in `.env.example`)

`PORT`, `DATA_PATH`, `STUDIO_DATA_PATH`, `XAI_API_KEY` (server-side only), `XAI_SPEND_CAP_TICKS`, `INITIAL_BALANCE_CENTS`. Generation may cost money: every paid request requires explicit approval in the UI, and the estimated cost is shown only when the provider actually reports one — otherwise it says "unknown".

## Security

API keys and any future OAuth tokens live in server environment variables only — never in the page, the repo, or a committed `.env`. Publishing uses official APIs only: no browser automation, unofficial endpoints, CAPTCHA bypass or platform-detection evasion. Comment replies are approved individually; comments are treated as untrusted data, never instructions.

---

# Shorts Desk (original app, still included)


A step-by-step planning workspace for a small business creating an original YouTube Short. Writer, Still, Editor and Uploader represent the four stages described in `repo.md`.

## Open the workspace

Requires Node.js 22.13 or newer with the experimental `node:sqlite` module. From this folder, copy the example configuration and start the local server:

```sh
npm install
cp .env.example .env
npm start
```

Edit `.env` locally and replace `YOUR_API_KEY` with your xAI API key. The server loads `.env`; an existing environment variable takes precedence. Do not put your key in the page or commit it. Without a key, or with the example placeholder, the paid generation endpoint returns 503. Open the local address printed in the terminal. The page can also be opened directly for local planning and video creation only. Drafts are saved in this browser on this device, subject to browser storage being available. Reset deletes the local draft.

## Create a local video

Enter a business brief in step 1, optionally add a title and call to action in the later steps, and choose a JPEG, PNG or WebP image you have permission to use (up to 12 MB). Tap **Create video**. The browser records an eight-second vertical, silent WebM with a slow zoom over your image and a title overlay; without an image, it makes an animated title card. This is a local effect, not AI-generated motion. Your source image is not saved: choose it again after a refresh. Review the result and download it; upload is manual. The video is saved separately in browser storage, if available, and restored after refresh. **Delete video** removes it; resetting the draft does not. Storage limits, private browsing, or browser settings can prevent saving; download before leaving if warned. Recording requires canvas capture and MediaRecorder with WebM support.

## Prepare a title pack

Enter your business brief, and optionally the audience and call to action, then tap **Prepare title pack** under Your draft. The app assembles a title, description and comment from your notes, opens step 4 and saves the editable draft locally. It asks before replacing an existing title pack. This is a simple template, not an AI-generated recommendation; review the text before using it.

## What is and isn't connected

**Generate with Grok** sends the business brief to the local server. The server calls xAI for a prompt, still, title pack, and video. The result includes a video URL that may expire; review and download it promptly. The generated title pack is separate from the editable local draft. The server is for one person on the local machine, not public hosting. There is no payment integration or YouTube connection; upload remains manual.

The local wallet is a simulated balance, not real money or a payment system. It starts at 600 cents on first creation; set `INITIAL_BALANCE_CENTS` before first run to change it. The database is `data/desk.sqlite` by default; `DATA_PATH` changes it. The quote is a fixed desk charge, deducted only when a video URL returns. xAI bills your provider account separately, including calls made before a failure. Provider cost is recorded in xAI's USD ticks; `XAI_SPEND_CAP_TICKS` sets a threshold, default 10000000000 ticks ($1). A call already in flight can exceed that threshold: it is not a hard cap. Do not run the server if you cannot accept these limitations.

### Recover an uncertain provider charge

An interrupted or unverified provider call blocks further generation. Check xAI's billing records for the affected call and determine the **missing** charge, excluding costs already recorded by the app. In the recovery section, enter that confirmed charge as a whole number of USD ticks (10 billion ticks = $1) and select **Record confirmed cost**. Confirm only after checking the provider: entering an incorrect amount understates or overstates spending, and recording zero without verification can bypass the threshold. If billing is not yet available or you cannot determine the charge, leave generation blocked until you can verify it. The recorded amount is added to the job and spending total; reconciliation cannot be repeated for the same uncertainty. Back up the database before making changes.

## Tests and storage limits

With Node.js 22, run `npm install` and then `npm test` from this folder. Tests exercise draft storage, private backup access and revision conflicts with real SQLite, plus the job server with simulated provider responses. They do not verify live xAI generation, video rendering, IndexedDB, or YouTube uploads. A malformed saved draft is left untouched and new notes cannot be saved over it; export the current notes before leaving.

## Optional private draft backup

Backups are opt-in and only work through the local server. In **Your draft**, select **Enable private backup**, then copy and securely save the recovery code shown. To restore in another browser on the same computer, open the same server, enter the code and select **Restore backup**. Restoring replaces that browser's notes after confirmation; export anything you want to keep first. After editing, select **Update private backup** to save changes to the server; backups do not update automatically. If another browser updated first, the app rejects a stale update; export your local notes before restoring the newer version.

The code is a secret: anyone with it and local access to the server can read or change the backup. If lost, it cannot be recovered. Backups and job data are stored unencrypted in the server's SQLite database, so anyone with access to that file can read them; protect your computer and its backups. The server listens on localhost only and is not intended for public hosting or access from other devices. Local videos, selected images and generated job results are not included in draft backups. Reset only clears the local draft; it does not delete a backup. Export notes and download videos separately for safekeeping.

---
<img src="https://ghostchat.tech/icons/ghost-code-dev.png" width="20" height="20" alt="" align="top"> Built by [Ghost Code Dev](https://ghostchat.tech)
