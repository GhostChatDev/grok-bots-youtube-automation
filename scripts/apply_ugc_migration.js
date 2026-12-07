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
  // Execute the full migration block as a single serialized exec (node:sqlite serializes by default).
  db.exec(sql);
  console.log('Migration applied to', DB_PATH);
  process.exit(0);
} catch (e) {
  const msg = String(e?.message || e);
  if (msg.toLowerCase().includes('already exists')) {
    console.log('Migration already applied (table/index exists):', DB_PATH);
    process.exit(0);
  }
  console.error('Migration failed:', msg, '| DB:', DB_PATH);
  process.exit(2);
}
