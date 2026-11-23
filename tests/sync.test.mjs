import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/store.js';
import { makeServer } from '../src/server.js';

const draft = { step: 0, complete: [false, false, false, false], values: { business: 'Private bakery notes' } };
const token = () => randomBytes(32).toString('base64url');

test('private backups persist and require their recovery code; stale writes are rejected', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'shorts-sync-'));
  const path = join(directory, 'desk.sqlite');
  let store = openStore(path, 600, 1000);
  let server;
  const start = async () => {
    server = makeServer({ store });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${server.address().port}`;
  };
  const stop = () => new Promise(resolve => server.close(resolve));
  const code = token(), other = token();
  const get = (base, key) => fetch(base + '/v1/draft', { headers: key ? { Authorization: `Bearer ${key}` } : {} });
  const put = (base, key, revision, value) => fetch(base + '/v1/draft', {
    method: 'PUT', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ draft: value, revision })
  });
  try {
    let base = await start();
    assert.equal((await get(base)).status, 401);
    assert.equal((await get(base, other)).status, 404);
    let response = await put(base, code, 0, draft);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).revision, 1);
    assert.equal((await get(base, other)).status, 404);
    assert.equal((await get(base, token())).status, 404);
    assert.equal((await get(base, 'not-a-valid-code')).status, 401);
    assert.equal((await fetch(base + '/v1/draft', { headers: { Authorization: `Bearer ${code}`, Origin: 'https://untrusted.example' } })).status, 403);
    const hash = createHash('sha256').update(code).digest('hex');
    assert.ok(store.getDraft(hash));
    assert.equal(store.getDraft(code), undefined);
    await stop(); store.close();
    store = openStore(path, 600, 1000);
    base = await start();
    response = await get(base, code);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { draft, revision: 1 });
    const changed = { ...draft, values: { business: 'Updated notes' } };
    assert.equal((await put(base, code, 1, changed)).status, 200);
    assert.equal((await put(base, code, 1, draft)).status, 409);
    assert.deepEqual((await (await get(base, code)).json()).draft, changed);
    assert.equal((await put(base, code, 2, { ...draft, values: { business: 42 } })).status, 400);
  } finally {
    if (server?.listening) await stop();
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
