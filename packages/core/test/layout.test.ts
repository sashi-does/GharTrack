import { describe, expect, it } from 'vitest';
import { answerSlot, applyEntries, applyCommand, computeLayout, createDesign, demoProject, expenses, missingSlot, parseDesign, parseDesignCommand, parseUpdate, progressPct, total } from '../src';

const req = parseDesign('3 bedroom house, open kitchen, pooja room, balcony facing the garden, plot 30 by 40, G+1, budget 35 lakh');

describe('layout engine', () => {
  it('fills the footprint with every room, no overlaps', () => {
    const L = computeLayout(createDesign(req));
    expect(L.floors).toHaveLength(2);
    for (const f of L.floors) {
      const rooms = f.rooms.filter((r) => r.type !== 'balcony');
      const area = rooms.reduce((s, r) => s + r.w * r.d, 0);
      expect(area).toBeCloseTo(L.footprint.w * L.footprint.d, 0);
      for (const r of rooms) expect(Math.min(r.w, r.d)).toBeGreaterThan(3.5);
    }
  });
  it('voice edits change the model', () => {
    let d = createDesign(req);
    const bigger = applyCommand(d, parseDesignCommand('Make the kitchen bigger')!);
    expect(bigger.ok).toBe(true);
    const k0 = computeLayout(d).floors[0].rooms.find((r) => r.type === 'kitchen')!;
    const k1 = computeLayout(bigger.design).floors[0].rooms.find((r) => r.type === 'kitchen')!;
    expect(k1.w * k1.d).toBeGreaterThan(k0.w * k0.d);
    d = applyCommand(d, parseDesignCommand('Add a bathroom beside the master bedroom')!).design;
    expect(d.rooms.filter((r) => r.type === 'bath')).toHaveLength(4);
    d = applyCommand(d, parseDesignCommand('Move the balcony to the back')!).design;
    expect(d.balcony?.side).toBe('back');
    d = applyCommand(d, parseDesignCommand('add one more floor')!).design;
    expect(d.floors).toBe(3);
  });
});

describe('conversation', () => {
  it('asks for missing slots and resolves bare answers', () => {
    let r = parseDesign('I want a 3 bedroom house with a pooja room');
    expect(missingSlot(r)).toBe('plot');
    r = answerSlot(r, '30 40', 'plot');
    expect(r.plot).toEqual({ w: 30, d: 40 });
    r = answerSlot(r, 'ground plus one', 'floors');
    expect(r.floors).toBe(2);
    r = answerSlot(r, '40', 'budget');
    expect(r.budget).toBe(4_000_000);
    expect(missingSlot(r)).toBeNull();
  });
});

describe('tracking', () => {
  it('applies an update to the demo project', () => {
    const p = demoProject();
    const before = progressPct(p);
    const spent0 = total(expenses(p));
    applyEntries(p, { items: parseUpdate('The first-floor slab is completed, 20 bags of cement arrived, and I paid the contractor ₹25,000.').items });
    expect(progressPct(p)).toBeGreaterThan(before);
    expect(total(expenses(p))).toBe(spent0 + 25000);
    expect(p.milestones.find((m) => m.work === 'slab' && m.floor === 1)?.status).toBe('done');
  });
});
