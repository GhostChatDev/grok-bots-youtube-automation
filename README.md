# Shorts Desk

A step-by-step planning workspace for a small business creating an original YouTube Short. Writer, Still, Editor and Uploader represent the four stages described in `repo.md`.

## Open the workspace

Open `index.html` in a modern browser. No installation or API key is required. Enter your brief and creative notes, mark each stage complete, and export a text draft. Drafts are saved in this browser on this device, subject to browser storage being available. Reset deletes the local draft.

## Create a local video

Enter a business brief in step 1, optionally add a title and call to action in the later steps, and choose a JPEG, PNG or WebP image you have permission to use (up to 12 MB). Tap **Create video**. The browser records an eight-second vertical, silent WebM with a slow zoom over your image and a title overlay; without an image, it makes an animated title card. This is a local effect, not AI-generated motion. Your source image is not saved: choose it again after a refresh. Review the result and download it; upload is manual. The video is saved separately in browser storage, if available, and restored after refresh. **Delete video** removes it; resetting the draft does not. Storage limits, private browsing, or browser settings can prevent saving; download before leaving if warned. Recording requires canvas capture and MediaRecorder with WebM support.

## Prepare a title pack

Enter your business brief, and optionally the audience and call to action, then tap **Prepare title pack** under Your draft. The app assembles a title, description and comment from your notes, opens step 4 and saves the editable draft locally. It asks before replacing an existing title pack. This is a simple template, not an AI-generated recommendation; review the text before using it.

## What is and isn't connected

The four bots do not call Grok or generate images, audio, or AI video. There is no payment system or YouTube connection. The preview above the buttons shows notes, not the generated video. Publication remains manual and under your control. The quoted code and pricing in `repo.md` are a proposal, not an installed backend or a verified current price.

A future live integration needs a secure server, real provider usage and cost accounting, spending limits, durable jobs and idempotency, failure recovery, and explicit approval before any publishing. Never put an API key in this page.

## Tests and storage limits

With Node.js 22, run `node --test tests/draft.test.cjs` from this folder. The tests exercise title-pack formatting and draft restore, malformed data, read errors and failed writes using the page's actual JavaScript and simulated storage. They do not test video rendering, IndexedDB, or YouTube uploads. Browser storage can be cleared or unavailable; export important notes and download videos as backups. A malformed saved draft is left untouched and new notes cannot be saved over it; export the current notes before leaving.
