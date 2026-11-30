// SQLite persistence using Node's built-in driver (no native build step, no external service).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Design, Entry, Milestone, Project } from '@ghartrack/core';
import { config } from './config.js';

fs.mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(config.dataDir, 'ghartrack.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    budget INTEGER NOT NULL,
    design_json TEXT NOT NULL,
    changes_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS milestones (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    work TEXT NOT NULL,
    floor INTEGER,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    date TEXT,
    sort INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_milestones_project ON milestones(project_id);
  CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    ts INTEGER NOT NULL,
    kind TEXT NOT NULL,
    data_json TEXT NOT NULL,
    photo_url TEXT,
    transcript TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_entries_project_date ON entries(project_id, date);
`);
// migration for databases created before accounts existed
if (!(db.prepare('PRAGMA table_info(projects)').all() as { name: string }[]).some((c) => c.name === 'user_id')) {
  db.exec('ALTER TABLE projects ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id)');

export interface User { id: string; name: string; email: string; lang: string }
export interface ProjectSummary { id: string; name: string; startDate: string; budget: number; updatedAt: string }

export const users = {
  create(u: User & { passwordHash: string }): void {
    db.prepare('INSERT INTO users (id, name, email, password_hash, lang) VALUES (?, ?, ?, ?, ?)').run(u.id, u.name, u.email, u.passwordHash, u.lang);
  },
  byEmail(email: string): (User & { passwordHash: string }) | null {
    const r = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as Row | undefined;
    return r ? { id: r.id, name: r.name, email: r.email, lang: r.lang, passwordHash: r.password_hash } : null;
  },
  byId(id: string): User | null {
    const r = db.prepare('SELECT id, name, email, lang FROM users WHERE id = ?').get(id) as Row | undefined;
    return r ? { id: r.id, name: r.name, email: r.email, lang: r.lang } : null;
  },
  update(id: string, patch: { name?: string; lang?: string }): void {
    if (patch.name) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(patch.name, id);
    if (patch.lang) db.prepare('UPDATE users SET lang = ? WHERE id = ?').run(patch.lang, id);
  },
};

type Row = Record<string, any>;

function rowToEntry(r: Row): Entry {
  return { ...JSON.parse(r.data_json), id: r.id, date: r.date, ts: r.ts, kind: r.kind, photo: r.photo_url, transcript: r.transcript };
}
function rowToMilestone(r: Row): Milestone {
  return { id: r.id, work: r.work, floor: r.floor, name: r.name, status: r.status, date: r.date, sort: r.sort };
}

export const repo = {
  list(userId: string): ProjectSummary[] {
    return (db.prepare('SELECT id, name, start_date, budget, updated_at FROM projects WHERE user_id = ? ORDER BY updated_at DESC').all(userId) as Row[])
      .map((r) => ({ id: r.id, name: r.name, startDate: r.start_date, budget: r.budget, updatedAt: r.updated_at }));
  },

  ownerOf(id: string): string | null {
    const r = db.prepare('SELECT user_id FROM projects WHERE id = ?').get(id) as Row | undefined;
    return r ? r.user_id : null;
  },

  touch(id: string): void { db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE id = ?").run(id); },

  remove(id: string): void { db.prepare('DELETE FROM projects WHERE id = ?').run(id); },

  get(id: string): Project | null {
    const p = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as Row | undefined;
    if (!p) return null;
    const milestones = (db.prepare('SELECT * FROM milestones WHERE project_id = ? ORDER BY sort').all(id) as Row[]).map(rowToMilestone);
    const entries = (db.prepare('SELECT * FROM entries WHERE project_id = ? ORDER BY date, ts').all(id) as Row[]).map(rowToEntry);
    return { id: p.id, name: p.name, startDate: p.start_date, budget: p.budget, design: JSON.parse(p.design_json), changes: JSON.parse(p.changes_json), milestones, entries };
  },

  create(p: Project, userId: string): void {
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO projects (id, user_id, name, start_date, budget, design_json, changes_json) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(p.id, userId, p.name, p.startDate, Math.round(p.budget), JSON.stringify(p.design), JSON.stringify(p.changes));
      this.upsertMilestones(p.id, p.milestones);
      this.insertEntries(p.id, p.entries);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  },

  updateDesign(id: string, design: Design, changes: Project['changes'], milestones: Milestone[], budget: number, name?: string): void {
    db.exec('BEGIN');
    try {
      db.prepare("UPDATE projects SET design_json = ?, changes_json = ?, budget = ?, name = COALESCE(?, name), updated_at = datetime('now') WHERE id = ?")
        .run(JSON.stringify(design), JSON.stringify(changes), Math.round(budget), name ?? null, id);
      db.prepare('DELETE FROM milestones WHERE project_id = ?').run(id);
      this.upsertMilestones(id, milestones);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  },

  upsertMilestones(projectId: string, ms: Milestone[]): void {
    const st = db.prepare(`INSERT INTO milestones (id, project_id, work, floor, name, status, date, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET status = excluded.status, date = excluded.date, name = excluded.name, sort = excluded.sort`);
    for (const m of ms) st.run(m.id, projectId, m.work, m.floor, m.name, m.status, m.date, m.sort);
  },

  insertEntries(projectId: string, entries: Entry[]): void {
    const st = db.prepare('INSERT INTO entries (id, project_id, date, ts, kind, data_json, photo_url, transcript) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const e of entries) {
      const { id, date, ts, kind, photo, transcript, ...data } = e;
      st.run(id, projectId, date, ts, kind, JSON.stringify(data), photo ?? null, transcript ?? null);
    }
  },

  deleteEntry(projectId: string, entryId: string): boolean {
    return Number(db.prepare('DELETE FROM entries WHERE project_id = ? AND id = ?').run(projectId, entryId).changes) > 0;
  },
};
