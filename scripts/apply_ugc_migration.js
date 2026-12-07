#!/usr/bin/env node
// Apply UGC SQLite migration using only node:sqlite (ESM-compatible; no sqlite3 package).
// Verified: node:sqlite is in Node 22.13+ (repo engine). Uses db.exec (synchronous, serialized by default).
// Any table/index creation with IF NOT EXISTS allows duplicate runs safely.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

const DB_PATH = process.env.STUDIO_DATA_PATH || 'data/studio.sqlite';
const SQL_PATH = resolve('migrations/add_avatar_project.sql');

if (!existsSync(SQL_PATH)) {
  console.error('Migration file not found:', SQL_PATH);
  process.exit(1);
}

try { mkdirSync(dirname(DB_PATH), { recursive: true }); } catch (_) {}
try {
  const db = new DatabaseSync(DB_PATH);
  const sql = readFileSync(SQL_PATH, 'utf8');
  const stmts = sql.split(/(?=CREATE TABLE IF NOT EXISTS)/gi).map(s => s.trim()).filter(s => s.length > 0);
  let applied = 0, skipped = 0, failed = 0;
  for (const stmt of stmts) {
    try { db.exec(stmt); applied++; } catch (err) {
      const m = String(err?.message || err);
      if (m.toLowerCase().includes('already exists')) { skipped++; } else { failed++; console.error('Migration stmt failed:', m, '| stmt:', stmt.slice(0, 160)); }
    }
  }
  db.close();
  console.log('Migration:', DB_PATH, '| applied:', applied, '| skipped:', skipped, '| failed:', failed);
  process.exit(failed > 0 ? 2 : 0);
} catch (e) {
  const msg = String(e?.message || e);
  if (msg.toLowerCase().includes('already exists')) {
    console.log('Migration already applied (table/index exists):', DB_PATH);
    process.exit(0);
  }
  console.error('Migration failed:', msg, '| DB:', DB_PATH);
  process.exit(2);
}
