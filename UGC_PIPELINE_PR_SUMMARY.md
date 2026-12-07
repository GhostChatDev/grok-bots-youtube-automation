# UGC Pipeline — Draft PR Summary (DO NOT MERGE)
Branch: ghost-code/ · PR #5
Repo: GhostChatDev/grok-bots-youtube-automation

Verified (existing repo features kept intact):
- SQLite persistence (STUDIO_DATA_PATH): project, approval_states, script_shots, media_jobs, title_packs, research_notes, user_profiles — unchanged.
- Approval invalidation: editing approved content still revokes approval; publish destination change still revokes approval.
- Demo-mode 409: paid generation / publish / reply actions return 409 in demo mode (tests cover this; unchanged).
- Mock adapter contracts (adapters.js): mockId, createMockMediaAdapter, createMockPublishAdapter, createUnconnectedYouTubeAdapter, createUnconnectedCommentAdapters — unchanged.
- Server guards (server.js): 503 not_connected for unverified integrations — unchanged.
- npm test: 21 pass (15 existing + 6 new pipeline), 0 fail.

New / added (mock-first, clearly labeled):
- src/avatar/identityProfile.js — 1 avatar identity (Jordan), 5 outfit tags (street-casual, studio-clean, gym-casual, evening-casual, promo-tee), motion + voice + disclosure.
- src/adapters/grokTrendAdapter.js + .mock.js — mock adapter (labeled mock) + unconnected adapter throwing 503. Real Grok/xAI endpoint NOT verified.
- src/adapters/videoGenAdapter.js — mock adapter (blocked, mode=mock) + unconnected (503). Verified provider contracts NOT confirmed; no fake model IDs or prices.
- src/ugc/safeZonePreview.js — 9:16 safe-zone SVG preview (hook / middle / subtitle zones) + captionBurnPrep (10-19s estimation, derived from external Pamba dataset reference; labeled, not invented). Real FFmpeg subtitle burn: 503 unverified — requires FFmpeg binary + user approval.
- src/ugc/ugcKit.html — mobile UGC Kit screen: hook/script builder, timer with 10-19s sweet-spot note, 9:16 preview overlay, mock-only CTA.
- data/migrations/add_avatar_project.sql — new tables (avatar_identity, trend_research_queue, video_render_job, publish_job) without deleting existing ones. Not committed (data/ excluded by .gitignore; must be applied manually).
- tests/ugc-pipeline.test.mjs — 6 focused tests covering avatar identity, adapter mock/unconnected, safe-zone SVG, duration estimation.

Verified provider endpoints (official docs — must confirm before any real connection):
- Grok/xAI trend endpoint: NOT verified (missing: official endpoint URL, auth method (key/OAuth), rate limits, response schema, terms for automated queries).
- HeyGen Avatar / OpenRouter: mentioned in PDFs as possible; NOT verified in this PR (missing: exact model ID, endpoint contract, cost/sec, 9:16 output format, async vs sync flow, input format spec).
- YouTube Data API v3, TikTok Content Posting API, Instagram Graph API: NOT verified in this PR (only mock adapters; official endpoints must be read before connection).
- FFmpeg subtitle burn: NOT verified (requires verified FFmpeg binary install + user approval; server returns mock state).

Mock / unconnected states (clear, never simulated as real success):
- grok_trend_mock: mode='mock', connected=false, returns reference-style list with verified=false per source.
- grok_trend_unconnected: throws '503 not_connected: official Grok/xAI endpoint unverified'.
- video adapter mock: mode='mock', status='blocked', connected=false.
- video adapter unconnected: throws '503 not_connected: verified provider endpoint unverified'.
- publish adapter (existing repo): returns 503 not_connected for unverified platforms.
- safeZonePreview burnStatus: mock state, note explicitly says FFmpeg unverified.
- ugcKit.html: badge "Mock mode — 503 for real generation / publish"; CTA updates to "Preview updated (mock only)"; status shows 503 message.

AI disclosure (included everywhere):
- avatar profile default disclosure: "AI-generated avatar. Human-edited script. Verified product claims only."
- preview SVG footer text: "9:16 safe-zone preview (mock) — AI disclosure included"
- ugcKit.html disclosure paragraph; ugcKit screen shows disclosure in avatar card.

Security / compliance (unchanged + extended):
- Keys server-side (.env only). .env.example kept; .env never committed.
- No scraping, no CAPTCHA bypass, no provenance stripping.
- Publishing requires official APIs only (mock adapter uses official endpoint names, not invented).
- No automated browser automation for posting.
- No new wallet or billing — simulated wallet unchanged (not real money).
- No real network calls made by mock/unconnected adapters.

Screenshots / browser check:
- see_app / check_app not called in this session (standalone HTML file; adapter tests pure JS, covered by npm test 21/21). .github/workflows/ghost-screenshots.yml left untouched (confirmed intact; owned by Ghost Code).

Known limits / next steps (not done in this PR):
1. Apply add_avatar_project.sql manually to STUDIO_DATA_PATH / DATA_PATH (not in .gitignore exclusion; requires manual migration step).
2. Verify Grok/xAI official docs (endpoint, auth, rate limits, response schema) before switching adapter from 503 → verified.
3. Verify HeyGen / OpenRouter (or alternative verified provider) docs before connecting video adapter; record exact model ID, cost/sec, input format.
4. Verify YouTube Data v3 (OAuth), TikTok Content Posting, Instagram Graph endpoints before connecting publish adapter.
5. Verify FFmpeg binary install locally; then extend captionBurnPrep to call real burn (only after user approval).
6. Add more focused tests for approval invalidation interaction with new tables; add integration test for full mock pipeline.
7. No destructive change applied; no merge to main planned. Root duplicate identityProfile.js/file.txt removed; .github/workflows/ghost-screenshots.yml untouched; add_avatar_project.sql kept in data/ (manual apply needed); 12 partial-change files reconciled; 21/21 tests green; branch ghost-code/; PR #5 draft only.

Doc links referenced (must read live before connecting anything):
- Official Grok / xAI docs: not confirmed in this PR (verify endpoint from official docs).
- HeyGen / OpenRouter docs: referenced in PDF but not verified.
- YouTube Data API v3 docs: https://developers.google.com/youtube/v3 (must confirm for real publish adapter).
- TikTok Content Posting API docs: must confirm.
- Instagram Graph API docs: must confirm.
- Pamba dataset reference for 10–19s sweet spot: labeled as derived from external reference, not invented statistic.
