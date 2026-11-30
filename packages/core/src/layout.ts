// GharTrack layout engine: turns spoken requirements into a conceptual floor plan.
// Plan coordinates are in feet: x = 0..plot.w (left→right), y = 0..plot.d (front/road → back).
// NOTE: conceptual massing only — not structural or bylaw-compliant drawings.

import type { CommandResult, Design, DesignCommand, Layout, PlacedRoom, Rect, Requirements, Room, RoomRef, RoomType } from './types';

export const COST_PER_SQFT = 1850; // indicative tier-2 city construction rate (₹/sq ft), for rough estimates only

const DEF: Partial<Record<RoomType, { name: string; w: number }>> = {
  living: { name: 'Living Hall', w: 200 }, dining: { name: 'Dining', w: 100 }, kitchen: { name: 'Kitchen', w: 100 },
  pooja: { name: 'Pooja Room', w: 36 }, bath: { name: 'Common Bath', w: 40 }, bedroom: { name: 'Bedroom', w: 135 },
  lounge: { name: 'Family Lounge', w: 110 }, study: { name: 'Study', w: 90 }, store: { name: 'Store Room', w: 40 },
  utility: { name: 'Utility', w: 40 },
};

let _id = 0;
const uid = (p: string) => `${p}${Date.now().toString(36).slice(-3)}${(_id++).toString(36)}`;

function room(type: RoomType, floor: number, extra: Partial<Room> = {}): Room {
  const d = DEF[type]!;
  return { id: uid(type.slice(0, 3)), type, name: d.name, floor, weight: d.w, ...extra };
}

export function createDesign(req: Requirements): Design {
  const f = req.features || {};
  const floors = req.floors || 1;
  const nBed = Math.max(1, Math.min(6, req.bedrooms || 2));
  const rooms: Room[] = [];
  const top = floors - 1;
  // ground floor public spaces
  rooms.push(room('living', 0));
  if (f.pooja) rooms.push(room('pooja', 0));
  if (f.dining || f.openKitchen || nBed >= 2) rooms.push(room('dining', 0, f.openKitchen ? { open: true } : {}));
  rooms.push(room('kitchen', 0, f.openKitchen ? { name: 'Open Kitchen', weight: 120, open: true } : {}));
  if (f.utility) rooms.push(room('utility', 0));
  if (f.store) rooms.push(room('store', 0));
  rooms.push(room('bath', 0));
  if (f.openKitchen) rooms[0].open = true;

  // bedrooms distribution
  const bedFloors: number[] = [];
  if (floors === 1) for (let i = 0; i < nBed; i++) bedFloors.push(0);
  else {
    const groundBeds = nBed >= 3 ? 1 : 0;
    for (let i = 0; i < groundBeds; i++) bedFloors.push(0);
    for (let i = groundBeds, k = 0; i < nBed; i++, k++) bedFloors.push(1 + (k % (floors - 1)));
  }
  // master on the top-most floor that has bedrooms
  const masterFloor = Math.max(...bedFloors);
  let mi = bedFloors.lastIndexOf(masterFloor);
  let bn = 2;
  bedFloors.forEach((fl, i) => {
    if (i === mi) {
      const m = room('bedroom', fl, { name: 'Master Bedroom', weight: 170, master: true });
      rooms.push(m);
      rooms.push(room('bath', fl, { name: 'Master Bath', attachedTo: m.id }));
    } else {
      const label = fl === 0 && floors > 1 ? 'Parents Bedroom' : `Bedroom ${bn++}`;
      rooms.push(room('bedroom', fl, { name: label }));
    }
  });
  for (let fl = 1; fl < floors; fl++) {
    { const at = rooms.findIndex((r) => r.floor === fl); rooms.splice(at < 0 ? rooms.length : at, 0, room('lounge', fl)); }
    if (!rooms.some((r) => r.floor === fl && r.type === 'bath' && !r.attachedTo)) rooms.push(room('bath', fl, { name: fl === 1 ? 'Bath 2' : `Bath ${fl + 1}` }));
  }
  if (f.study) rooms.push(room('study', top));
  if (f.guest && nBed < 4) rooms.push(room('bedroom', 0, { name: 'Guest Bedroom' }));
  const extraBaths = (req.bathrooms || 0) - rooms.filter((r) => r.type === 'bath').length;
  for (let i = 0; i < extraBaths; i++) rooms.push(room('bath', i % floors, { name: `Bath ${rooms.filter((r) => r.type === 'bath').length + 1}` }));

  return {
    plot: req.plot || { w: 30, d: 40 },
    floors,
    budget: req.budget || null,
    facing: req.facing || 'east',
    openKitchen: !!f.openKitchen,
    garden: !!f.garden,
    parking: !!f.parking,
    balcony: f.balcony ? { side: req.balconySide || (f.garden ? 'front' : 'front'), floor: top } : null,
    rooms,
    version: 1,
  };
}

