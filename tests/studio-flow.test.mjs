// Phase 1 rules under test: projects persist, approvals invalidate on edit or a changed
// destination, and demo mode can never publish or send a comment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStudioStore } from '../src/studio/store.js';
import { makeStudioServer } from '../src/studio/server.js';

function makeApp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'gva-'));
  const store = openStudioStore(join(dir, 'studio.sqlite'));
  const server = makeStudioServer({ store, env: {} });
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
  return { store, server };
}

async function call(server, method, path, body) {
  const address = await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server.address())));
  try {
    const res = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const type = res.headers.get('content-type') || '';
    return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() };
  } finally {
    await new Promise(ok => server.close(ok));
  }
}

const brief = { idea: 'Why sleep repairs the brain', audience: 'teens', tone: 'calm', targetSeconds: 30, platforms: ['tiktok'] };

test('a project is created, edited and still there after the store is reopened', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'gva-persist-'));
  const path = join(dir, 'studio.sqlite');
  let store = openStudioStore(path);
  const first = makeStudioServer({ store, env: {} });
  const created = await call(first, 'POST', '/api/studio/projects', { title: 'Sleep', brief });
  assert.equal(created.status, 201);
  const id = created.body.id;
  const patched = await call(first, 'PATCH', `/api/studio/projects/${id}`, { script: { hook: 'You slept 8 hours.', body: 'Here is what happened.', cta: 'Follow for more.' } });
  assert.equal(patched.status, 200);
  store.close();

  // Reopen the same file: the saved work must survive, not just sit in memory.
  store = openStudioStore(path);
  t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
  const second = makeStudioServer({ store, env: {} });
  const read = await call(second, 'GET', `/api/studio/projects/${id}`);
  assert.equal(read.status, 200);
  assert.equal(read.body.project.script.hook, 'You slept 8 hours.');
  assert.equal(read.body.project.brief.idea, brief.idea);
});

test('editing an approved script or changing its destination invalidates the approval', async (t) => {
  const { server } = makeApp(t);
  const { body } = await call(server, 'POST', '/api/studio/projects', { title: 'Sleep', brief });
  const id = body.id;
  await call(server, 'PATCH', `/api/studio/projects/${id}`, { script: { hook: 'Hook', body: 'Body', cta: 'CTA' } });
  const approved = await call(server, 'POST', `/api/studio/projects/${id}/script/approve`);
  assert.equal(approved.status, 200);
  assert.ok(approved.body.project.script.approval, 'script approval is recorded');

  const edited = await call(server, 'PATCH', `/api/studio/projects/${id}`, { script: { hook: 'A different hook' } });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.project.script.approval, null, 'editing the script clears its approval');

  // A publish approval is tied to the exact version and destination.
  await call(server, 'POST', `/api/studio/projects/${id}/script/approve`);
  const publishOk = await call(server, 'POST', `/api/studio/projects/${id}/review/approve`, { platform: 'tiktok', account: 'demo-account' });
  assert.equal(publishOk.status, 200);
  assert.ok(publishOk.body.project.review.approval, 'review approval is recorded');

  const moved = await call(server, 'PATCH', `/api/studio/projects/${id}`, { review: { platform: 'youtube_shorts' } });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.project.review.approval, null, 'changing the destination invalidates the approval');

  const reproved = await call(server, 'POST', `/api/studio/projects/${id}/review/approve`, { platform: 'youtube_shorts', account: 'demo-account' });
  assert.equal(reproved.status, 200);
  const touched = await call(server, 'PATCH', `/api/studio/projects/${id}`, { output: { captions: 'edited captions' } });
  assert.equal(touched.status, 200);
  assert.equal(touched.body.project.review.approval, null, 'editing approved content invalidates the approval');
});

test('demo mode refuses to publish and refuses to send a comment, naming the reason', async (t) => {
  const { server } = makeApp(t);
  const { body } = await call(server, 'POST', '/api/studio/projects', { title: 'Sleep', brief });
  const id = body.id;
  await call(server, 'PATCH', `/api/studio/projects/${id}`, { script: { hook: 'Hook', body: 'Body', cta: 'CTA' } });
  await call(server, 'POST', `/api/studio/projects/${id}/script/approve`);
  await call(server, 'POST', `/api/studio/projects/${id}/review/approve`, { platform: 'tiktok', account: 'demo-account' });

  const published = await call(server, 'POST', `/api/studio/projects/${id}/publish`, {});
  assert.equal(published.status, 409);
  assert.equal(published.body.sent, false);
  assert.equal(published.body.code, 'demo_mode');
  assert.equal(published.body.url, undefined, 'no published URL is invented');

  const draft = await call(server, 'POST', `/api/studio/projects/${id}/comments`, { platform: 'youtube_shorts', authorLabel: 'viewer', incoming: 'Great video', draft: 'Thank you!', onOwnPost: true });
  assert.equal(draft.status, 201);
  const commentId = draft.body.project.comments[0].id;
  await call(server, 'POST', `/api/studio/projects/${id}/comments/${commentId}/approve`);
  const sent = await call(server, 'POST', `/api/studio/projects/${id}/comments/${commentId}/send`);
  assert.equal(sent.status, 409);
  assert.equal(sent.body.sent, false);
  assert.ok(['demo_mode', 'not_connected'].includes(sent.body.code), `refused with a named reason (${sent.body.code})`);

  const state = await call(server, 'GET', '/api/studio/state');
  assert.equal(state.body.settings.demoMode, true);
});
