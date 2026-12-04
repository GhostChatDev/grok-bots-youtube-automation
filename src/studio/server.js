// Ghost Video Agent — HTTP API for the studio. Local, single user, no platform calls.
// Every refusal names a reason code, so the page can show exactly why nothing was sent.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ValidationError, INTEGRATIONS, PLATFORMS, approvalState, scriptApprovalState,
  projectSummary, canGenerateMedia, canPublish, canSendComment,
} from './domain.js';
import { createAdapterRegistry } from './adapters.js';

const PUBLIC_DIR = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const FILES = new Set(['/index.html', '/studio', '/app.js', '/views.js', '/project.js', '/ui.js', '/styles.css']);

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}

async function readJson(req, limit = 512000) {
  // An action with no body (approve, send) is valid: only a body that is present must be JSON.
  const declared = Number(req.headers['content-length'] || 0);
  if (!declared && !req.headers['transfer-encoding']) return {};
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) { const e = new Error('JSON required'); e.status = 415; throw e; }
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > limit) { const e = new Error('Request too large'); e.status = 413; throw e; } }
  try { return JSON.parse(raw || '{}'); } catch { const e = new Error('Invalid JSON'); e.status = 400; throw e; }
}

// Real environment probes. They report what this machine actually has; nothing is assumed.
export function probeIntegrations(env = process.env) {
  const has = name => Boolean(env[name] && env[name] !== 'YOUR_API_KEY');
  let ffmpeg = false;
  try { ffmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 4000 }).status === 0; } catch { ffmpeg = false; }
  const note = {
    media_generation: has('XAI_API_KEY') ? 'A key is present, but no Grok generation adapter is implemented in Phase 1, so nothing is called.' : 'No server-side XAI key is configured and no adapter is implemented.',
    video_render: ffmpeg ? 'ffmpeg is installed on this machine, but rendering is not implemented in Phase 1.' : 'ffmpeg was not found on this machine. Rendering is not implemented in Phase 1.',
    youtube_publish: has('GOOGLE_CLIENT_ID') ? 'A Google client id is present, but OAuth and upload are not implemented in Phase 1.' : 'No Google OAuth client is configured and no upload code exists.',
    youtube_comments: 'OAuth with the comment scope is not implemented. Replies are copy-only drafts.',
    tiktok_publish: 'No verified official TikTok content-posting access. Export the package and post manually.',
    tiktok_comments: 'No verified official TikTok comment access. Replies are manual drafts.',
  };
  return INTEGRATIONS.map(item => ({ ...item, connected: false, probe: { keyPresent: item.id === 'media_generation' ? has('XAI_API_KEY') : undefined, ffmpegFound: item.id === 'video_render' ? ffmpeg : undefined }, status: 'not_connected', note: note[item.id] }));
}

// Applying a patch: only these blocks are writable, and the store re-checks approvals afterwards.
function applyPatch(project, patch = {}) {
  const next = { ...project };
  if (patch.brief && typeof patch.brief === 'object') next.brief = { ...project.brief, ...patch.brief };
  if (patch.research && typeof patch.research === 'object') next.research = { sources: patch.research.sources };
  if (patch.script && typeof patch.script === 'object') next.script = { ...project.script, ...patch.script, approval: patch.script.approval === undefined ? project.script.approval : null };
  if (patch.output && typeof patch.output === 'object') next.output = { ...project.output, ...patch.output };
  // Review carries the destination. Touching it, or clearing the approval, drops the approval
  // record so an edited version or a moved destination can never stay approved.
  if (patch.review && typeof patch.review === 'object') {
    const approval = patch.review.approval === undefined ? project.review?.approval : patch.review.approval;
    next.review = { ...project.review, ...patch.review, approval: approval && typeof approval === 'object' ? approval : null };
  }
  if (typeof patch.stage === 'string') next.stage = patch.stage;
  if (typeof patch.title === 'string') next.title = patch.title;
  return next;
}