// ---------- Packing ----------
interface Cell { idx: number; x: number; y: number; w: number; d: number }

function cellPenalty(c: Cell, type: RoomType): number {
  const ar = Math.max(c.w / c.d, c.d / c.w);
  let p = (ar - 1) ** 2 * (ar > 2.2 ? 8 : ar > 1.7 ? 3 : 1) * (type === 'living' ? 0.6 : 1);
  if (Math.min(c.w, c.d) < 4.5) p += 80;
  const cap = ({ bath: 65, pooja: 60, store: 70, utility: 90 } as Partial<Record<RoomType, number>>)[type];
  if (cap && c.w * c.d > cap) p += (c.w * c.d - cap) / 4;
  return p;
}

// Slice-and-dice into rows (front→back) preserving room order; tries every contiguous row split.
function packRows(list: Room[], bx: number, by: number, bw: number, bd: number): { cells: Cell[]; score: number } {
  const total = list.reduce((s, r) => s + r.weight, 0);
  const scale = (bw * bd) / total;
  const areas = list.map((r) => r.weight * scale);
  const n = list.length;
  let best: { cells: Cell[]; score: number } | null = null;
  const evaluate = (rows: [number, number][]) => {
    let y = by, score = 0;
    const cells: Cell[] = [];
    for (const [s, e] of rows) {
      const rowArea = areas.slice(s, e).reduce((a, b) => a + b, 0);
      const h = rowArea / bw;
      let x = bx, i = s;
      while (i < e) {
        const wi = areas[i] / h;
        if (wi < 0.5 * h && i + 1 < e && areas[i + 1] / h < 1.1 * h) {
          let j = i + 1, colA = areas[i];
          while (j < e && j - i < 3 && areas[j] / h < 0.75 * h) { colA += areas[j]; j++; }
          const cw = colA / h;
          let yy = y;
          for (let k = i; k < j; k++) { const dd = areas[k] / cw; cells.push({ idx: k, x, y: yy, w: cw, d: dd }); yy += dd; }
          x += cw; i = j;
        } else { cells.push({ idx: i, x, y, w: wi, d: h }); x += wi; i++; }
      }
      y += h;
    }
    for (const c of cells) score += cellPenalty(c, list[c.idx].type) * (areas[c.idx] / 100);
    if (!best || score < best.score) best = { cells, score };
  };
  const rec = (start: number, rowsLeft: number, acc: [number, number][]) => {
    if (rowsLeft === 1) { evaluate([...acc, [start, n]]); return; }
    for (let end = start + 1; end <= n - rowsLeft + 1; end++) rec(end, rowsLeft - 1, [...acc, [start, end]]);
  };
  for (let r = 1; r <= Math.min(5, n); r++) rec(0, r, []);
  return best!;
}

function packRect(list: Room[], bx: number, by: number, bw: number, bd: number): { cells: Cell[]; score: number } {
  if (!list.length) return { cells: [], score: 0 };
  const a = packRows(list, bx, by, bw, bd);
  // transposed: columns left→right (swap axes)
  const t = packRows(list, by, bx, bd, bw);
  const tc = { score: t.score * 1.15, cells: t.cells.map((c) => ({ idx: c.idx, x: c.y, y: c.x, w: c.d, d: c.w })) };
  return a.score <= tc.score ? a : tc;
}

