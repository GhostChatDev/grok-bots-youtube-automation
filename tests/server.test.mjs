import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/store.js';
import { makeServer } from '../src/server.js';

test('server persists a completed job, real reported costs and deduplicates requests', async () => {
 const directory = mkdtempSync(join(tmpdir(), 'shorts-desk-'));
 const store = openStore(join(directory, 'test.sqlite'), 600, 100000);
 let calls = 0;
 const request = async url => {
  calls++;
  const data = url.endsWith('/responses') ? { output_text:'Draft text', usage:{ cost_in_usd_ticks:10 } }
   : url.endsWith('/images/generations') ? { data:[{url:'https://example.com/still.png'}], usage:{cost_in_usd_ticks:20} }
   : url.endsWith('/videos/generations') ? {request_id:'abc'}
   : {status:'done', video:{url:'https://example.com/video.mp4'}, usage:{cost_in_usd_ticks:30}};
  return {ok:true, json:async()=>data};
 };
 const server = makeServer({store, apiKey:'test-key', request, pause:async()=>{}});
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 const base = `http://127.0.0.1:${server.address().port}`;
 try {
  const options = {method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'job-1'},body:JSON.stringify({business:'A small bakery opens today'})};
  const first = await fetch(base + '/v1/jobs', options); assert.equal(first.status, 201);
  const job = await first.json(); assert.equal(job.status, 'drafted'); assert.equal(job.costTicks, 70); assert.equal(job.video, 'https://example.com/video.mp4');
  const repeat = await fetch(base + '/v1/jobs', options); assert.equal(repeat.status, 200); assert.equal(calls, 5);
  assert.equal(store.wallet().spent, 70); assert.equal(store.wallet().balance, 600-job.cents);
  const saved = await fetch(base + '/v1/jobs/job-1'); assert.equal((await saved.json()).video, job.video);
 } finally { await new Promise(resolve => server.close(resolve)); store.close(); rmSync(directory,{recursive:true,force:true}); }
});

test('missing key rejects paid generation before making a job', async () => {
 const directory = mkdtempSync(join(tmpdir(), 'shorts-desk-'));
 const store = openStore(join(directory,'test.sqlite'),600,100000);
 const server = makeServer({store});
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 try {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/v1/jobs`, {method:'POST'});
  assert.equal(response.status, 503); assert.equal(store.wallet().spent, 0);
 } finally { await new Promise(resolve => server.close(resolve)); store.close(); rmSync(directory,{recursive:true,force:true}); }
});
