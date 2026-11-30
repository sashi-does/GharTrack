// Construction tracking flow: speak an update → structured records → read-back → explicit confirmation → saved.
// Questions ("how much have I spent this month?") are answered by voice + visual summary.
import {
  amountCandidates, byCategory, describeItem, detectLanguages, expenses, findMilestone, isQuery, lastDone, materialTotals, parseQuery, parseUpdate,
  pendingMilestones, progressPct, rangeText, speakAmount, t, total, inr,
  type Category, type Entry, type LanguageDetection, type Query, type UpdateItem,
} from '@ghartrack/core';
import { create } from 'zustand';
import { getRepository } from '../lib/repository';
import { secs } from '../lib/format';
import { useApp } from '../store/app';
import { captureVoice, type CaptureResult } from '../store/voiceSheet';
import { voice } from '../voice/VoiceEngine';

export type DraftItem = UpdateItem & { key: string; choices?: number[] };

interface ConfirmState {
  open: boolean;
  items: DraftItem[];
  transcript: string;
  audioUrl: string | null;
  detected: LanguageDetection | null;
  confidence: number | null;
  photo: string | null;
  date: string;
  startedAt: number;
  saving: boolean;
  set: (p: Partial<ConfirmState>) => void;
  updateItem: (key: string, patch: Partial<DraftItem>) => void;
  removeItem: (key: string) => void;
}

export const useConfirm = create<ConfirmState>((set, get) => ({
  open: false, items: [], transcript: '', audioUrl: null, detected: null, confidence: null, photo: null, date: '', startedAt: 0, saving: false,
  set: (p) => set(p),
  updateItem: (key, patch) => set({ items: get().items.map((i) => (i.key === key ? ({ ...i, ...patch } as DraftItem) : i)) }),
  removeItem: (key) => set({ items: get().items.filter((i) => i.key !== key) }),
}));

export interface Answer {
  query: Query;
  question: string;
  headline: string;
  detail?: string;
  entries?: Entry[];
  breakdown?: Record<Category, number>;
}
export const useAnswer = create<{ answers: (Answer & { id: string; at: number })[]; answer: Answer | null; set: (a: Answer | null) => void; clear: () => void }>((set, get) => ({
  answers: [],
  answer: null,
  set: (answer) => set({ answer, answers: answer ? [...get().answers, { ...answer, id: Math.random().toString(36).slice(2), at: Date.now() }].slice(-30) : get().answers }),
  clear: () => set({ answer: null, answers: [] }),
}));

const key = () => Math.random().toString(36).slice(2, 9);

export const TRACK_EXAMPLES = [
  'The first-floor slab is completed, 20 bags of cement arrived, and I paid the contractor ₹25,000',
  'How much have I spent this month?',
  'What work is pending?',
  'ఈరోజు 20 బస్తాలు సిమెంట్ వచ్చాయి, మేస్త్రీకి 10 వేలు ఇచ్చాను',
  'आज प्लंबिंग पूरी हो गई और इलेक्ट्रीशियन को 8000 दिए',
];

export async function runTrackVoice(photo: string | null = null) {
  const r = await captureVoice({
    title: photo ? 'Describe this site photo' : 'Log an update or ask',
    hint: photo ? 'What does this photo show? e.g. "first floor brickwork completed"' : 'Say what happened at site today — or ask a question.',
    examples: photo ? ['First floor brickwork completed', 'Plastering started on ground floor'] : TRACK_EXAMPLES,
  });
  if (!r) {
    if (photo) openConfirm([], { text: '', confidence: null, alternatives: [], audioUrl: null, detected: null, typed: true, startedAt: Date.now() }, photo);
    return;
  }
  await handleTrackText(r.text, r, photo);
}

export async function handleTrackText(text: string, r: CaptureResult, photo: string | null = null) {
  if (!photo && isQuery(text)) return answerQuestion(text);
  const { items } = parseUpdate(text);
  const p = useApp.getState().project;
  if (!p) return;
  const draft: DraftItem[] = items.map((it) => {
    const d = { ...it, key: key() } as DraftItem;
    if (d.kind === 'progress') {
      const m = findMilestone(p.milestones, d.work, d.floor);
      if (m) { d.milestoneId = m.id; d.milestoneName = m.name; }
    }
    return d;
  });
  // ambiguity check across recognition alternatives: never silently pick a money amount
  const cands = r.alternatives.length ? amountCandidates([text, ...r.alternatives]) : [];
  const firstPay = draft.find((d) => d.kind === 'payment');
  if (firstPay && cands.length > 1) { firstPay.choices = cands; firstPay.unclear = ['amount']; }
  if (!draft.length && !photo) {
    await voice.speak(t('notUnderstood', useApp.getState().lang), useApp.getState().lang);
    useApp.getState().notify('I could not find progress, materials or payments in that. Try again or type it.', 'warn');
    return;
  }
  openConfirm(draft, r, photo);
}