// Pack into an L-shape around a stair core at the rear-left: a full-width front block plus a rear block
// beside the stairs. The split depth adapts so each room's area stays proportional to its weight.
function packL(list: Room[], fp: Rect, sw: number, sd: number): { cells: Cell[]; rd: number } {
  const W = fp.w, D = fp.d;
  const total = list.reduce((s, r) => s + r.weight, 0);
  let best: { score: number; rd: number; cells: Cell[] } | null = null;
  for (let k = 1; k < list.length; k++) {
    const f = list.slice(0, k).reduce((s, r) => s + r.weight, 0) / total;
    let rd = (W * D * (1 - f)) / (W - f * sw);
    rd = Math.max(sd, Math.min(D - 8, rd));
    const front = { x: fp.x, y: fp.y, w: W, d: D - rd };
    const rear = { x: fp.x + sw, y: fp.y + D - rd, w: W - sw, d: rd };
    const p1 = packRect(list.slice(0, k), front.x, front.y, front.w, front.d);
    const p2 = packRect(list.slice(k), rear.x, rear.y, rear.w, rear.d);
    const realF = (front.w * front.d) / (front.w * front.d + rear.w * rear.d);
    const score = p1.score + p2.score + (Math.abs(realF - f) * 30) ** 2;
    if (!best || score < best.score) best = { score, rd, cells: p1.cells.concat(p2.cells.map((c) => ({ ...c, idx: c.idx + k }))) };
  }
  // option: every room in the front block, rear block becomes a utility / wash area
  const pAll = packRect(list, fp.x, fp.y, W, D - sd);
  const util = { idx: -1, x: fp.x + sw, y: fp.y + D - sd, w: W - sw, d: sd };
  if (!best || pAll.score + 6 < best.score) return { cells: pAll.cells.concat([util]), rd: sd };
  return best;
}

export function computeLayout(design: Design): Layout {
  const { plot, floors } = design;
  const side = plot.w >= 30 ? 3 : 2;
  const rear = 3;
  const front = design.garden || design.parking ? Math.max(7, Math.min(12, Math.round(plot.d * 0.2))) : 5;
  const fp = { x: side, y: front, w: plot.w - 2 * side, d: plot.d - front - rear };
  const out: Layout = { plot, footprint: fp, setbacks: { side, rear, front }, floors: [], outdoor: [], builtUp: 0, estCost: 0 };
  const hasStairs = floors > 1;
  const sw = Math.min(7, fp.w * 0.3), sd = Math.min(12, fp.d * 0.4);
  for (let fl = 0; fl < floors; fl++) {
    const list = design.rooms.filter((r) => r.floor === fl);
    let cells: PlacedRoom[] = [];
    if (hasStairs) {
      cells.push({ id: `stairs${fl}`, type: 'stairs', name: 'Staircase', floor: fl, x: fp.x, y: fp.y + fp.d - sd, w: sw, d: sd, fixed: true });
      const p = packL(list, fp, sw, sd);
      if (p.rd - sd > 1) cells.push({ id: `lobby${fl}`, type: 'lobby', name: fl === 0 ? 'Foyer' : 'Lobby', floor: fl, x: fp.x, y: fp.y + fp.d - p.rd, w: sw, d: p.rd - sd, fixed: true });
      cells = cells.concat(p.cells.map((c) => (c.idx < 0 ? { id: `util${fl}`, type: 'utility', name: 'Utility / Wash', floor: fl, fixed: true, x: c.x, y: c.y, w: c.w, d: c.d } : { ...list[c.idx], x: c.x, y: c.y, w: c.w, d: c.d })));
    } else {
      const p = packRect(list, fp.x, fp.y, fp.w, fp.d);
      cells = p.cells.map((c) => ({ ...list[c.idx], x: c.x, y: c.y, w: c.w, d: c.d }));
    }
    out.floors.push({ index: fl, rooms: cells });
  }
  // balcony
  if (design.balcony) {
    const b = design.balcony;
    const fl = Math.min(b.floor ?? floors - 1, floors - 1);
    let rect: Rect;
    if (b.side === 'front') { const dep = Math.min(4, front - 1); const len = fp.w * 0.6; rect = { x: fp.x + (fp.w - len) / 2, y: fp.y - dep, w: len, d: dep }; }
    else if (b.side === 'back') { const dep = Math.min(3.5, rear); const len = fp.w * 0.6; rect = { x: fp.x + (fp.w - len) / 2, y: fp.y + fp.d, w: len, d: dep }; }
    else { const dep = Math.min(3, side); const len = fp.d * 0.5; rect = { x: b.side === 'left' ? fp.x - dep : fp.x + fp.w, y: fp.y + (fp.d - len) / 2, w: dep, d: len }; }
    out.floors[fl].rooms.push({ id: 'balcony', type: 'balcony', name: 'Balcony', floor: fl, side: b.side, ...rect });
  }
  // outdoor
  const fs = { x: 0, y: 0, w: plot.w, d: front };
  if (design.parking) {
    const pw = Math.min(12, plot.w * 0.45);
    out.outdoor.push({ id: 'parking', type: 'parking', name: 'Car Parking', x: 0.5, y: 0.5, w: pw, d: front - 1 });
    if (design.garden) out.outdoor.push({ id: 'garden', type: 'garden', name: 'Garden', x: pw + 4, y: 0.5, w: plot.w - pw - 4.5, d: front - 1 });
  } else if (design.garden) {
    out.outdoor.push({ id: 'garden', type: 'garden', name: 'Garden', x: 0.5, y: 0.5, w: plot.w * 0.42, d: front - 1 });
    out.outdoor.push({ id: 'garden2', type: 'garden', name: 'Garden', x: plot.w * 0.58, y: 0.5, w: plot.w * 0.42 - 0.5, d: front - 1 });
  }
  void fs;
  const bal = out.floors.flatMap((f) => f.rooms).find((r) => r.type === 'balcony');
  out.builtUp = Math.round(fp.w * fp.d * floors + (bal ? bal.w * bal.d : 0));
  out.estCost = Math.round(out.builtUp * COST_PER_SQFT / 1000) * 1000;
  return out;
}

