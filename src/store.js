import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openStore(path, initialCents, capTicks) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS wallet (id INTEGER PRIMARY KEY CHECK(id=1), balance INTEGER NOT NULL, spent INTEGER NOT NULL DEFAULT 0, uncertain INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, brief TEXT NOT NULL, status TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL DEFAULT 0, result TEXT, error TEXT);
    CREATE TABLE IF NOT EXISTS draft_backups (token_hash TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS cost_reconciliations (id INTEGER PRIMARY KEY, job_id TEXT, ticks INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  if (!db.prepare('PRAGMA table_info(wallet)').all().some(column => column.name === 'uncertain_job')) db.exec('ALTER TABLE wallet ADD COLUMN uncertain_job TEXT');
  db.prepare('INSERT OR IGNORE INTO wallet(id,balance) VALUES(1,?)').run(initialCents);
  // An interrupted job is never replayed automatically; uncertain provider spend blocks further calls.
  db.exec("UPDATE jobs SET status='interrupted', error='Server stopped during generation; provider charges may require reconciliation.' WHERE status='running'");
  const wallet = () => db.prepare('SELECT balance,spent,uncertain,uncertain_job FROM wallet WHERE id=1').get();
  const job = id => db.prepare('SELECT * FROM jobs WHERE id=?').get(id);
  const transaction = fn => { db.exec('BEGIN IMMEDIATE'); try { const value = fn(); db.exec('COMMIT'); return value; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  return {
    wallet, job, close: () => db.close(),
    getDraft(hash) { return db.prepare('SELECT data,revision FROM draft_backups WHERE token_hash=?').get(hash); },
    putDraft(hash, data, revision) { return transaction(() => {
      const existing = db.prepare('SELECT revision FROM draft_backups WHERE token_hash=?').get(hash);
      if ((!existing && revision !== 0) || (existing && existing.revision !== revision)) throw Object.assign(new Error('Draft changed in another browser; reload or export your notes before restoring'), { status: 409 });
      const next = revision + 1;
      db.prepare('INSERT INTO draft_backups(token_hash,data,revision) VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET data=excluded.data,revision=excluded.revision').run(hash, data, next);
      return next;
    }); },
    start(id, brief, price) { return transaction(() => {
      const existing = job(id);
      if (existing) { if (existing.brief !== brief) throw Object.assign(new Error('Idempotency key already used for another brief'), { status: 409 }); return { existing }; }
      const w = wallet();
      if (w.uncertain) throw Object.assign(new Error('Provider cost needs manual reconciliation before more jobs'), { status: 503 });
      if (w.spent >= capTicks) throw Object.assign(new Error('Provider spending cap reached'), { status: 402 });
      if (db.prepare("SELECT 1 FROM jobs WHERE status='running'").get()) throw Object.assign(new Error('Another job is running'), { status: 409 });
      if (w.balance < price) throw Object.assign(new Error('Balance short'), { status: 402 });
      db.prepare("INSERT INTO jobs(id,brief,status,price) VALUES(?,?,'running',?)").run(id, brief, price);
      return { existing: null };
    }); },
    beforeCall(id) { transaction(() => {
      id ??= db.prepare("SELECT id FROM jobs WHERE status='running'").get()?.id;
      const w = wallet();
      if (w.uncertain) throw new Error('Provider cost needs reconciliation');
      if (w.spent >= capTicks) throw new Error('Provider spending cap reached');
      if (job(id)?.status !== 'running') throw new Error('Job is not running');
      db.prepare('UPDATE wallet SET uncertain=1,uncertain_job=? WHERE id=1').run(id);
    }); },
    recordCost(id, ticks) { transaction(() => {
      const w = wallet();
      if (!w.uncertain || w.uncertain_job !== id || !Number.isSafeInteger(ticks) || ticks < 0 || !Number.isSafeInteger(w.spent + ticks)) throw new Error('Invalid provider cost');
      db.prepare('UPDATE wallet SET spent=spent+?,uncertain=0,uncertain_job=NULL WHERE id=1').run(ticks);
      db.prepare('UPDATE jobs SET cost=cost+? WHERE id=?').run(ticks, id);
    }); },
    reconcileCost(ticks) { return transaction(() => {
      const w = wallet();
      if (!w.uncertain) throw Object.assign(new Error('No uncertain provider cost'), { status: 409 });
      if (db.prepare("SELECT 1 FROM jobs WHERE status='running'").get()) throw Object.assign(new Error('Wait for the running job to finish'), { status: 409 });
      if (!Number.isSafeInteger(ticks) || ticks < 0 || !Number.isSafeInteger(w.spent + ticks)) throw Object.assign(new Error('Invalid cost in USD ticks'), { status: 400 });
      db.prepare('INSERT INTO cost_reconciliations(job_id,ticks) VALUES(?,?)').run(w.uncertain_job, ticks);
      if (w.uncertain_job) db.prepare('UPDATE jobs SET cost=cost+? WHERE id=?').run(ticks, w.uncertain_job);
      db.prepare('UPDATE wallet SET spent=spent+?,uncertain=0,uncertain_job=NULL WHERE id=1').run(ticks);
      return wallet();
    }); },
    success(id, result) { transaction(() => {
      const current = job(id);
      if (!current || current.status !== 'running' || !result.video) throw new Error('Invalid job completion');
      db.prepare('UPDATE wallet SET balance=balance-? WHERE id=1').run(current.price);
      db.prepare("UPDATE jobs SET status='drafted', result=? WHERE id=?").run(JSON.stringify(result), id);
    }); },
    fail(id, message) { db.prepare("UPDATE jobs SET status='failed',error=? WHERE id=? AND status='running'").run(message, id); }
  };
}
