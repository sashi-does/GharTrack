// Realistic sample project: a G+1, 3BHK home in Warangal, ~4 months into construction.
// Dates are shifted relative to "today" so time-based questions ("this month") always have data.
import { createDesign } from './layout';
import { findMilestone, isoDate, makeMilestones, newId } from './tracking';
import type { Category, Entry, Project, WorkType } from './types';

/** Simple illustrated site photo (SVG data URL) for a construction stage 0..6. */
export function stagePhoto(label: string, stage: number): string {
  const bx = 110, bw = 260, gy = 220;
  const parts: string[] = [];
  parts.push(`<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ec5e8"/><stop offset="1" stop-color="#e8f3f8"/></linearGradient></defs>`);
  parts.push(`<rect width="480" height="320" fill="url(#s)"/><rect y="${gy}" width="480" height="100" fill="#b49a74"/>`);
  for (let i = 0; i < 30; i++) parts.push(`<rect x="${(i * 53) % 480}" y="${230 + ((i * 37) % 70)}" width="6" height="3" fill="#9d8460"/>`);
  if (stage === 0) parts.push(`<circle cx="240" cy="190" r="18" fill="#ff9f1c"/><rect x="225" y="205" width="30" height="15" fill="#e65100"/>`);
  if (stage >= 1) parts.push(`<rect x="${bx - 10}" y="${gy - 8}" width="${bw + 20}" height="14" fill="#8d8a84"/>`);
  if (stage === 1) for (let i = 0; i < 5; i++) parts.push(`<rect x="${bx + i * 62}" y="${gy - 2}" width="18" height="22" fill="#6b5a45"/>`);
  const cols = (y0: number, h: number) => { for (let i = 0; i < 5; i++) parts.push(`<rect x="${bx + i * 62}" y="${y0 - h}" width="14" height="${h}" fill="#a7a39b"/>`); };
  const slab = (y: number) => parts.push(`<rect x="${bx - 12}" y="${y}" width="${bw + 24}" height="12" fill="#bdb8ae"/>`);
  const bricks = (y0: number, h: number) => {
    for (let r = 0; r < h / 10; r++) for (let i = 0; i < bw / 22; i++)
      parts.push(`<rect x="${bx + i * 22 + (r % 2 ? 11 : 0)}" y="${y0 - (r + 1) * 10}" width="20" height="8" fill="${(r + i) % 2 ? '#b5523b' : '#a64a35'}"/>`);
  };
  if (stage >= 2) cols(gy - 8, 80);
  if (stage >= 3) slab(gy - 100);
  if (stage >= 4) bricks(gy - 8, 80);
  if (stage >= 5) cols(gy - 100, 70);
  if (stage >= 6) bricks(gy - 100, 50);
  if (stage >= 2) for (const px of [bx - 22, bx + bw + 22]) parts.push(`<line x1="${px}" y1="${gy}" x2="${px}" y2="${gy - 150}" stroke="#7a5a3a" stroke-width="3"/>`);
  parts.push(`<rect y="282" width="480" height="38" fill="rgba(0,0,0,0.55)"/><text x="14" y="307" font-family="system-ui,sans-serif" font-size="18" font-weight="600" fill="#fff">${label.replace(/&/g, '&amp;')}</text>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 320">${parts.join('')}</svg>`;
  return `data:image/svg+xml;base64,${typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(svg))) : (globalThis as any).Buffer.from(svg).toString('base64')}`;
}

export function demoProject(today = new Date()): Project {
  const design = createDesign({
    bedrooms: 3, floors: 2, plot: { w: 30, d: 40 }, budget: 3500000, balconySide: 'front',
    features: { kitchen: true, openKitchen: true, pooja: true, balcony: true, garden: true },
  });
  const off = Math.round((Date.parse(isoDate(today)) - Date.parse('2026-11-30')) / 864e5);
  const D = (d: string) => isoDate(new Date(Date.parse(d + 'T12:00:00') + off * 864e5));
  const p: Project = {
    id: newId(),
    name: 'Lakshmi & Ravi’s Home · Warangal',
    startDate: D('2026-08-03'),
    budget: 3500000,
    design,
    changes: [{ text: 'Design created by voice: 3 bedrooms, open kitchen, pooja room, balcony facing the garden, 30×40 plot, G+1.', at: D('2026-07-28') }],
    milestones: makeMilestones(design),
    entries: [],
  };
  let ts = 0;
  const E = (date: string, o: Partial<Entry>) => p.entries.push({ id: newId(), date: D(date), ts: ++ts, transcript: null, photo: null, ...o } as Entry);
  const prog = (date: string, work: WorkType, floor: number | null, status: 'done' | 'in_progress', stage: number | null) => {
    const m = findMilestone(p.milestones, work, floor)!;
    m.status = status;
    if (status === 'done') m.date = D(date);
    E(date, { kind: 'progress', work, floor, status, percent: null, milestoneId: m.id, milestoneName: m.name, photo: stage == null ? null : stagePhoto(`${m.name} — ${status === 'done' ? 'completed' : 'in progress'}`, stage) });
  };
  const pay = (date: string, amount: number, payee: string, category: Category, note = '') => E(date, { kind: 'payment', amount, payee, category, note });
  const mat = (date: string, material: string, qty: number, unit: string, cost: number) => E(date, { kind: 'material', material, qty, unit, cost });

  prog('2026-08-03', 'site', null, 'done', 0);
  pay('2026-08-03', 25000, 'Engineer', 'Professional & approvals', 'Structural drawing & soil test');
  pay('2026-08-04', 18000, 'Municipality', 'Professional & approvals', 'Building permit fee');
  pay('2026-08-06', 100000, 'Contractor', 'Labour', 'Advance');
  mat('2026-08-08', 'Cement', 100, 'bags', 38000);
  mat('2026-08-08', 'Steel (TMT)', 1.5, 'tonnes', 102000);
  mat('2026-08-09', 'Sand', 4, 'loads', 36000);
  mat('2026-08-09', 'Aggregate', 3, 'loads', 21000);
  prog('2026-08-21', 'foundation', null, 'done', 1);
  pay('2026-08-21', 45000, 'Labour', 'Labour', 'Foundation labour');
  prog('2026-09-03', 'plinth', null, 'done', null);
  mat('2026-09-04', 'Bricks', 8000, 'nos', 72000);
  pay('2026-09-05', 80000, 'Contractor', 'Labour');
  mat('2026-09-15', 'Cement', 150, 'bags', 57000);
  mat('2026-09-15', 'Steel (TMT)', 2, 'tonnes', 136000);
  prog('2026-09-25', 'columns', 0, 'done', 2);
  pay('2026-09-26', 35000, 'Mason', 'Labour');
  prog('2026-10-10', 'slab', 0, 'done', 3);
  pay('2026-10-10', 120000, 'Contractor', 'Labour', 'Slab casting');
  pay('2026-10-11', 40000, 'Labour', 'Labour', 'Slab curing crew');
  mat('2026-10-12', 'Sand', 3, 'loads', 27000);
  prog('2026-10-27', 'walls', 0, 'done', 4);
  prog('2026-10-30', 'columns', 1, 'done', 5);
  mat('2026-10-30', 'Bricks', 6000, 'nos', 54000);
  mat('2026-10-31', 'Cement', 80, 'bags', 30400);
  prog('2026-11-08', 'walls', 1, 'in_progress', 6);
  pay('2026-11-08', 30000, 'Mason', 'Labour');
  prog('2026-11-14', 'plumbing', null, 'in_progress', null);
  prog('2026-11-18', 'electrical', null, 'in_progress', null);
  pay('2026-11-18', 15000, 'Electrician', 'Labour', 'Conduit work');
  mat('2026-11-19', 'Pipes', 40, 'nos', 12000);
  mat('2026-11-25', 'Cement', 60, 'bags', 22800);
  pay('2026-11-26', 60000, 'Contractor', 'Labour', 'Running bill');
  return p;
}