export function roomDims(layout: Layout, id: string): PlacedRoom | null {
  for (const f of layout.floors) for (const r of f.rooms) if (r.id === id) return r;
  return null;
}

export const ft = (v: number) => `${Math.round(v)}'`;
export const dimText = (r: { w: number; d: number }) => `${Math.round(r.w)}' × ${Math.round(r.d)}'`;

// ---------- Voice command application ----------
function matchRooms(design: Design, ref: RoomRef | null): Room[] {
  if (!ref) return [];
  const rs = design.rooms;
  if (ref.type === 'master') return rs.filter((r) => r.master);
  if (ref.type === 'bedroom') {
    if (ref.label) { const l = rs.filter((r) => r.name === ref.label); if (l.length) return l; }
    if (ref.number) { const l = rs.filter((r) => r.name === `Bedroom ${ref.number}`); if (l.length) return l; }
    return rs.filter((r) => r.type === 'bedroom' && !r.master).slice(0, 1).concat(rs.filter((r) => r.type === 'bedroom' && !r.master).length ? [] : rs.filter((r) => r.master));
  }
  if (ref.type === 'bath' && /attached/.test(ref.text)) return rs.filter((r) => r.type === 'bath' && r.attachedTo);
  return rs.filter((r) => r.type === ref.type).slice(0, ref.type === 'bath' ? 1 : 99);
}

const LABEL: Record<string, string> = { living: 'living hall', dining: 'dining', kitchen: 'kitchen', pooja: 'pooja room', bath: 'bathroom', bedroom: 'bedroom', master: 'master bedroom', study: 'study', store: 'store room', utility: 'utility', balcony: 'balcony', garden: 'garden', parking: 'car parking', stairs: 'staircase', lounge: 'lounge' };
const FLOORNAME = (i: number) => (i === 0 ? 'ground floor' : i === 1 ? 'first floor' : i === 2 ? 'second floor' : 'third floor');

