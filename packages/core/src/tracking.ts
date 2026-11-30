// Construction tracking domain logic: milestones, applying confirmed updates, analytics.
// Pure functions over plain objects — shared by the API (SQLite) and the browser's offline repository.
import type { Category, Design, Entry, Milestone, NewEntriesInput, Project, Query, QueryRange, WorkType } from './types';

export const CATEGORIES: Category[] = ['Labour', 'Materials', 'Professional & approvals', 'Other'];

export const newId = () =>
  (globalThis.crypto && 'randomUUID' in globalThis.crypto ? globalThis.crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 12);

export const isoDate = (d: Date = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

const FLOOR_NAME = ['Ground floor', 'First floor', 'Second floor', 'Third floor'];

export function makeMilestones(design: Design): Milestone[] {
  const m: { work: WorkType; floor: number | null; name: string }[] = [
    { work: 'site', floor: null, name: 'Site clearing & Bhoomi Pooja' },
    { work: 'foundation', floor: null, name: 'Foundation & footings' },
    { work: 'plinth', floor: null, name: 'Plinth beam' },
  ];
  for (let f = 0; f < design.floors; f++) {
    m.push({ work: 'columns', floor: f, name: `${FLOOR_NAME[f]} columns` });
    m.push({ work: 'slab', floor: f, name: `${FLOOR_NAME[f]} roof slab` });
    m.push({ work: 'walls', floor: f, name: `${FLOOR_NAME[f]} brickwork` });
  }
  m.push(
    { work: 'electrical', floor: null, name: 'Electrical wiring' },
    { work: 'plumbing', floor: null, name: 'Plumbing' },
    { work: 'plaster', floor: null, name: 'Plastering' },
    { work: 'flooring', floor: null, name: 'Flooring & tiles' },
    { work: 'doors', floor: null, name: 'Doors & windows' },
    { work: 'painting', floor: null, name: 'Painting' },
    { work: 'finishing', floor: null, name: 'Final finishing & handover' },
  );
  return m.map((x, i) => ({ ...x, id: newId(), status: 'pending', date: null, sort: i }));
}

/** Keeps progress already recorded when the design's floor count changes. */
export function syncMilestones(existing: Milestone[], design: Design): Milestone[] {
  const fresh = makeMilestones(design);
  return fresh.map((m) => {
    const old = existing.find((o) => o.work === m.work && o.floor === m.floor);
    return old ? { ...old, sort: m.sort, name: m.name } : m;
  });
}

export function findMilestone(milestones: Milestone[], work: WorkType, floor: number | null): Milestone | null {
  const ms = milestones.filter((m) => m.work === work).sort((a, b) => a.sort - b.sort);
  if (!ms.length) return null;
  if (floor != null) {
    const f = floor < 0 ? Math.max(...ms.map((m) => m.floor ?? 0)) : floor;
    const exact = ms.find((m) => m.floor === f);
    if (exact) return exact;
  }
  return ms.find((m) => m.status !== 'done') || ms[ms.length - 1];
}

export function newProject(design: Design, name = 'My Home', startDate = isoDate()): Project {
  return {
    id: newId(),
    name,
    startDate,
    budget: design.budget || 3500000,
    design,
    changes: [],
    milestones: makeMilestones(design),
    entries: [],
  };
}

/** Applies confirmed items to a project. Returns new entries and the milestones that changed. */
export function applyEntries(project: Project, input: NewEntriesInput): { entries: Entry[]; milestones: Milestone[] } {
  const date = input.date || isoDate();
  const entries: Entry[] = [];
  const touched = new Map<string, Milestone>();
  const now = Date.now();
  input.items.forEach((item, i) => {
    const { unclear: _u, ...clean } = item;
    void _u;
    const e = { ...clean, id: newId(), date, ts: now + i, transcript: input.transcript ?? null, photo: i === 0 ? input.photo ?? null : null } as Entry;
    if (e.kind === 'progress') {
      const ms = (e.milestoneId && project.milestones.find((m) => m.id === e.milestoneId)) || findMilestone(project.milestones, e.work, e.floor);
      if (ms) {
        ms.status = e.status;
        ms.date = e.status === 'done' ? date : ms.date;
        e.milestoneId = ms.id;
        e.milestoneName = ms.name;
        touched.set(ms.id, ms);
      }
    }
    entries.push(e);
  });
  if (input.photo && !input.items.length) {
    entries.push({ kind: 'note', text: 'Site photo', id: newId(), date, ts: now, photo: input.photo, transcript: input.transcript ?? null });
  }
  project.entries.push(...entries);
  return { entries, milestones: [...touched.values()] };
}

// ---------- Analytics ----------
export const expenseOf = (e: Entry) => (e.kind === 'payment' ? e.amount || 0 : e.kind === 'material' ? e.cost || 0 : 0);
export const categoryOf = (e: Entry): Category => (e.kind === 'material' ? 'Materials' : e.kind === 'payment' ? e.category || 'Other' : 'Other');

export function inRange(dateStr: string, range: QueryRange, now = new Date()): boolean {
  if (range === 'all') return true;
  const d = new Date(dateStr + 'T00:00:00');
  if (range === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  if (range === 'lastMonth') {
    const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return d.getMonth() === lm.getMonth() && d.getFullYear() === lm.getFullYear();
  }
  if (range === 'week') return now.getTime() - d.getTime() <= 7 * 864e5;
  if (range === 'today') return dateStr === isoDate(now);
  return true;
}

export function expenses(p: Project, q: Partial<Pick<Query, 'range' | 'category' | 'payee'>> = {}): Entry[] {
  return p.entries
    .filter((e) => expenseOf(e) > 0 && inRange(e.date, q.range || 'all') && (!q.category || categoryOf(e) === q.category) && (!q.payee || (e.kind === 'payment' && e.payee === q.payee)))
    .sort((a, b) => (a.date === b.date ? b.ts - a.ts : a.date < b.date ? 1 : -1));
}
export const total = (list: Entry[]) => list.reduce((s, e) => s + expenseOf(e), 0);

export function byCategory(list: Entry[]): Record<Category, number> {
  const out = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  list.forEach((e) => (out[categoryOf(e)] += expenseOf(e)));
  return out;
}

export function monthly(p: Project): { month: string; value: number }[] {
  const map = new Map<string, number>();
  for (const e of p.entries) {
    const v = expenseOf(e);
    if (v) map.set(e.date.slice(0, 7), (map.get(e.date.slice(0, 7)) || 0) + v);
  }
  return [...map.entries()].sort().map(([month, value]) => ({ month, value }));
}

export function materialTotals(p: Project) {
  const map = new Map<string, { material: string; unit: string; qty: number; cost: number; count: number }>();
  for (const e of p.entries) {
    if (e.kind !== 'material') continue;
    const k = `${e.material}|${e.unit}`;
    const cur = map.get(k) || { material: e.material, unit: e.unit, qty: 0, cost: 0, count: 0 };
    cur.qty += e.qty || 0;
    cur.cost += e.cost || 0;
    cur.count++;
    map.set(k, cur);
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost);
}

export function progressPct(p: Project): number {
  if (!p.milestones.length) return 0;
  const v = p.milestones.reduce((s, m) => s + (m.status === 'done' ? 1 : m.status === 'in_progress' ? 0.5 : 0), 0);
  return Math.round((v / p.milestones.length) * 100);
}
export const pendingMilestones = (p: Project) => p.milestones.filter((m) => m.status !== 'done').sort((a, b) => a.sort - b.sort);
export const lastDone = (p: Project) => p.milestones.filter((m) => m.status === 'done').sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1))[0] || null;

/** Human-readable one-liner for read-back and the timeline. */
export function describeItem(it: { kind: string } & Record<string, any>): string {
  switch (it.kind) {
    case 'progress': return `${it.milestoneName || it.work} ${it.status === 'done' ? 'completed' : 'in progress'}`;
    case 'material': return `${it.qty ?? '?'} ${it.unit} of ${it.material} received${it.cost ? ` for ₹${Math.round(it.cost).toLocaleString('en-IN')}` : ''}`;
    case 'payment': return `Paid ${it.amount != null ? '₹' + Math.round(it.amount).toLocaleString('en-IN') : 'an unknown amount'} to ${it.payee}${it.note ? ` (${it.note})` : ''}`;
    default: return it.text || '';
  }
}
