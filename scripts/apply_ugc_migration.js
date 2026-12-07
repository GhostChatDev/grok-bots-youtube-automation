// Apply UGC SQLite migration to STUDIO_DATA_PATH (default: data/studio.sqlite)
// Only creates new tables; never deletes existing data or breaks approval_states.
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.STUDIO_DATA_PATH || 'data/studio.sqlite';
const SQL_PATH = path.join(__dirname, '..', 'migrations', 'add_avatar_project.sql');

function main() {
  const sqlite3 = require('sqlite3');
  const dbDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
  const db = new sqlite3.Database(DB_PATH);
  const sql = fs.readFileSync(SQL_PATH, 'utf8');
  sql.split(';').forEach(stmt => {
    const s = stmt.trim();
    if (!s) return;
    db.run(s, err => {
      if (err && !err.message.includes('already exists')) {
        console.error('Migration error:', err.message, '| stmt:', s.slice(0, 120));
      }
    });
  });
  db.close(() => console.log('Migration applied (if needed) at', DB_PATH));
}
main();
