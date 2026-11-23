# Shorts Desk

A step-by-step planning workspace for a small business creating an original YouTube Short. Writer, Still, Editor and Uploader represent the four stages described in `repo.md`.

## Open the workspace

Requires Node.js 22 with the experimental `node:sqlite` module. From this folder, set your xAI key in your shell and start the local server:

```sh
export XAI_API_KEY='YOUR_API_KEY'
node src/server.js
```

Open the local address printed in the terminal. Do not put your key in the page or commit it. Without a key the paid generation endpoint returns 503. The page can also be opened directly for local planning and video creation only. Drafts are saved in this browser on this device, subject to browser storage being available. Reset deletes the local draft.

## Create a local video

Enter a business brief in step 1, optionally add a title and call to action in the later steps, and choose a JPEG, PNG or WebP image you have permission to use (up to 12 MB). Tap **Create video**. The browser records an eight-second vertical, silent WebM with a slow zoom over your image and a title overlay; without an image, it makes an animated title card. This is a local effect, not AI-generated motion. Your source image is not saved: choose it again after a refresh. Review the result and download it; upload is manual. The video is saved separately in browser storage, if available, and restored after refresh. **Delete video** removes it; resetting the draft does not. Storage limits, private browsing, or browser settings can prevent saving; download before leaving if warned. Recording requires canvas capture and MediaRecorder with WebM support.

## Prepare a title pack

Enter your business brief, and optionally the audience and call to action, then tap **Prepare title pack** under Your draft. The app assembles a title, description and comment from your notes, opens step 4 and saves the editable draft locally. It asks before replacing an existing title pack. This is a simple template, not an AI-generated recommendation; review the text before using it.

## What is and isn't connected

**Generate with Grok** sends the business brief to the local server. The server calls xAI for a prompt, still, title pack, and video. The result includes a video URL that may expire; review and download it promptly. The generated title pack is separate from the editable local draft. The server is for one person on the local machine, not public hosting. There is no payment integration or YouTube connection; upload remains manual.

The local wallet is a simulated balance, not real money or a payment system. It starts at 600 cents on first creation; set `INITIAL_BALANCE_CENTS` before first run to change it. The database is `data/desk.sqlite` by default; `DATA_PATH` changes it. The quote is a fixed desk charge, deducted only when a video URL returns. xAI bills your provider account separately, including calls made before a failure. Provider cost is recorded in xAI's USD ticks; `XAI_SPEND_CAP_TICKS` sets a threshold, default 10000000000 ticks ($1). A call already in flight can exceed that threshold: it is not a hard cap. Interrupted or unverified provider costs block further calls; there is no in-app reconciliation yet. Back up the database and review provider billing before resetting it. Do not run the server if you cannot accept these limitations.

## Tests and storage limits

With Node.js 22, run `npm install` and then `npm test` from this folder. The tests exercise title-pack formatting and draft storage, plus the local job server and SQLite using simulated provider responses. They do not verify live xAI generation, video rendering, IndexedDB, or YouTube uploads. Drafts are deliberately private to the browser profile and are not synchronized with the server or other browsers; export important notes and download videos as backups. A malformed saved draft is left untouched and new notes cannot be saved over it; export the current notes before leaving.
