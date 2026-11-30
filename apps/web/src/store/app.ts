import type { Design, LangCode, Project, Requirements, Slot } from '@ghartrack/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ProjectSummary } from '../lib/repository';
import { voice } from '../voice/VoiceEngine';

export interface ChatMessage { id: string; role: 'user' | 'assistant'; text: string; meta?: string }
export type DesignPhase = 'idle' | 'asking' | 'confirm' | 'designed';

interface AppState {
  lang: LangCode;
  muted: boolean;
  projectId: string | null;
  project: Project | null;
  projects: ProjectSummary[];
  loadingProject: boolean;
  // design draft (before a project exists) — persisted on device
  req: Requirements;
  phase: DesignPhase;
  asked: Slot | null;
  messages: ChatMessage[];
  draft: Design | null;
  draftChanges: Project['changes'];
  history: Design[];
  briefStartedAt: number | null;
  briefDurationMs: number | null;
  toast: { text: string; tone: 'ok' | 'warn' | 'info' } | null;

  setLang: (l: LangCode) => void;
  toggleMute: () => void;
  setProject: (p: Project | null) => void;
  patch: (p: Partial<AppState>) => void;
  say: (role: ChatMessage['role'], text: string, meta?: string) => void;
  notify: (text: string, tone?: 'ok' | 'warn' | 'info') => void;
  resetDraft: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      lang: 'en',
      muted: false,
      projectId: null,
      project: null,
      projects: [],
      loadingProject: false,
      req: {},
      phase: 'idle',
      asked: null,
      messages: [],
      draft: null,
      draftChanges: [],
      history: [],
      briefStartedAt: null,
      briefDurationMs: null,
      toast: null,

      setLang: (lang) => set({ lang }),
      toggleMute: () => { const muted = !get().muted; voice.muted = muted; if (muted) voice.stopSpeaking(); set({ muted }); },
      setProject: (project) => set({ project, projectId: project?.id ?? null, projects: project && !get().projects.some((x) => x.id === project.id) ? [{ id: project.id, name: project.name, startDate: project.startDate, budget: project.budget, updatedAt: new Date().toISOString() }, ...get().projects] : get().projects.map((x) => (x.id === project?.id ? { ...x, name: project.name, budget: project.budget } : x)) }),
      patch: (p) => set(p),
      say: (role, text, meta) => set({ messages: [...get().messages, { id: crypto.randomUUID(), role, text, meta }] }),
      notify: (text, tone = 'ok') => {
        clearTimeout(toastTimer);
        set({ toast: { text, tone } });
        toastTimer = setTimeout(() => set({ toast: null }), 3500);
      },
      resetDraft: () => set({ req: {}, phase: 'idle', asked: null, messages: [], draft: null, draftChanges: [], history: [], briefStartedAt: null, briefDurationMs: null }),
    }),
    {
      name: 'ghartrack.app',
      partialize: (s) => ({ lang: s.lang, muted: s.muted, projectId: s.projectId, req: s.req, phase: s.phase, asked: s.asked, messages: s.messages.slice(-30), draft: s.draft, draftChanges: s.draftChanges, briefDurationMs: s.briefDurationMs }),
      onRehydrateStorage: () => (s) => { if (s) voice.muted = s.muted; },
    },
  ),
);

/** The design currently being viewed/edited: the saved project's design, else the draft. */
export const useActiveDesign = () => useApp((s) => s.project?.design ?? s.draft);
