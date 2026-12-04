// Ghost Video Agent — static demo backend. Browser-safe: no node: imports.
// Mirrors src/studio/server.js routes and src/studio/store.js semantics over a plain
// storage object (localStorage in the browser, a fake in tests), reusing the same
// domain rules and mock adapters as the server app, so both behave identically.
import {
  ValidationError, INTEGRATIONS, projectSummary, scriptApprovalState, approvalState,
  createProject, normalizeProject, scriptFingerprint, contentFingerprint,
  publishFingerprint, commentFingerprint, canGenerateMedia, canPublish, canSendComment,
} from './domain.js';
import { createAdapterRegistry } from './adapters.js';

const KEY = 'gva-studio-v1';
const nowIso = () => new Date().toISOString();
const uuid = () => (globalThis.crypto?.randomUUID
  ? globalThis.crypto.randomUUID().slice(0, 12)
  : `id${Date.now().toString(16)}${Math.random().toString(16).slice(2, 8)}`);

// The same integration rows the server reports, honest for a browser: nothing is
// connected here, no key exists on a static page, and nothing is ever called.
const BROWSER_NOTES = {
  media_generation: 'No API key can exist on a static page and no provider is called. The mock adapter runs instead.',
  video_render: 'No ffmpeg on a static page. Rendering is not implemented in Phase 1.',
  youtube_publish: 'No Google OAuth client is configured and no upload code exists.',
  youtube_comments: 'OAuth with the comment scope is not implemented. Replies are copy-only drafts.',
  tiktok_publish: 'No verified official TikTok content-posting access. Export the package and post manually.',
  tiktok_comments: 'No verified official TikTok comment access. Replies are manual drafts.',
};

function openDb(storage) {
  let db = null;
  try { db = JSON.parse(storage.getItem(KEY) || 'null'); } catch { db = null; }
  if (!db || typeof db !== 'object') db = {};
  db.projects = db.projects && typeof db.projects === 'object' ? db.projects : {};
  db.versions = db.versions && typeof db.versions === 'object' ? db.versions : {};
  db.activity = Array.isArray(db.activity) ? db.activity : [];
  if (!db.settings || typeof db.settings !== 'object') {
    db.settings = { demoMode: true, pause: { publishing: false, replies: false }, updatedAt: nowIso() };
  }
  const save = () => storage.setItem(KEY, JSON.stringify(db));
  return { db, save };
}

