// Slot-filling dialogue for the voice design brief: extract → ask what's missing → confirm.
import { extractNumbers, normalize, parseDesign } from './nlu';
import type { Requirements } from './types';

export type Slot = 'bedrooms' | 'plot' | 'floors' | 'budget';
export const SLOT_ORDER: Slot[] = ['bedrooms', 'plot', 'floors', 'budget'];
export const SLOT_PROMPT: Record<Slot, string> = { bedrooms: 'askBedrooms', plot: 'askPlot', floors: 'askFloors', budget: 'askBudget' };

export function mergeRequirements(base: Requirements, add: Requirements): Requirements {
  return { ...base, ...add, features: { ...(base.features || {}), ...(add.features || {}) } };
}

export function missingSlot(req: Requirements): Slot | null {
  return SLOT_ORDER.find((s) => req[s] == null) || null;
}

const SKIP = /\b(skip|don t know|dont know|not sure|no idea|pata nahi|teliyadu|theriyadhu|gottilla|anything|you decide|later)\b/;

/** Interprets an answer, using the slot we just asked about to resolve bare numbers ("40 lakh", "2", "30 40"). */
export function answerSlot(req: Requirements, text: string, asked: Slot | null): Requirements {
  let next = mergeRequirements(req, parseDesign(text));
  if (!asked || next[asked] != null) return next;
  const t = normalize(text);
  const nums = extractNumbers(text);
  if (SKIP.test(t)) {
    const defaults: Requirements = { bedrooms: 2, plot: { w: 30, d: 40 }, floors: (req.bedrooms || 2) >= 3 ? 2 : 1, budget: undefined };
    if (asked === 'budget') return { ...next, budget: 0 };
    return { ...next, [asked]: defaults[asked] };
  }
  if (asked === 'bedrooms' && nums[0] && nums[0] <= 8) next = { ...next, bedrooms: nums[0] };
  if (asked === 'plot' && nums.length >= 2) next = { ...next, plot: { w: nums[0], d: nums[1] } };
  if (asked === 'floors') {
    if (/\bground\b/.test(t) && !/\b(plus|\+|and)\b/.test(t)) next = { ...next, floors: 1 };
    else if (nums[0] && nums[0] <= 4) next = { ...next, floors: /\bg\b|plus|\+/.test(t) ? nums[0] + 1 : nums[0] };
  }
  if (asked === 'budget' && nums[0]) next = { ...next, budget: nums[0] < 1000 ? nums[0] * 1e5 : nums[0] };
  return next;
}

export function summarize(req: Requirements): string {
  const f = req.features || {};
  const parts = [`${req.bedrooms} bedroom home`];
  if (req.plot) parts.push(`on a ${req.plot.w} by ${req.plot.d} feet plot`);
  if (req.floors) parts.push(req.floors === 1 ? 'ground floor only' : `G plus ${req.floors - 1}`);
  const extras = [f.openKitchen ? 'open kitchen' : null, f.pooja ? 'pooja room' : null, f.balcony ? `balcony${req.balconySide ? ' at the ' + req.balconySide : ''}` : null,
    f.garden ? 'garden' : null, f.parking ? 'car parking' : null, f.study ? 'study' : null].filter(Boolean);
  if (extras.length) parts.push('with ' + extras.join(', '));
  if (req.budget) parts.push(`budget ${+(req.budget / 1e5).toFixed(2)} lakh`);
  return parts.join(', ');
}
