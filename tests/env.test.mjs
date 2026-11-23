import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

test('npm server loads .env and treats the example key as missing', async () => {
 const dir = mkdtempSync(join(tmpdir(), 'shorts-env-'));
 copyFileSync(resolve('.env.example'), join(dir, '.env'));
 writeFileSync(join(dir, '.env'), 'XAI_API_KEY=YOUR_API_KEY\nDATA_PATH=' + join(dir, 'desk.sqlite') + '\n');
 const probe = createServer(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
 const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
 const env = { ...process.env, PORT: String(port) }; delete env.XAI_API_KEY; delete env.DATA_PATH;
 const child = spawn(process.execPath, [resolve('src/server.js')], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
 try {
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('exit', code => reject(new Error(`Server exited ${code}`))); });
  const res = await fetch(`http://127.0.0.1:${port}/v1/jobs`, { method: 'POST' });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /XAI_API_KEY/);
 } finally { child.kill(); await new Promise(resolve => child.once('exit', resolve)); rmSync(dir, { recursive: true, force: true }); }
});
