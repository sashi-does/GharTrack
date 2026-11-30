// Voice design flow: describe → clarify missing details → confirm → 3D concept → voice edits.
import {
  answerSlot, applyCommand, createDesign, isoDate, missingSlot, parseDesign, parseDesignCommand, parseYesNo, summarize, t, SLOT_PROMPT,
  type Design, type DesignCommand, type RoomType,
} from '@ghartrack/core';
import { getRepository } from '../lib/repository';
import { useApp } from '../store/app';
import { captureVoice, useVoiceSheet, type CaptureResult } from '../store/voiceSheet';
import { voice } from '../voice/VoiceEngine';
import { useDesignUi } from '../store/designUi';

const app = () => useApp.getState();

function metaOf(r: CaptureResult | null) {
  if (!r) return undefined;
  if (r.typed) return 'typed';
  const parts = [r.detected?.label];
  if (r.confidence) parts.push(`${Math.round(r.confidence * 100)}% confident`);
  return parts.filter(Boolean).join(' · ');
}

async function assistant(text: string, spoken = text) {
  app().say('assistant', text);
  await voice.speak(spoken, app().lang);
}

const BRIEF_EXAMPLES = [
  'I want a three-bedroom home with an open kitchen, a pooja room and a balcony facing the garden',
  'मुझे 2 BHK घर चाहिए, 30 बाय 40 प्लॉट, पूजा रूम और कार पार्किंग',
  'నాకు మూడు బెడ్రూమ్ ఇల్లు కావాలి, ఓపెన్ కిచెన్, పూజ గది, G+1',
];
const EDIT_EXAMPLES = ['Make the kitchen bigger', 'Add a bathroom beside the master bedroom', 'Move the balcony to the front', 'Add one more floor', 'Undo'];

let loopId = 0;
/** Stops a hands-free loop (e.g. the user tapped a button instead of speaking). */
export const cancelDesignLoop = () => { loopId++; if (useVoiceSheet.getState().open) useVoiceSheet.getState().finish(null); };

/** Hands-free loop: listens, answers, and re-opens the mic until the design is generated or the user closes the sheet. */
export async function runDesignVoice(): Promise<void> {
  const my = ++loopId;
  const s = app();
  if (s.phase === 'designed' || s.project) return runEditVoice();
  if (!s.briefStartedAt) s.patch({ briefStartedAt: Date.now() });
  if (!s.messages.length) app().say('assistant', t('welcome', s.lang));
  for (let guard = 0; guard < 12; guard++) {
    const st = app();
    if (my !== loopId || st.phase === 'designed' || st.project) return;
    const r = await captureVoice({
      title: st.phase === 'confirm' ? 'Confirm your home' : st.asked ? 'Answer GharTrack' : 'Describe your dream home',
      hint: st.messages.filter((m) => m.role === 'assistant').at(-1)?.text,
      examples: st.phase === 'confirm' ? ['Yes, create it', 'Add car parking too', 'Make it 4 bedrooms'] : st.asked ? [] : BRIEF_EXAMPLES,
    });
    if (!r || my !== loopId) return;
    const keepGoing = await handleDesignText(r.text, r);
    if (!keepGoing || my !== loopId) return;
  }
}

export async function handleDesignText(text: string, r: CaptureResult | null = null): Promise<boolean> {
  const s = app();
  s.say('user', text, metaOf(r));
  if (s.phase === 'designed' || s.project) { await applyDesignUtterance(text); return false; }
  if (s.phase === 'confirm') {
    const yn = parseYesNo(text);
    const extra = parseDesign(text);
    const changesSomething = Object.keys(extra).some((k) => k !== 'features') || Object.keys(extra.features || {}).length > 0;
    if (yn === 'yes' && !changesSomething) { await generateDesign(); return false; }
    if (yn === 'no' && !changesSomething) {
      s.patch({ phase: 'asking', asked: null });
      await assistant('Okay. Tell me what to change — for example, the number of bedrooms, plot size or budget.');
      return true;
    }
  }
  const req = answerSlot(s.req, text, s.asked);
  const slot = missingSlot(req);
  if (slot) {
    s.patch({ req, asked: slot, phase: 'asking' });
    await assistant(t(SLOT_PROMPT[slot], s.lang));
    return true;
  }
  s.patch({ req, asked: null, phase: 'confirm' });
  await assistant(t('confirmDesign', s.lang, summarize(req)));
  return true;
}

