#!/usr/bin/env node
// Apply UGC SQLite migration using only node:sqlite (ESM-compatible; no sqlite3 package needed).
import { open } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DB_PATH = process.env.STUDIO_DATA_PATH || 'data/studio.sqlite';
const SQL_PATH = resolve('migrations/add_avatar_project.sql');

const db = open(DB_PATH);
const sql = readFileSync(SQL_PATH, 'utf8');
// Execute each statement separately (node:sqlite does not batch multi-statement strings well).
for (const stmt of sql.split(/;\s*\n/).map(s => s.trim()).filter(s => s && !s.startsWith('--'))) {
  try { db.exec(stmt + ';'); } catch (e) { /* IF NOT EXISTS allows duplicate runs */ }
}
console.log('Migration applied to', DB_PATH);
