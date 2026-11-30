// Promise-based voice capture: any flow can `await captureVoice({...})`; the <VoiceSheet/> renders it.
import type { LanguageDetection } from '@ghartrack/core';
import { create } from 'zustand';

export interface CaptureOptions {
  title: string;
  hint?: string;
  examples?: string[];
  /** 'auto' = show review only on low confidence; 'always' = always let the user check the transcript. */
  review?: 'auto' | 'always' | 'never';
  /** Short answer mode (e.g. "say only the amount") */
  short?: boolean;
  startInText?: boolean;
}

export interface CaptureResult {
  text: string;
  confidence: number | null; // null when typed
  alternatives: string[];
  audioUrl: string | null;
  detected: LanguageDetection | null;
  typed: boolean;
  startedAt: number;
}

interface VoiceSheetState {
  open: boolean;
  opts: CaptureOptions | null;
  resolve: ((r: CaptureResult | null) => void) | null;
  request: (opts: CaptureOptions) => Promise<CaptureResult | null>;
  finish: (r: CaptureResult | null) => void;
}

export const useVoiceSheet = create<VoiceSheetState>((set, get) => ({
  open: false,
  opts: null,
  resolve: null,
  request: (opts) => {
    get().resolve?.(null);
    return new Promise((resolve) => set({ open: true, opts, resolve }));
  },
  finish: (r) => {
    const { resolve } = get();
    set({ open: false, opts: null, resolve: null });
    resolve?.(r);
  },
}));

export const captureVoice = (opts: CaptureOptions) => useVoiceSheet.getState().request(opts);
