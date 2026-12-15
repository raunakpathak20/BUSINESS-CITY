// Persistence for the MVP: one JSON document written atomically (temp file + rename),
// with a rolling daily backup. Good for the first few thousand founders on one server.
// When you outgrow it, move to Postgres: docs/schema.sql maps every collection to a table.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptyDB, migrate } from '../shared/engine.js';
import { seedDemo } from '../shared/seed.js';

export function openStore(dir, { seed = false } = {}) {
  mkdirSync(join(dir, 'backups'), { recursive: true });
  const file = join(dir, 'db.json');
  let db;
  if (existsSync(file)) db = JSON.parse(readFileSync(file, 'utf8'));
  else db = seed ? seedDemo(Date.now()) : emptyDB();
  migrate(db);
  db.auth ||= { emails: {}, sessions: {} };
  db.orders ||= {};
  db.reports ||= [];

  let timer = null, dirty = false, version = 0;
  const flush = () => {
    timer = null;
    if (!dirty) return;
    dirty = false;
    const tmp = file + '.tmp';
    writeFileSync(tmp, JSON.stringify(db));
    renameSync(tmp, file);
    const day = new Date().toISOString().slice(0, 10);
    const bk = join(dir, 'backups', `db-${day}.json`);
    if (!existsSync(bk)) copyFileSync(file, bk);
  };
  // Writes are batched: one write at most every 1.5 s however busy the city is.
  const save = () => { dirty = true; version++; if (!timer) timer = setTimeout(flush, 1500); };
  save();
  return { db, save, flush, version: () => version };
}