export async function generateDesign() {
  cancelDesignLoop();
  voice.stopSpeaking();
  const s = app();
  const design = createDesign(s.req);
  const took = s.briefStartedAt ? Date.now() - s.briefStartedAt : null;
  s.patch({ draft: design, phase: 'designed', history: [], briefDurationMs: took, draftChanges: [{ text: `Design created by voice: ${summarize(s.req)}.`, at: isoDate() }] });
  useDesignUi.getState().flash(design.rooms.map((r) => r.id));
  await assistant(t('designReady', s.lang));
}

export async function runEditVoice() {
  const r = await captureVoice({ title: 'Change the design', hint: 'Say what you want to change', examples: EDIT_EXAMPLES });
  if (!r) return;
  app().say('user', r.text, metaOf(r));
  await applyDesignUtterance(r.text);
}

const FEATURE_TO_ROOM: [keyof NonNullable<ReturnType<typeof parseDesign>['features']>, RoomType][] = [
  ['study', 'study'], ['pooja', 'pooja'], ['balcony', 'balcony'], ['garden', 'garden'], ['parking', 'parking'], ['store', 'store'], ['utility', 'utility'], ['dining', 'dining'],
];

export async function applyDesignUtterance(text: string) {
  const s = app();
  const design = s.project?.design ?? s.draft;
  if (!design) return;
  let cmd: DesignCommand | null = parseDesignCommand(text);
  if (!cmd) {
    const f = parseDesign(text).features || {};
    const hit = FEATURE_TO_ROOM.find(([k]) => f[k]);
    if (hit) cmd = { action: 'add', type: hit[1], ref: null, floor: null, attached: false };
  }
  if (!cmd) { await assistant(t('notUnderstood', s.lang) + ' Try: "make the kitchen bigger".'); return; }
  if (cmd.action === 'undo') { await undoDesign(); return; }
  const res = applyCommand(design, cmd);
  if (!res.ok) { await assistant(res.message, res.message); return; }
  await commitDesign(res.design, res.message, res.changed, design);
  app().say('assistant', res.message);
  await voice.speak(res.message, 'en');
}

/** Persists a new design version (draft on device, or the saved project via the repository). */
export async function commitDesign(next: Design, message: string, changedIds: string[], prev?: Design) {
  const s = app();
  const before = prev ?? s.project?.design ?? s.draft;
  const history = before ? [...s.history, before].slice(-20) : s.history;
  const change = { text: message, at: isoDate() };
  useDesignUi.getState().flash(changedIds);
  if (s.project) {
    const repo = await getRepository();
    const optimistic = { ...s.project, design: next, changes: [...s.project.changes, change] };
    s.patch({ project: optimistic, history });
    try {
      s.setProject(await repo.updateDesign(s.project.id, next, optimistic.changes));
    } catch (e) {
      s.patch({ project: s.project });
      s.notify(`Could not save the change: ${(e as Error).message}`, 'warn');
    }
  } else {
    s.patch({ draft: next, history, draftChanges: [...s.draftChanges, change] });
  }
}

export async function undoDesign() {
  const s = app();
  const prev = s.history.at(-1);
  if (!prev) { await assistant('There is nothing to undo.'); return; }
  s.patch({ history: s.history.slice(0, -1) });
  await commitDesign(prev, 'Undid the last change.', [], undefined);
  app().patch({ history: s.history.slice(0, -1) });
  await assistant('Done — I undid the last change.');
}

export async function saveDesignAsProject(name: string) {
  const s = app();
  if (!s.draft) return null;
  const repo = await getRepository();
  const p = await repo.create(s.draft, name);
  const withChanges = await repo.updateDesign(p.id, s.draft, s.draftChanges);
  s.setProject(withChanges);
  return withChanges;
}