export function createMockBackend(storage, { now = () => new Date().toISOString(), adapters = createAdapterRegistry() } = {}) {
  const { db, save } = openDb(storage);

  const audit = (projectId, action, detail = '') => {
    db.activity.unshift({ projectId: projectId ?? null, action, detail: String(detail).slice(0, 600), createdAt: now() });
    db.activity = db.activity.slice(0, 200);
  };

  function readProject(id) {
    const raw = db.projects[String(id)];
    if (!raw) return null;
    const project = normalizeProject(structuredClone(raw), { trusted: true });
    project.revision = (db.versions[project.id] || []).length;
    return project;
  }

  function writeProject(project) {
    const json = JSON.stringify(project);
    const list = db.versions[project.id] || (db.versions[project.id] = []);
    const revision = list.length + 1;
    db.projects[project.id] = JSON.parse(json);
    list.push({ revision, createdAt: project.updatedAt, data: json });
    return revision;
  }

  // Every save goes through update(): re-normalize, then re-check approvals against the
  // content they claimed to cover. Stale approvals are dropped for good (store.js rule).
  function update(id, mutate, action = 'update') {
    const current = readProject(id);
    if (!current) return null;
    const next = normalizeProject(mutate(structuredClone(current)), { trusted: true });
    next.id = current.id;
    next.createdAt = current.createdAt;
    next.updatedAt = now();
    if (next.script.approval && next.script.approval.fingerprint !== scriptFingerprint(next)) next.script.approval = null;
    // The publish approval covers one exact version AND one destination. Either changing —
    // the content, or the review destination the user picked — drops it.
    const destinationMoved = next.approval && (
      next.approval.destination.platform !== next.review.platform ||
      next.approval.destination.accountLabel !== next.review.accountLabel);
    if (next.approval && (destinationMoved || next.approval.fingerprint !== publishFingerprint(next, next.approval.destination))) next.approval = null;
    if (!next.approval) next.review.approval = null;
    else next.review.approval = next.approval;
    const revision = writeProject(next);
    audit(next.id, action, `revision ${revision}`);
    return { ...next, revision };
  }

  const store = {
    listProjects() {
      return Object.keys(db.projects).map(id => readProject(id)).filter(Boolean)
        .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    },
    getProject: readProject,
    createProject(input) {
      const project = createProject(input, now());
      writeProject(project);
      audit(project.id, 'project_created', project.title);
      return readProject(project.id);
    },
    update,
    deleteProject(id) {
      const gone = Boolean(db.projects[String(id)]);
      if (gone) {
        delete db.projects[String(id)];
        delete db.versions[String(id)];
        audit(id, 'project_deleted');
        save();
      }
      return gone;
    },
    versions(id) {
      return (db.versions[String(id)] || []).slice(-20).reverse()
        .map(row => {
          const data = JSON.parse(row.data);
          return { revision: row.revision, createdAt: row.createdAt, title: data.title, stage: data.stage };
        });
    },
    settings() {
      return structuredClone(db.settings);
    },
    setSettings(patch = {}) {
      const current = db.settings;
      db.settings = {
        demoMode: typeof patch.demoMode === 'boolean' ? patch.demoMode : current.demoMode,
        pause: {
          publishing: typeof patch.pause?.publishing === 'boolean' ? patch.pause.publishing : current.pause.publishing,
          replies: typeof patch.pause?.replies === 'boolean' ? patch.pause.replies : current.pause.replies,
        },
        updatedAt: now(),
      };
      audit(null, 'settings_changed', `demo=${db.settings.demoMode}`);
      save();
      return this.settings();
    },
    recentActivity(limit = 12) {
      return db.activity.slice(0, Math.min(Math.max(limit, 1), 50)).map(item => structuredClone(item));
    },

    // ---- workflow actions: named rules, same as store.js ----
    approveScript(id) {
      return update(id, project => {
        project.script.approval = { fingerprint: scriptFingerprint(project), approvedAt: now() };
        return project;
      }, 'script_approved');
    },
    addAsset(id, asset) {
      return update(id, project => {
        const next = normalizeProject({ ...project, media: { assets: [...project.media.assets, asset] } }, { trusted: true });
        next.script.approval = project.script.approval;
        return next;
      }, 'asset_added');
    },
    approvePublish(id, destination, note = '') {
      return update(id, project => {
        project.approval = {
          contentFingerprint: contentFingerprint(project),
          fingerprint: publishFingerprint(project, destination),
          destination: { platform: destination.platform, accountLabel: destination.accountLabel },
          approvedAt: now(),
          note: String(note).slice(0, 300),
        };
        project.review = { ...project.review, platform: destination.platform, accountLabel: destination.accountLabel, approval: project.approval };
        project.publishing = { ...project.publishing, platform: destination.platform, accountLabel: destination.accountLabel, status: 'not_started', error: '', publishedUrl: '', externalId: '' };
        return project;
      }, 'publish_approved');
    },
    recordPublishAttempt(id, { status, error = '', publishedUrl = '', externalId = '' }) {
      return update(id, project => {
        project.publishing = { ...project.publishing, status, error, publishedUrl, externalId, attemptedAt: now() };
        return project;
      }, `publish_${status}`);
    },
    saveComment(id, comment, action = 'comment_draft_saved') {
      return update(id, project => {
        const requested = typeof comment.id === 'string' && comment.id ? comment.id : '';
        const existing = project.comments.find(item => item.id === (requested || undefined));
        const merged = existing ? { ...existing, ...comment, id: existing.id } : {
          createdAt: now(), status: 'draft', approvedAt: '', lastResult: '',
          ...comment, id: requested || uuid(),
        };
        merged.fingerprint = commentFingerprint(merged);
        if (merged.approvedAt && merged.status === 'approved' && existing && commentFingerprint(existing) !== merged.fingerprint) {
          merged.status = 'draft';
          merged.approvedAt = '';
          merged.lastResult = 'Approval dropped: the reply text or target changed.';
        }
        const comments = existing ? project.comments.map(item => (item.id === merged.id ? merged : item)) : [...project.comments, merged];
        return { ...project, comments };
      }, action);
    },
    approveComment(id, commentId) {
      return update(id, project => {
        const comment = project.comments.find(item => item.id === commentId);
        if (!comment) return project;
        comment.status = 'approved';
        comment.approvedAt = now();
        comment.fingerprint = commentFingerprint(comment);
        comment.lastResult = 'Approved for a single send. Not sent.';
        return project;
      }, 'comment_approved');
    },
    clearApprovals(id) {
      return update(id, project => { project.approval = null; project.script.approval = null; return project; }, 'approvals_cleared');
    },
  };
  // ---- Request handler: the same routes and response shapes as server.js ----
  const probe = INTEGRATIONS.map(item => ({ ...item, connected: false, probe: {}, status: 'not_connected', note: BROWSER_NOTES[item.id] }));
  const state = () => ({
    settings: store.settings(),
    integrations: probe,
    adapterMode: adapters.mode,
    projects: store.listProjects().map(projectSummary),
    activity: store.recentActivity(12),
  });

  // Same patch rules as server.js: a review patch carries the destination, so touching it
  // (or clearing the approval) drops the approval record.
  function applyPatch(project, patch = {}) {
    const next = { ...project };
    if (patch.brief && typeof patch.brief === 'object') next.brief = { ...project.brief, ...patch.brief };
    if (patch.research && typeof patch.research === 'object') next.research = { sources: patch.research.sources };
    if (patch.script && typeof patch.script === 'object') next.script = { ...project.script, ...patch.script, approval: patch.script.approval === undefined ? project.script.approval : null };
    if (patch.output && typeof patch.output === 'object') next.output = { ...project.output, ...patch.output };
    if (patch.review && typeof patch.review === 'object') {
      const approval = patch.review.approval === undefined ? project.review?.approval : patch.review.approval;
      next.review = { ...project.review, ...patch.review, approval: approval && typeof approval === 'object' ? approval : null };
    }
    if (typeof patch.stage === 'string') next.stage = patch.stage;
    if (typeof patch.title === 'string') next.title = patch.title;
    return next;
  }

  const withView = project => ({ project, scriptApproval: scriptApprovalState(project), approval: approvalState(project) });
  const ok = (status, data) => ({ ok: status < 400, status, data });

  async function request(rawPath, { method = 'GET', body } = {}) {
    const path = new URL(String(rawPath), 'http://localhost').pathname;
    const input = body && typeof body === 'object' ? body : {};
    try {
      const settings = store.settings();
      if (method === 'GET' && path === '/api/studio/state') return ok(200, state());
      if (path === '/api/studio/settings' && method === 'GET') return ok(200, { settings: store.settings() });
      if (path === '/api/studio/settings' && method === 'PUT') return ok(200, { settings: store.setSettings(input) });
      if (method === 'POST' && path === '/api/studio/projects') return ok(201, { project: store.createProject(input) });

      const match = /^\/api\/studio\/projects\/([a-z0-9-]{4,40})(\/[a-z-]+)?(\/[a-z0-9-]{4,40})?(\/[a-z-]+)?$/.exec(path);
      if (!match) return ok(404, { error: 'Not found' });
      const [, id, seg1 = '', seg2 = '', seg3 = ''] = match;
      const action = seg1 + seg2 + seg3;
      const project = store.getProject(id);
      if (!project) return ok(404, { error: 'Project not found' });

      if (method === 'GET' && !seg1) return ok(200, withView(project));
      if (method === 'GET' && action === '/versions') return ok(200, { versions: store.versions(id) });
      if (method === 'DELETE' && !seg1) return ok(200, { deleted: store.deleteProject(id) });
      if ((method === 'PUT' || method === 'PATCH') && !seg1) {
        return ok(200, withView(store.update(id, current => applyPatch(current, input), 'project_saved')));
      }
      if (method === 'POST' && action === '/script/approve') {
        const saved = store.approveScript(id);
        return ok(200, { project: saved, scriptApproval: scriptApprovalState(saved) });
      }
      if (method === 'POST' && action === '/clear-approvals') return ok(200, { project: store.clearApprovals(id) });
      if (method === 'POST' && action === '/media/mock-generate') {
        const gate = canGenerateMedia(project, { acknowledgedCost: input.acknowledgedCost === true });
        if (!gate.allowed) return ok(409, { error: gate.message, code: gate.code });
        const result = await adapters.media.generate({ prompt: input.prompt, kind: input.kind === 'video' ? 'video' : 'image', count: input.count });
        if (!result.ok) return ok(502, { error: result.error, code: result.code });
        let saved = project;
        for (const job of result.jobs) {
          saved = store.addAsset(id, {
            kind: input.kind === 'video' ? 'video' : 'image', source: 'mock', label: job.label, url: job.url,
            simulated: true, requestId: job.requestId, status: job.status, costNote: job.costNote, createdAt: result.createdAt,
          });
        }
        return ok(201, { project: saved, jobs: result.jobs, simulated: true, note: 'Simulated assets only. No provider call was made and no money was spent.' });
      }
      if (method === 'POST' && action === '/media/import') {
        if (typeof input.url !== 'string' || !/^https:\/\//i.test(input.url)) {
          return ok(400, { error: 'A direct https URL is required for imports.', code: 'invalid_url' });
        }
        const saved = store.addAsset(id, {
          kind: input.kind === 'video' ? 'video' : 'image', source: 'imported',
          label: typeof input.label === 'string' && input.label.trim() ? input.label.trim() : 'Imported media',
          url: input.url, simulated: false, requestId: '', status: 'referenced',
          costNote: 'Imported: stored as a link only.', createdAt: nowIso(),
        });
        return ok(201, { project: saved });
      }
      if (method === 'POST' && action === '/review/approve') {
        const platform = input.platform === 'tiktok' ? 'tiktok' : input.platform === 'both' ? 'both' : 'youtube';
        const accountLabel = typeof input.accountLabel === 'string' ? input.accountLabel.trim() : '';
        if (!accountLabel) return ok(400, { error: 'Name the account this will be published to.', code: 'account_required' });
        if (scriptApprovalState(project) !== 'approved') {
          return ok(409, { error: 'Approve the current script first. Editing the script cancels its approval.', code: 'script_not_approved' });
        }
        const saved = store.approvePublish(id, { platform, accountLabel }, input.note);
        return ok(200, { project: saved, approval: approvalState(saved) });
      }
      if (method === 'POST' && action === '/publish') {
        const gate = canPublish(project, { demoMode: settings.demoMode, pause: settings.pause });
        if (!gate.allowed) {
          store.recordPublishAttempt(id, { status: gate.code === 'uncertain_upload' ? 'uncertain' : 'blocked', error: gate.message });
          return ok(409, { error: gate.message, code: gate.code, sent: false });
        }
        return ok(409, { error: 'No publishing integration is connected.', code: 'not_connected', sent: false });
      }
      if (method === 'POST' && action === '/export') {
        const caption = project.output.caption || project.script.captions || '';
        return ok(200, {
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
      if (method === 'POST' && action === '/comments') {
        return ok(201, {
          project: store.saveComment(id, {
            id: input.id, platform: input.platform, targetRef: String(input.targetRef || ''),
            authorLabel: String(input.authorLabel || ''), incoming: String(input.incoming || ''),
            draft: String(input.draft || '').slice(0, 2000), onOwnPost: input.onOwnPost === true,
          }),
        });
      }
      const commentMatch = action.match(/^\/comments\/([a-z0-9-]{4,40})\/(approve|send)$/);
      if (commentMatch) {
        const commentId = commentMatch[1];
        const comment = project.comments.find(item => item.id === commentId);
        if (!comment) return ok(404, { error: 'Reply draft not found' });
        if (commentMatch[2] === 'approve') return ok(200, { project: store.approveComment(id, commentId) });
        const gate = canSendComment(project, comment, { demoMode: settings.demoMode, pause: settings.pause });
        if (!gate.allowed) return ok(409, { error: gate.message, code: gate.code, sent: false });
        return ok(409, { error: 'No comment integration is connected. Copy the draft and post it yourself.', code: 'not_connected', sent: false });
      }
      return ok(404, { error: 'Not found' });
    } catch (error) {
      const status = error instanceof ValidationError ? 400 : (error.status || 500);
      return ok(status, { error: status === 500 ? 'Server error' : error.message });
    }
  }

  return request;
}

// Bound only in a browser: the server app never loads this file, and node tests drive the
// factory directly. Demo mode is the honest default here — a static page cannot connect.
if (typeof window !== 'undefined' && window.localStorage && !window.__GVA_BACKEND__) {
  window.__GVA_BACKEND__ = createMockBackend(window.localStorage);
}
