import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/store.js';
import { makeServer } from '../src/server.js';

const options = (id) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': id }, body: JSON.stringify({ business: 'A small neighborhood bakery' }) });
const reconcile = ticks => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticks }) });

test('failed provider call requires explicit reconciliation; retry and duplicate reconciliation are safe', async () => {
 const dir = mkdtempSync(join(tmpdir(), 'shorts-reconcile-'));
 let store = openStore(join(dir, 'desk.sqlite'), 600, 1000);
 let calls = 0;
 const request = async () => { calls++; throw new Error('network unavailable'); };
 let server = makeServer({ store, apiKey: 'fake', request });
 const start = async () => { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); return `http://127.0.0.1:${server.address().port}`; };
 const stop = () => new Promise(resolve => server.close(resolve));
 try {
  let base = await start();
  assert.equal((await fetch(base + '/v1/jobs', options('failed'))).status, 502);
  assert.equal(store.wallet().balance, 600);
  assert.equal(store.wallet().uncertain_job, 'failed');
  assert.equal((await fetch(base + '/v1/jobs', options('blocked'))).status, 503);
  assert.equal(calls, 1);
  await stop(); store.close();
  store = openStore(join(dir, 'desk.sqlite'), 600, 1000);
  server = makeServer({ store, apiKey: 'fake', request }); base = await start();
  assert.equal((await fetch(base + '/v1/cost-reconciliation', reconcile(-1))).status, 400);
  assert.equal((await fetch(base + '/v1/cost-reconciliation', reconcile(120))).status, 200);
  assert.equal(store.wallet().spent, 120);
  assert.equal(store.job('failed').cost, 120);
  assert.equal(store.wallet().balance, 600);
  assert.equal((await fetch(base + '/v1/cost-reconciliation', reconcile(120))).status, 409);
  assert.equal(store.wallet().spent, 120);
  assert.equal((await fetch(base + '/v1/jobs', options('next'))).status, 502);
  assert.equal(calls, 2);
 } finally { if (server.listening) await stop(); store.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('an in-flight call cannot be reconciled until its job stops', () => {
 const dir = mkdtempSync(join(tmpdir(), 'shorts-inflight-'));
 const store = openStore(join(dir, 'desk.sqlite'), 600, 1000);
 try {
  store.start('active', 'A small neighborhood bakery', 10);
  store.beforeCall('active');
  assert.throws(() => store.reconcileCost(0), /running job/);
  assert.equal(store.wallet().uncertain, 1);
  store.fail('active', 'network failure');
  store.reconcileCost(1000);
  assert.throws(() => store.start('next', 'A small neighborhood bakery', 10), /cap reached/);
 } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
});
