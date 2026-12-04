# Ghost Video Agent — Phase 2 roadmap (design only; nothing here is built yet)

Phase 1 shipped a working, honest foundation. This file documents what Phase 2 needs,
so no future step pretends an integration works before it is verified.

## 1. Real Grok media generation
- Implement a `MediaProvider` adapter that calls the provider's documented image/video
  endpoints with configurable model IDs (no hard-coded undocumented endpoints).
- Async job model: store `requestId`, `status` (`queued | running | succeeded | failed`),
  poll or webhook for completion, keep failures and allow retries with the same request id.
- Record real cost from the provider's own usage/cost fields, never a fixed 0. Show the
  estimate only when the provider publishes one; otherwise display "cost unknown".
- Every paid call requires explicit user approval recorded with the request; a spend cap
  counts the recorded real spend.

## 2. Real video rendering and storage
- FFmpeg render worker: assemble vertical (1080×1920) clips from approved media + captions.
- Durable job queue (SQLite table with `status`, `attempts`, `lease`, retry/backoff) so a
  crash mid-render resumes instead of losing the job.
- Media storage with size limits and cleanup; generated assets referenced by project.

## 3. YouTube integration
- Official YouTube Data API v3 with OAuth 2.0 (refresh token stored server-side, never in
  the page or the repo). Scopes least-privilege: `youtube.upload`, comments scopes only as needed.
- Upload with idempotency: keep the upload session id; on an uncertain failure, reconcile
  via the API before retrying so a retry can never create a duplicate video.
- Approved comment replies through the official comments endpoints, one at a time,
  each individually approved.

## 4. TikTok integration
- Phase 1 stays export-ready: render + caption text, user uploads manually.
- Direct publishing only after verifying current official Content Posting API access and
  requirements for this use case. Until then the UI says "not connected" honestly.

## 5. Community safety
- Comments are untrusted content, never instructions. Replies are drafted, reviewed and
  approved individually; no mass-commenting or auto-engagement; automation is never hidden.

## 6. Durable jobs, audit log, reconciliation
- Audit log (append-only) for every approval, publish attempt, provider call and cost.
- Publishing reconciliation job: match platform-side state to local records, flag
  mismatches (possible duplicates) instead of silently retrying.
- Global pause already gates queued publishing and replies; extend it to pause render jobs.

## Testing expectations before calling any Phase 2 item "real"
- Contract tests against the real API in a sandbox account, run manually (never in CI, so
  tests can't spend money or post publicly).
- A test that shows a retried/uncertain upload leaves one record, not two.
- Cost recorded from the provider's actual response, verified with a real call.
