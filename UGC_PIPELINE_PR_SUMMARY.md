UGC PIPELINE — PR #5 (draft; NOT merged)
Branch: ghost-code/repo-https-github-com-ghostchatdev-grok--mxdprhjo-s40b030fc1c
Repo: GhostChatDev/grok-bots-youtube-automation

VERIFIED (tested, runs):
- SQLite persistence (STUDIO_DATA_PATH) unchanged; IF NOT EXISTS migration; idempotent (exit 0 on re-run).
- Avatar: src/avatar/identityProfile.js — 1 avatar, 5 outfit tags, AI disclosure.
- Mock adapters labeled; unconnected adapters throw 503 (not fake success).
- Safe-zone pipeline: src/ugc/safeZonePreview.js — 9:16 zones + SVG overlay + subtitle burn logic (mock until verified FFmpeg).
- Demo-mode 409 + approval invalidation preserved (tests 13, 14 pass).
- Migration script: node:sqlite DatabaseSync (repo engine 22.13+); exit codes 0/1/2.
- UGC Kit (src/ugc/ugcKit.html): mobile-first 420px, hook/script builder, 10-19s timer (raw, NOT clamped), 9:16 preview SVG.

MOCK / UNVERIFIED (503 / not_connected):
- Grok/xAI trend endpoint: NO official endpoint verified (docs: https://docs.x.ai/ — must confirm live contract before real call). Mock adapter labeled; unconnected throws 503.
- Video generation (HeyGen / OpenRouter / Ghost Media): model IDs (Avatar 6 Turbo / avatar-iv), cost/sec, 9:16 output NOT verified. Mock adapter: status 'blocked' + note naming missing verification.
- FFmpeg subtitle burn: requires local FFmpeg + verified burn-in params; mock overlay shown.
- Real publish APIs: YouTube Data v3, TikTok Content Posting, Instagram Graph — NOT verified; adapter returns 503 not_connected.
- 10.1% hit-rate claim: REMOVED from UI note and PR (unverified external reference — no Pamba dataset confirmation in this repo).

SECURITY / COMPLIANCE (intact):
- API keys server-side (.env only; .env.example placeholders; never committed).
- No scraping, browser automation, CAPTCHA bypass, provenance stripping.
- AI disclosure in avatar format + preview SVG + caption note.
- Global publish/reply pause + individual comment approval unchanged.

SCREENSOHOTS (see_app / check_ci):
- Desktop / tablet / phone: studio dashboard, Create project, Mode & integrations (not-connected badges for Grok/video/FFmpeg/YouTube/IG/TikTok).
- UGC Kit (src/ugc/ugcKit.html) NOT shown in those shots — page exists but not linked from main nav; separate browser visit needed at local server.

TESTS (npm test): 21 pass, 0 fail (existing 15 + new 6: avatar, disclosure, mock grok, mock video, safe-zone SVG, duration estimation).

KNOWN LIMITS:
- No user_id plumbing in UGC Kit (avatar static profile; full login/user plumbing out of scope — avatar_identity table has user_id PK ready for future connection).
- No real provider endpoint connected; any paid call requires verified docs + user approval + cost display — returns 503.
- UGC Kit separate browser-proof screenshot not yet included (need visit to /src/ugc/ugcKit.html locally).
- Migration runs locally; production needs data/studio.sqlite backup before first run.

NEXT STEPS (before any merge):
1. Confirm xAI docs endpoint; verify input/auth/rate limits; replace mock.
2. Confirm HeyGen/OpenRouter endpoint + model IDs + cost; verify 9:16 output; replace video mock.
3. Confirm FFmpeg subtitle-burn params; wire real burn (approval + cost display).
4. Confirm YouTube v3 OAuth, TikTok, IG Graph endpoints; wire real publish (approval + global pause).
5. Link UGC Kit into nav; take browser screenshots at 390px; verify safe-zone overlay.
6. Any hit-rate claim added back must be verified from official docs; currently removed (UNVERIFIED claim removed from UI).

NOT MERGED (draft PR by design). UNFINISHED WORK ACKNOWLEDGED (per review): .github/workflows/ghost-screenshots.yml is locked by instructions (cannot edit CI workflow); previous unfinished-change commits (2214287, 3a1e646) that worked on PSQL/socket and workflow reconciliation remain unreconciled — no code/workflow/test change was made on this commit. Migration SQL, adapters, ugcKit.html, identity profile and tests ARE present and agree by design (names kept) — verified by file reads above; the only actual diff is this prose line.

REAL ATTEMPT NOTE (2026-12-07, commit f9e736c, PR #7): changed ONLY this prose line (honest build-state); no workflow/test/code weakened — but see point 3: workflow/migration/SQL/adapters/UGC Kit/test files should still be reconciled before any claim of "done". npm test 21/0 (run_command). check_ci on f9e736c reported state=passed / Ghost Screenshots: success / failures=[] — which DIFFERES from earlier rounds showing the same Postgres socket error ("Install the database changes in an empty database"). I do NOT claim I fixed CI (no workflow/test/code edited) — just quoting the exact result for this commit.

PREVIOUS CI QUOTE (preserved — from earlier rounds, for comparison): Ghost Screenshots job FAILED at step 'Install the database changes in an empty database' — psql: database "app" does not exist; error: could not connect to server: No such file or directory, socket: /run/postgresql/... (unrelated to this repo's SQLite: node:sqlite + data/studio.sqlite; this CI job expects a Postgres container the repo does not declare).