// returns { design, message, changed:[ids], ok }
export function applyCommand(design: Design, cmd: DesignCommand): CommandResult {
  const d = structuredClone(design);
  d.version = (d.version || 1) + 1;
  const fail = (message: string): CommandResult => ({ design, message, changed: [], ok: false });
  switch (cmd.action) {
    case 'resize': case 'setSize': {
      if (cmd.ref.type === 'balcony' || cmd.ref.type === 'garden' || cmd.ref.type === 'parking') return fail(`The ${LABEL[cmd.ref.type]} size follows the plot setbacks in this concept. Try resizing a room instead.`);
      const targets = matchRooms(d, cmd.ref);
      if (!targets.length) return fail(`I couldn't find a ${cmd.ref.text} in the design.`);
      const before = computeLayout(design);
      const t = targets[0];
      const b = roomDims(before, t.id)!;
      let a: PlacedRoom = b;
      for (let tries = 0; tries < 5; tries++) {
        targets.forEach((x) => { x.weight = cmd.action === 'setSize' && tries === 0 ? cmd.w * cmd.d : Math.max(20, x.weight * (cmd.action === 'setSize' ? (cmd.w * cmd.d > b.w * b.d ? 1.15 : 0.87) : cmd.factor)); });
        a = roomDims(computeLayout(d), t.id)!;
        const grew = a.w * a.d > b.w * b.d * 1.08, shrank = a.w * a.d < b.w * b.d * 0.93;
        const wantGrow = cmd.action === 'setSize' ? cmd.w * cmd.d > b.w * b.d : cmd.factor > 1;
        if ((wantGrow && grew) || (!wantGrow && shrank)) break;
      }
      const verb = cmd.action === 'setSize' ? 'resized' : cmd.factor > 1 ? 'made bigger' : 'made smaller';
      return { design: d, ok: true, changed: targets.map((x) => x.id), message: `${t.name} ${verb}: ${dimText(b)} → ${dimText(a)}. Other rooms on the ${FLOORNAME(t.floor)} adjusted to fit.` };
    }
    case 'add': {
      const type = cmd.type === 'master' ? 'bedroom' : cmd.type;
      if (type === 'balcony') { d.balcony = { side: 'front', floor: d.floors - 1 }; return { design: d, ok: true, changed: ['balcony'], message: `Added a balcony at the front of the ${FLOORNAME(d.floors - 1)}.` }; }
      if (type === 'garden') { d.garden = true; return { design: d, ok: true, changed: ['garden'], message: 'Added a garden in the front open space.' }; }
      if (type === 'parking') { d.parking = true; return { design: d, ok: true, changed: ['parking'], message: 'Added car parking in the front setback.' }; }
      if (type === 'stairs') return fail('Stairs are added automatically when the house has more than one floor.');
      if (!DEF[type]) return fail(`I can't add a ${cmd.type} yet.`);
      const refRooms = matchRooms(d, cmd.ref);
      const ref = refRooms[0];
      let floor = cmd.floor != null ? (cmd.floor < 0 ? d.floors - 1 : cmd.floor) : ref ? ref.floor : null;
      if (floor == null) {
        if (type === 'bedroom') { const counts = Array.from({ length: d.floors }, (_, i) => d.rooms.filter((r) => r.floor === i && r.type === 'bedroom').length); floor = d.floors > 1 ? counts.indexOf(Math.min(...counts.slice(1))) : 0; if (floor < 0) floor = d.floors - 1; }
        else floor = 0;
      }
      if (floor >= d.floors) return fail(`There is no ${FLOORNAME(floor)} yet. Say "add a floor" first.`);
      const extra: Partial<Room> = {};
      if (type === 'bath') {
        const n = d.rooms.filter((r) => r.type === 'bath').length + 1;
        extra.name = ref && (ref.type === 'bedroom') ? `${ref.name.replace(' Bedroom', '').replace('Bedroom', 'Bed')} Bath`.replace('Master Bath', 'Master Bath 2') : `Bath ${n}`;
        if (ref && ref.type === 'bedroom') extra.attachedTo = ref.id;
      }
      if (type === 'bedroom') {
        const n = d.rooms.filter((r) => r.type === 'bedroom').length + 1;
        extra.name = cmd.ref && cmd.ref.label ? cmd.ref.label : `Bedroom ${n}`;
      }
      const nr = room(type, floor, extra);
      const idx = ref ? d.rooms.indexOf(ref) + 1 : d.rooms.length;
      d.rooms.splice(idx, 0, nr);
      return { design: d, ok: true, changed: [nr.id], message: `Added ${nr.name}${ref ? ` beside the ${ref.name}` : ''} on the ${FLOORNAME(floor)}.` };
    }
    case 'remove': {
      const ty = cmd.ref.type;
      if (ty === 'balcony') { if (!d.balcony) return fail('There is no balcony to remove.'); d.balcony = null; return { design: d, ok: true, changed: [], message: 'Removed the balcony.' }; }
      if (ty === 'garden') { d.garden = false; return { design: d, ok: true, changed: [], message: 'Removed the garden.' }; }
      if (ty === 'parking') { d.parking = false; return { design: d, ok: true, changed: [], message: 'Removed the car parking.' }; }
      if (ty === 'stairs') return fail('The staircase is needed to reach the upper floor.');
      const targets = matchRooms(d, cmd.ref).slice(0, 1);
      if (!targets.length) return fail(`I couldn't find a ${cmd.ref.text} to remove.`);
      if (targets[0].type === 'living' || (targets[0].type === 'kitchen' && d.rooms.filter((r) => r.type === 'kitchen').length === 1)) return fail(`A home needs a ${LABEL[targets[0].type]}, so I kept it. You can make it smaller instead.`);
      d.rooms = d.rooms.filter((r) => r !== targets[0] && r.attachedTo !== targets[0].id);
      return { design: d, ok: true, changed: [], message: `Removed the ${targets[0].name}.` };
    }
    case 'move': {
      if (cmd.ref.type === 'balcony') {
        if (!d.balcony) d.balcony = { side: cmd.side, floor: d.floors - 1 };
        d.balcony.side = cmd.side;
        return { design: d, ok: true, changed: ['balcony'], message: `Moved the balcony to the ${cmd.side}${cmd.side === 'front' && d.garden ? ', overlooking the garden' : ''}.` };
      }
      if (['garden', 'parking'].includes(cmd.ref.type)) return fail(`The ${LABEL[cmd.ref.type]} stays in the front open space in this concept.`);
      const t = matchRooms(d, cmd.ref)[0];
      if (!t) return fail(`I couldn't find a ${cmd.ref.text}.`);
      const pos = cmd.side === 'back' ? 'back' : 'front';
      d.rooms = d.rooms.filter((r) => r !== t);
      const same = d.rooms.filter((r) => r.floor === t.floor);
      const anchor = pos === 'front' ? same[0] : same[same.length - 1];
      const ai = anchor ? d.rooms.indexOf(anchor) + (pos === 'back' ? 1 : 0) : d.rooms.length;
      d.rooms.splice(ai, 0, t);
      return { design: d, ok: true, changed: [t.id], message: `Moved the ${t.name} towards the ${pos} of the ${FLOORNAME(t.floor)}.${['left', 'right'].includes(cmd.side) ? ' (Rooms can be moved front or back.)' : ''}` };
    }
    case 'moveFloor': {
      const fl = cmd.floor < 0 ? d.floors - 1 : cmd.floor;
      if (fl >= d.floors) return fail(`There is no ${FLOORNAME(fl)}. Say "add a floor" first.`);
      if (cmd.ref.type === 'balcony' && d.balcony) { d.balcony.floor = fl; return { design: d, ok: true, changed: ['balcony'], message: `Balcony moved to the ${FLOORNAME(fl)}.` }; }
      const t = matchRooms(d, cmd.ref)[0];
      if (!t) return fail(`I couldn't find a ${cmd.ref.text}.`);
      t.floor = fl;
      d.rooms.forEach((r) => { if (r.attachedTo === t.id) r.floor = fl; });
      return { design: d, ok: true, changed: [t.id], message: `Moved the ${t.name} to the ${FLOORNAME(fl)}.` };
    }
    case 'addFloor': case 'setFloors': {
      const target = cmd.action === 'setFloors' ? cmd.floors : d.floors + 1;
      if (target > 4) return fail('This prototype supports up to G+3.');
      if (target < d.floors) return applyCommand(design, { action: 'removeFloor' });
      while (d.floors < target) {
        const fl = d.floors;
        d.floors++;
        d.rooms.push(room('lounge', fl));
        d.rooms.push(room('bedroom', fl, { name: `Bedroom ${d.rooms.filter((r) => r.type === 'bedroom').length + 1}` }));
        d.rooms.push(room('bath', fl, { name: `Bath ${d.rooms.filter((r) => r.type === 'bath').length + 1}` }));
        d.rooms.push(room('bedroom', fl, { name: `Bedroom ${d.rooms.filter((r) => r.type === 'bedroom').length + 1}` }));
      }
      if (d.balcony) d.balcony.floor = d.floors - 1;
      return { design: d, ok: true, changed: d.rooms.filter((r) => r.floor === d.floors - 1).map((r) => r.id), message: `The house is now G+${d.floors - 1}. Added a ${FLOORNAME(d.floors - 1)} with a lounge, two bedrooms and a bath.` };
    }
    case 'removeFloor': {
      if (d.floors <= 1) return fail('The house already has only a ground floor.');
      const fl = d.floors - 1;
      const removed = d.rooms.filter((r) => r.floor === fl);
      d.rooms = d.rooms.filter((r) => r.floor !== fl);
      d.floors--;
      if (d.balcony) d.balcony.floor = d.floors - 1;
      return { design: d, ok: true, changed: [], message: `Removed the ${FLOORNAME(fl)} (${removed.length} rooms). The house is now ${d.floors === 1 ? 'ground floor only' : 'G+' + (d.floors - 1)}.` };
    }
    case 'facing':
      d.facing = cmd.facing;
      return { design: d, ok: true, changed: [], message: `Marked the plot as ${cmd.facing}-facing.` };
    default:
      return fail("Sorry, I didn't understand that change.");
  }
}