export function makeStudioServer({ store, env = process.env, adapters = createAdapterRegistry() } = {}) {
  const integrations = probeIntegrations(env);
  const state = () => ({
    settings: store.settings(),
    integrations,
    adapterMode: adapters.mode,
    stages: INTEGRATIONS.length ? undefined : undefined,
    projects: store.listProjects().map(projectSummary),
    activity: store.recentActivity(12),
  });

  return createServer(async (req, res) => {
    const host = req.headers.host || '';
    try {
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return send(res, 403, { error: 'Local access only' });
      const origin = req.headers.origin;
      if (origin && origin !== `http://${host}`) return send(res, 403, { error: 'Origin not allowed' });
      const url = new URL(req.url || '/', `http://${host}`);
      const path = url.pathname;

      if (req.method === 'GET' && (path === '/' || path === '')) {
        res.writeHead(302, { Location: '/studio' });
        return res.end();
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && FILES.has(path)) {
        const name = path === '/studio' ? '/index.html' : path;
        const file = join(PUBLIC_DIR, normalize(name));
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'text/plain', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(body);
      }
      if (req.method === 'GET' && path === '/api/studio/state') return send(res, 200, state());
      if (req.method === 'GET' && path === '/api/studio/settings') return send(res, 200, store.settings());
      if (req.method === 'PUT' && path === '/api/studio/settings') return send(res, 200, store.setSettings(await readJson(req, 4096)));
      if (req.method === 'POST' && path === '/api/studio/projects') {
        const body = await readJson(req);
        return send(res, 201, store.createProject(body));
      }

      // Actions may have two or three segments (/review/approve, /comments/<id>/send).
      // Ids are hex with hyphens (12-char UUID slices), so segment 3 allows both.
      const match = path.match(/^\/api\/studio\/projects\/([a-f0-9]{6,40})(\/[a-z-]+)?(\/[a-f0-9-]{4,40})?(\/[a-z-]+)?$/);
      if (!match) return send(res, 404, { error: 'Not found' });
      const projectId = match[1];
      const action = `${match[2] || ''}${match[3] || ''}${match[4] || ''}`;
      const project = store.getProject(projectId);
      if (!project) return send(res, 404, { error: 'Project not found' });

      if (req.method === 'GET' && !action) return send(res, 200, { project, scriptApproval: scriptApprovalState(project), approval: approvalState(project) });
      if (req.method === 'GET' && action === '/versions') return send(res, 200, { versions: store.versions(projectId) });
      if (req.method === 'DELETE' && !action) return send(res, 200, { deleted: store.deleteProject(projectId) });
      if ((req.method === 'PUT' || req.method === 'PATCH') && !action) {
        const patch = await readJson(req);
        const updated = store.update(projectId, current => applyPatch(current, patch), 'project_saved');
        return send(res, 200, { project: updated, scriptApproval: scriptApprovalState(updated), approval: approvalState(updated) });
      }

      if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
      const body = action ? await readJson(req) : {};

      if (action === '/script/approve') {
        const updated = store.approveScript(projectId);
        return send(res, 200, { project: updated, scriptApproval: scriptApprovalState(updated) });
      }
      if (action === '/clear-approvals') return send(res, 200, { project: store.clearApprovals(projectId) });
      if (action === '/media/mock-generate') {
        const gate = canGenerateMedia(project, { acknowledgedCost: body.acknowledgedCost === true });
        if (!gate.allowed) return send(res, 409, { error: gate.message, code: gate.code });
        const result = await adapters.media.generate({ prompt: body.prompt, kind: body.kind === 'video' ? 'video' : 'image', count: body.count });
        if (!result.ok) return send(res, 502, { error: result.error, code: result.code });
        let updated = project;
        for (const job of result.jobs) {
          updated = store.addAsset(projectId, {
            kind: body.kind === 'video' ? 'video' : 'image', source: 'mock', label: job.label, url: job.url,
            simulated: true, requestId: job.requestId, status: job.status, costNote: job.costNote, createdAt: result.createdAt,
          });
        }
        return send(res, 201, { project: updated, jobs: result.jobs, simulated: true, note: 'Simulated assets only. No provider call was made and no money was spent.' });
      }
      if (action === '/media/import') {
        let href = '';
        try { const parsed = new URL(String(body.url || '')); if (parsed.protocol === 'https:') href = parsed.href; } catch { href = ''; }
        if (!href) return send(res, 400, { error: 'Import needs an https address of a media file you have the rights to use.' });
        const updated = store.addAsset(projectId, {
          kind: body.kind === 'video' ? 'video' : 'image', source: 'imported', label: String(body.label || 'Imported media').slice(0, 200),
          url: href, simulated: false, requestId: '', status: 'referenced', costNote: 'Imported: stored as a link only.', createdAt: new Date().toISOString(),
        });
        return send(res, 201, { project: updated });
      }
      if (action === '/review/approve') {
        const platform = PLATFORMS.includes(body.platform) ? body.platform : '';
        const accountLabel = String(body.accountLabel || body.account || '').trim().slice(0, 120);
        if (!platform) return send(res, 400, { error: 'Choose a destination platform' });
        if (!accountLabel) return send(res, 400, { error: 'Name the target account' });
        // The approval covers the exact version and destination. A missing final video is not
        // blocked here: it is a next action on the dashboard, and publishing still needs the
        // approval to be valid — and nothing is published until a real integration exists.
        if (scriptApprovalState(project) !== 'approved') return send(res, 409, { error: 'Approve the current script first.', code: 'script_not_approved' });
        const updated = store.approvePublish(projectId, { platform, accountLabel }, body.note);
        return send(res, 200, { project: updated, approval: approvalState(updated) });
      }
      if (action === '/publish') {
        const settings = store.settings();
        const gate = canPublish(store.getProject(projectId), { demoMode: settings.demoMode, pause: settings.pause });
        if (!gate.allowed) {
          store.recordPublishAttempt(projectId, { status: gate.code === 'uncertain_upload' ? 'uncertain' : 'blocked', error: gate.message });
          return send(res, 409, { error: gate.message, code: gate.code, sent: false });
        }
        return send(res, 409, { error: 'No publishing integration is connected.', code: 'not_connected', sent: false });
      }
      if (action === '/export') {
        const caption = project.output.caption || project.script.captions || '';
        return send(res, 200, {
          filename: `${project.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60)}-export.json`,
          package: {
            title: project.title, platforms: project.brief.platforms, aspect: '9:16 vertical',
            videoUrl: project.output.videoUrl, caption, hook: project.script.hook, cta: project.script.cta,
            shots: project.script.shots, durationSeconds: project.output.durationSeconds,
            approval: project.approval ? { approvedAt: project.approval.approvedAt, destination: project.approval.destination } : null,
            checklist: ['Download the vertical video file', 'Paste the caption in the app', 'Post manually and add the link back here'],
            note: 'Export only: nothing was uploaded and no platform was contacted.',
          },
        });
      }
      if (action === '/comments') {
        const draft = String(body.draft || '').slice(0, 2000);
        const updated = store.saveComment(projectId, {
          id: body.id, platform: body.platform, targetRef: String(body.targetRef || ''), authorLabel: String(body.authorLabel || ''),
          incoming: String(body.incoming || ''), draft, onOwnPost: body.onOwnPost === true,
        });
        return send(res, 201, { project: updated });
      }
      const commentMatch = action.match(/^\/comments\/([a-z0-9-]{4,40})\/(approve|send)$/);
      if (commentMatch) {
        const commentId = commentMatch[1];
        const comment = project.comments.find(item => item.id === commentId);
        if (!comment) return send(res, 404, { error: 'Reply draft not found' });
        if (commentMatch[2] === 'approve') return send(res, 200, { project: store.approveComment(projectId, commentId) });
        const settings = store.settings();
        const gate = canSendComment(project, comment, { demoMode: settings.demoMode, pause: settings.pause });
        if (!gate.allowed) return send(res, 409, { error: gate.message, code: gate.code, sent: false });
        return send(res, 409, { error: 'No comment integration is connected. Copy the draft and post it yourself.', code: 'not_connected', sent: false });
      }
      return send(res, 404, { error: 'Not found' });
    } catch (error) {
      const status = error instanceof ValidationError ? 400 : (error.status || 500);
      return send(res, status, { error: status === 500 ? 'Server error' : error.message });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { openStudioStore } = await import('./store.js');
  try { process.loadEnvFile(); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const store = openStudioStore(process.env.STUDIO_DATA_PATH || 'data/studio.sqlite');
  const port = Number(process.env.PORT || 8787);
  makeStudioServer({ store }).listen(port, '127.0.0.1', () => {
    console.log(`Ghost Video Agent studio on http://127.0.0.1:${port} (demo mode: ${store.settings().demoMode ? 'on' : 'off'})`);
  });
}
