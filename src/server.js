import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createBots } from './bots.js';
import { openStore } from './store.js';
import { MODELS, quoteCents } from './rates.js';

const indexPath = fileURLToPath(new URL('../index.html', import.meta.url));
const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
function safeUrl(value) { try { return new URL(value).protocol === 'https:'; } catch { return false; } }
export function makeServer({ store, apiKey, baseUrl, request = fetch, pause } = {}) {
  const publicJob = j => ({ id: j.id, status: j.status, cents: j.price, costTicks: j.cost, ...(j.result ? JSON.parse(j.result) : {}), ...(j.error ? { error: j.error } : {}) });
  return createServer(async (req, res) => {
    try {
      // This is a single-user local server, not a public multi-tenant service.
      const host = req.headers.host || '';
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return send(res, 403, { error: 'Local access only' });
      const origin = req.headers.origin;
      if (origin && origin !== `http://${host}`) return send(res, 403, { error: 'Origin not allowed' });
      if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(await readFile(indexPath)); }
      if (req.url === '/v1/draft' && (req.method === 'GET' || req.method === 'PUT')) {
        const token = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
        if (!token) return send(res, 401, { error: 'Recovery code required' });
        const hash = createHash('sha256').update(token).digest('hex');
        if (req.method === 'GET') {
          const saved = store.getDraft(hash);
          return saved ? send(res, 200, { draft: JSON.parse(saved.data), revision: saved.revision }) : send(res, 404, { error: 'No backup for this recovery code' });
        }
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'JSON required' });
        let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 32768) return send(res, 413, { error: 'Draft too large' }); }
        let body; try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'Invalid JSON' }); }
        const d = body?.draft;
        if (!Number.isSafeInteger(body?.revision) || body.revision < 0 || !d || !Number.isInteger(d.step) || d.step < 0 || d.step > 3 || !Array.isArray(d.complete) || d.complete.length !== 4 || d.complete.some(x => typeof x !== 'boolean') || !d.values || typeof d.values !== 'object' || Array.isArray(d.values) || Object.values(d.values).some(x => typeof x !== 'string' || x.length > 2000)) return send(res, 400, { error: 'Invalid draft' });
        return send(res, 200, { revision: store.putDraft(hash, JSON.stringify(d), body.revision) });
      }
      if (req.method === 'GET' && req.url === '/v1/quote') return send(res, 200, { cents: quoteCents(), models: MODELS, wallet: store.wallet(), posts: false });
      if (req.method === 'POST' && req.url === '/v1/cost-reconciliation') {
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'JSON required' });
        let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 1024) return send(res, 413, { error: 'Request too large' }); }
        let body; try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'Invalid JSON' }); }
        return send(res, 200, { wallet: store.reconcileCost(body?.ticks) });
      }
      if (req.method === 'GET' && /^\/v1\/jobs\/[A-Za-z0-9_-]{1,100}$/.test(req.url)) {
        const j = store.job(req.url.slice('/v1/jobs/'.length)); return j ? send(res, 200, publicJob(j)) : send(res, 404, { error: 'Not found' });
      }
      if (req.method !== 'POST' || req.url !== '/v1/jobs') return send(res, 404, { error: 'Not found' });
      if (!apiKey) return send(res, 503, { error: 'XAI_API_KEY is missing' });
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'JSON required' });
      const id = req.headers['idempotency-key'];
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return send(res, 400, { error: 'Valid Idempotency-Key required' });
      let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 4096) return send(res, 413, { error: 'Request too large' }); }
      let body; try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'Invalid JSON' }); }
      const brief = typeof body?.business === 'string' ? body.business.trim() : '';
      if (brief.length < 8 || brief.length > 280) return send(res, 400, { error: 'Business description must be 8 to 280 characters' });
      const { existing } = store.start(id, brief, quoteCents());
      if (existing) return send(res, 200, publicJob(existing));
      const bots = createBots({ apiKey, baseUrl, request, pause, beforeCall: () => store.beforeCall(id), recordCost: ticks => store.recordCost(id, ticks) });
      try {
        const prompt = await bots.writer(brief);
        const still = await bots.still(prompt);
        const titlePack = await bots.uploader(brief);
        const video = await bots.editor(prompt, still);
        if (!safeUrl(video)) throw new Error('Video URL invalid');
        store.success(id, { prompt, still, titlePack, video, models: MODELS });
        return send(res, 201, publicJob(store.job(id)));
      } catch (error) {
        store.fail(id, error.message);
        return send(res, 502, publicJob(store.job(id)));
      }
    } catch (error) { return send(res, error.status || 500, { error: error.status ? error.message : 'Server error' }); }
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { process.loadEnvFile(); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const initial = Number(process.env.INITIAL_BALANCE_CENTS || '600');
  const cap = Number(process.env.XAI_SPEND_CAP_TICKS || '10000000000');
  if (!Number.isSafeInteger(initial) || initial < 0 || !Number.isSafeInteger(cap) || cap <= 0) throw new Error('Invalid wallet configuration');
  const store = openStore(process.env.DATA_PATH || 'data/desk.sqlite', initial, cap);
  const port = Number(process.env.PORT || 8787);
  const apiKey = process.env.XAI_API_KEY === 'YOUR_API_KEY' ? '' : process.env.XAI_API_KEY;
  makeServer({ store, apiKey, baseUrl: process.env.XAI_BASE_URL }).listen(port, '127.0.0.1', () => console.log(`Shorts Desk listening on http://127.0.0.1:${port}`));
}
