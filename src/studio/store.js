// Ghost Video Agent — SQLite persistence for projects, approvals, drafts and the settings.
// Reuses the same node:sqlite module the existing desk uses, so the project needs no new dependency.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createProject, normalizeProject, commentFingerprint, contentFingerprint, scriptFingerprint, publishFingerprint, scriptApprovalState } from './domain.js';

const nowIso = () => new Date().toISOString();

export function openStudioStore(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, stage TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS project_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT NOT NULL, revision INTEGER NOT NULL,
      created_at TEXT NOT NULL, data TEXT NOT NULL, UNIQUE(project_id, revision));
    CREATE TABLE IF NOT EXISTS studio_settings (
      id INTEGER PRIMARY KEY CHECK(id=1), demo_mode INTEGER NOT NULL DEFAULT 1,
      pause_publishing INTEGER NOT NULL DEFAULT 0, pause_replies INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS studio_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id TEXT, action TEXT NOT NULL,
      detail TEXT NOT NULL, created_at TEXT NOT NULL);`);
  db.prepare('INSERT OR IGNORE INTO studio_settings(id,updated_at) VALUES(1,?)').run(nowIso());

  const transaction = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const value = fn(); db.exec('COMMIT'); return value; } catch (error) { db.exec('ROLLBACK'); throw error; } };
  const audit = (projectId, action, detail = '') => {
    db.prepare('INSERT INTO studio_audit(project_id,action,detail,created_at) VALUES(?,?,?,?)').run(projectId ?? null, action, String(detail).slice(0, 600), nowIso());
  };

  function readProject(id) {
    const row = db.prepare('SELECT data FROM projects WHERE id=?').get(String(id));
    if (!row) return null;
    const project = normalizeProject(JSON.parse(row.data), { trusted: true });
    project.revision = db.prepare('SELECT COUNT(*) AS n FROM project_versions WHERE project_id=?').get(project.id).n;
    return project;
  }

  function writeProject(project) {
    const json = JSON.stringify(project);
    const revision = db.prepare('SELECT COALESCE(MAX(revision),0)+1 AS next FROM project_versions WHERE project_id=?').get(project.id).next;
    db.prepare('UPDATE projects SET title=?,stage=?,updated_at=?,data=? WHERE id=?').run(project.title.slice(0, 120), project.stage, project.updatedAt, json, project.id);
    db.prepare('INSERT INTO project_versions(project_id,revision,created_at,data) VALUES(?,?,?,?)').run(project.id, revision, project.updatedAt, json);
    return revision;
  }

  // Every save goes through update(): the project is re-normalized, approvals are re-checked
  // against the content they claimed to cover, and stale approvals are dropped for good.
  function update(id, mutate, action = 'update') {
    return transaction(() => {
      const current = readProject(id);
      if (!current) return null;
      const next = normalizeProject(mutate(structuredClone(current)), { trusted: true });
      next.id = current.id;
      next.createdAt = current.createdAt;
      next.updatedAt = nowIso();
      if (next.script.approval && next.script.approval.fingerprint !== scriptFingerprint(next)) next.script.approval = null;
      // The publish approval covers one exact version AND one destination. Either changing —
      // the content, or the review destination the user picked — drops it.
      const destinationMoved = next.approval && (
        next.approval.destination.platform !== next.review.platform ||
        next.approval.destination.accountLabel !== next.review.accountLabel);
      if (next.approval && (destinationMoved || next.approval.fingerprint !== publishFingerprint(next, next.approval.destination))) next.approval = null;
      // The publish approval lives in review.approval and is mirrored at the top level: a stale
      // one is dropped from both, so a changed version can never keep an approval.
      if (!next.approval) next.review.approval = null;
      else next.review.approval = next.approval;
      const revision = writeProject(next);
      audit(next.id, action, `revision ${revision}`);
      return { ...next, revision };
    });
  }

  return {
    close: () => db.close(),
    audit,
    listProjects() {
      return db.prepare('SELECT data FROM projects ORDER BY updated_at DESC').all().map(row => {
        const project = normalizeProject(JSON.parse(row.data), { trusted: true });
        project.revision = db.prepare('SELECT COUNT(*) AS n FROM project_versions WHERE project_id=?').get(project.id).n;
        return project;
      });
    },
    getProject: readProject,
    createProject(input) {
      return transaction(() => {
        const project = createProject(input, nowIso());
        db.prepare('INSERT INTO projects(id,title,stage,created_at,updated_at,data) VALUES(?,?,?,?,?,?)')
          .run(project.id, project.title, project.stage, project.createdAt, project.updatedAt, JSON.stringify(project));
        writeProject(project);
        audit(project.id, 'project_created', project.title);
        return readProject(project.id);
      });
    },
    update,
    deleteProject(id) {
      return transaction(() => {
        const gone = db.prepare('DELETE FROM projects WHERE id=?').run(String(id)).changes > 0;
        if (gone) { db.prepare('DELETE FROM project_versions WHERE project_id=?').run(String(id)); audit(id, 'project_deleted'); }
        return gone;
      });
    },
    versions(id) {
      return db.prepare('SELECT revision,created_at,data FROM project_versions WHERE project_id=? ORDER BY revision DESC LIMIT 20').all(String(id))
        .map(row => { const data = JSON.parse(row.data); return { revision: row.revision, createdAt: row.created_at, title: data.title, stage: data.stage }; });
    },
    settings() {
      const row = db.prepare('SELECT * FROM studio_settings WHERE id=1').get();
      return { demoMode: row.demo_mode === 1, pause: { publishing: row.pause_publishing === 1, replies: row.pause_replies === 1 }, updatedAt: row.updated_at };
    },
    setSettings(patch = {}) {
      return transaction(() => {
        const current = this.settings();
        const demoMode = typeof patch.demoMode === 'boolean' ? patch.demoMode : current.demoMode;
        const pause = {
          publishing: typeof patch.pause?.publishing === 'boolean' ? patch.pause.publishing : current.pause.publishing,
          replies: typeof patch.pause?.replies === 'boolean' ? patch.pause.replies : current.pause.replies,
        };
        db.prepare('UPDATE studio_settings SET demo_mode=?,pause_publishing=?,pause_replies=?,updated_at=? WHERE id=1')
          .run(demoMode ? 1 : 0, pause.publishing ? 1 : 0, pause.replies ? 1 : 0, nowIso());
        audit(null, 'settings_changed', `demo=${demoMode} pausePublishing=${pause.publishing} pauseReplies=${pause.replies}`);
        return this.settings();
      });
    },
    recentActivity(limit = 12) {
      return db.prepare('SELECT project_id,action,detail,created_at FROM studio_audit ORDER BY id DESC LIMIT ?').all(Math.min(Math.max(limit, 1), 50))
        .map(row => ({ projectId: row.project_id, action: row.action, detail: row.detail, createdAt: row.created_at }));
    },

    // ---- workflow actions: each one is a named rule, so tests can name what they check ----
    approveScript(id) {
      return update(id, project => {
        project.script.approval = { fingerprint: scriptFingerprint(project), approvedAt: nowIso() };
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
    setOutput(id, output) {
      return update(id, project => { project.output = { ...project.output, ...output }; return project; }, 'output_changed');
    },
    approvePublish(id, destination, note = '') {
      return update(id, project => {
        // The record lives in review.approval; the top-level field is its mirror.
        project.approval = {
          contentFingerprint: contentFingerprint(project),
          fingerprint: publishFingerprint(project, destination),
          destination: { platform: destination.platform, accountLabel: destination.accountLabel },
          approvedAt: nowIso(),
          note: String(note).slice(0, 300),
        };
        project.review = { ...project.review, platform: destination.platform, accountLabel: destination.accountLabel, approval: project.approval };
        project.publishing = { ...project.publishing, platform: destination.platform, accountLabel: destination.accountLabel, status: 'not_started', error: '', publishedUrl: '', externalId: '' };
        return project;
      }, 'publish_approved');
    },
    recordPublishAttempt(id, { status, error = '', publishedUrl = '', externalId = '' }) {
      return update(id, project => {
        project.publishing = { ...project.publishing, status, error, publishedUrl, externalId, attemptedAt: nowIso() };
        return project;
      }, `publish_${status}`);
    },
    markPublished(id, { publishedUrl, externalId }) {
      return update(id, project => {
        project.publishing = { ...project.publishing, status: 'published', error: '', publishedUrl, externalId, attemptedAt: nowIso() };
        return project;
      }, 'publish_confirmed');
    },
    saveComment(id, comment, action = 'comment_draft_saved') {
      return update(id, project => {
        const existing = project.comments.find(item => item.id === comment.id);
        const merged = existing ? { ...existing, ...comment } : { id: randomUUID().slice(0, 12), createdAt: nowIso(), status: 'draft', approvedAt: '', ...comment };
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
        comment.approvedAt = nowIso();
        comment.fingerprint = commentFingerprint(comment);
        comment.lastResult = 'Approved for a single send. Not sent.';
        return project;
      }, 'comment_approved');
    },
    clearApprovals(id) {
      return update(id, project => { project.approval = null; project.script.approval = null; return project; }, 'approvals_cleared');
    },
    scriptApprovalState,
    commentFingerprint,
  };
}