function openConfirm(items: DraftItem[], r: CaptureResult, photo: string | null) {
  const today = new Date();
  const yesterday = /\b(yesterday|kal|ninna|nethu|ninne)\b|कल|నిన్న|நேற்று|ನಿನ್ನೆ/i.test(r.text);
  if (yesterday) today.setDate(today.getDate() - 1);
  useConfirm.getState().set({
    open: true, items, transcript: r.text, audioUrl: r.audioUrl, detected: r.detected ?? detectLanguages(r.text), confidence: r.confidence,
    photo, date: today.toISOString().slice(0, 10), startedAt: r.startedAt, saving: false,
  });
}

export const readBackText = (items: DraftItem[]) => items.map((i) => describeItem(i)).join('; ');

export function validate(items: DraftItem[]): string | null {
  for (const i of items) {
    if (i.unclear?.length) return 'Please confirm the highlighted value first.';
    if (i.kind === 'payment' && !(i.amount && i.amount > 0)) return 'Payment amount is missing.';
    if (i.kind === 'material' && !(i.qty && i.qty > 0)) return 'Material quantity is missing.';
    if (i.kind === 'progress' && !i.milestoneId) return 'Choose which work was done.';
  }
  return null;
}

export async function saveConfirmed() {
  const c = useConfirm.getState();
  const s = useApp.getState();
  if (!s.project) return;
  const err = validate(c.items);
  if (err) { s.notify(err, 'warn'); return; }
  c.set({ saving: true });
  try {
    const repo = await getRepository();
    const items = c.items.map(({ key: _k, choices: _c, unclear: _u, ...rest }) => rest as UpdateItem);
    const res = await repo.addEntries(s.project.id, { items, date: c.date, photo: c.photo, transcript: c.transcript || null });
    s.setProject(res.project);
    const took = Date.now() - c.startedAt;
    c.set({ open: false, saving: false });
    s.notify(`Saved ${res.entries.length} record${res.entries.length === 1 ? '' : 's'} · logged in ${secs(took)}`, 'ok');
    voice.speak(t('saved', s.lang), s.lang);
  } catch (e) {
    c.set({ saving: false });
    s.notify(`Could not save: ${(e as Error).message}`, 'warn');
  }
}

export function discardConfirm() {
  const s = useApp.getState();
  useConfirm.getState().set({ open: false });
  voice.speak(t('notSaved', s.lang), s.lang);
}

export async function answerQuestion(question: string) {
  const s = useApp.getState();
  const p = s.project;
  if (!p) return;
  const lang = s.lang;
  const q = parseQuery(question);
  let a: Answer;
  switch (q.type) {
    case 'spend': {
      const list = expenses(p, q);
      const sum = total(list);
      const who = q.payee ? ` to the ${q.payee.toLowerCase()}` : q.category ? ` on ${q.category.toLowerCase()}` : '';
      a = { query: q, question, headline: inr(sum), detail: `Spent ${rangeText(q.range, 'en')}${who} · ${list.length} payments`, entries: list.slice(0, 8), breakdown: byCategory(list) };
      await say(a, t('spent', lang, speakAmount(sum, lang), rangeText(q.range, lang) + (who && lang === 'en' ? who : '')));
      return;
    }
    case 'budget': {
      const sum = total(expenses(p));
      const left = p.budget - sum;
      a = { query: q, question, headline: inr(left), detail: `left of ${inr(p.budget)} budget · ${Math.round((sum / p.budget) * 100)}% used`, breakdown: byCategory(expenses(p)) };
      await say(a, t('budgetLeft', lang, speakAmount(sum, lang), speakAmount(Math.max(0, left), lang)));
      return;
    }
    case 'pending': {
      const pend = pendingMilestones(p);
      a = { query: q, question, headline: `${pend.length} pending`, detail: pend.slice(0, 3).map((m) => m.name).join(' · ') };
      await say(a, t('pending', lang, pend.length, pend.slice(0, 3).map((m) => m.name).join(', ')));
      return;
    }
    case 'material': {
      const mt = materialTotals(p).filter((m) => !q.material || m.material === q.material);
      const head = q.material && mt[0] ? `${mt[0].qty.toLocaleString('en-IN')} ${mt[0].unit}` : `${mt.length} materials`;
      a = { query: q, question, headline: head, detail: q.material ? `${q.material} received so far · ${inr(mt[0]?.cost || 0)}` : mt.map((m) => `${m.material}: ${m.qty} ${m.unit}`).join(' · ') };
      await say(a, q.material && mt[0] ? `You have received ${mt[0].qty} ${mt[0].unit} of ${q.material.toLowerCase()} so far.` : `Materials received: ${mt.slice(0, 4).map((m) => `${m.qty} ${m.unit} of ${m.material}`).join(', ')}.`);
      return;
    }
    case 'photos': {
      a = { query: q, question, headline: `${p.entries.filter((e) => e.photo).length} photos`, detail: 'See the photo timeline below' };
      await say(a, 'Here are your site photos.');
      return;
    }
    case 'progress':
    default: {
      const pct = progressPct(p);
      const last = lastDone(p);
      a = { query: { ...q, type: 'progress' }, question, headline: `${pct}% complete`, detail: last ? `Last completed: ${last.name}` : 'No work completed yet' };
      await say(a, t('progress', lang, pct, last?.name || '—'));
    }
  }
}

async function say(a: Answer, spoken: string) {
  useAnswer.getState().set(a);
  await voice.speak(spoken, useApp.getState().lang);
}
