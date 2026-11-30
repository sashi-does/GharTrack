// Voice layer: browser Web Speech API (no API keys) + MediaRecorder for replay + speechSynthesis for read-back.
import { bcp, type LangCode } from '@ghartrack/core';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export interface ListenResult { transcript: string; confidence: number; alternatives: string[]; audioUrl: string | null; lang: LangCode }
export interface ListenOptions { lang?: LangCode; onInterim?: (t: string) => void; onLevel?: (v: number) => void; maxMs?: number }

export class VoiceEngine {
  supported: boolean;
  ttsSupported: boolean;
  muted = false;
  private stream: MediaStream | null = null;
  private active: any = null;
  private voices: SpeechSynthesisVoice[] = [];

  constructor() {
    this.supported = !!SR;
    this.ttsSupported = 'speechSynthesis' in window;
    if (this.ttsSupported) {
      const load = () => (this.voices = speechSynthesis.getVoices());
      load();
      speechSynthesis.onvoiceschanged = load;
    }
  }

  private async mic(): Promise<MediaStream | null> {
    if (this.stream && this.stream.active) return this.stream;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch { this.stream = null; }
    return this.stream;
  }

  /**
   * Listen once. Resolves { transcript, confidence, alternatives[], audioUrl, lang } or rejects with Error(code).
   * opts: { lang: 'te', onInterim(text), onLevel(0..1), maxMs }
   */
  async listen(opts: ListenOptions = {}): Promise<ListenResult> {
    if (!this.supported) throw new Error('unsupported');
    this.cancel();
    this.stopSpeaking();
    const stream = await this.mic();
    let recorder: MediaRecorder | null = null, audioCtx: AudioContext | null = null, raf = 0;
    const chunks: Blob[] = [];
    if (stream) {
      try {
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        recorder.start();
      } catch { recorder = null; }
      if (opts.onLevel) {
        try {
          audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)() as AudioContext;
          const an = audioCtx.createAnalyser();
          an.fftSize = 512;
          audioCtx.createMediaStreamSource(stream).connect(an);
          const buf = new Uint8Array(an.fftSize);
          const tick = () => {
            an.getByteTimeDomainData(buf);
            let sum = 0;
            for (const v of buf) sum += ((v - 128) / 128) ** 2;
            opts.onLevel!(Math.min(1, Math.sqrt(sum / buf.length) * 4));
            raf = requestAnimationFrame(tick);
          };
          tick();
        } catch { /* level meter optional */ }
      }
    }
    return new Promise((resolve, reject) => {
      const rec = new SR();
      rec.lang = bcp(opts.lang || 'en');
      rec.interimResults = true;
      rec.maxAlternatives = 4;
      rec.continuous = false;
      let finalText = '', conf = 0, alts: string[] = [], done = false, errored: string | null = null;
      const stopAll = () => new Promise<string | null>((res) => {
        cancelAnimationFrame(raf);
        if (audioCtx) audioCtx.close().catch(() => {});
        const r = recorder;
        if (r && r.state !== 'inactive') {
          r.onstop = () => res(chunks.length ? URL.createObjectURL(new Blob(chunks, { type: r.mimeType || 'audio/webm' })) : null);
          r.stop();
        } else res(null);
      });
      rec.onresult = (e: any) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            finalText += (finalText ? ' ' : '') + r[0].transcript.trim();
            conf = r[0].confidence || conf;
            alts = Array.from(r as ArrayLike<any>).slice(1).map((a: any) => String(a.transcript).trim()).filter(Boolean);
          } else interim += r[0].transcript;
        }
        opts.onInterim && opts.onInterim((finalText + ' ' + interim).trim());
      };
      rec.onerror = (e: any) => { errored = e.error; };
      rec.onend = async () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.active = null;
        const audioUrl = await stopAll();
        if (!finalText) return reject(Object.assign(new Error(errored || 'no-speech'), { audioUrl }));
        resolve({ transcript: finalText, confidence: conf || 0.0, alternatives: alts, audioUrl, lang: opts.lang || 'en' });
      };
      const timer = setTimeout(() => { try { rec.stop(); } catch { /* noop */ } }, opts.maxMs || 15000);
      this.active = rec;
      try { rec.start(); } catch (err) { done = true; stopAll(); reject(err); }
    });
  }

  stop() { if (this.active) try { this.active.stop(); } catch { /* noop */ } }
  cancel() { if (this.active) try { this.active.abort(); } catch { /* noop */ } this.active = null; }

  /** Natural cloud voice (Cartesia via /api/tts) when available; otherwise the browser's built-in voice. */
  natural: boolean | null = null; // null = unknown until first attempt
  private audio: HTMLAudioElement | null = null;
  private audioCache = new Map<string, string>();
  private speakSeq = 0;

  async speak(text: string, lang: LangCode = 'en'): Promise<void> {
    if (this.muted || !text) return;
    this.stopSpeaking();
    const seq = ++this.speakSeq;
    if (this.natural !== false) {
      try {
        const url = await this.fetchNatural(text, lang);
        if (seq !== this.speakSeq) return; // superseded or cancelled while loading
        if (url) { await this.playUrl(url); return; }
      } catch { /* fall through to the browser voice */ }
    }
    if (seq === this.speakSeq) await this.speakBrowser(text, lang);
  }

  private async fetchNatural(text: string, lang: LangCode): Promise<string | null> {
    const key = `${lang}|${text}`;
    const hit = this.audioCache.get(key);
    if (hit) return hit;
    const res = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 600), lang }), signal: AbortSignal.timeout(6000) });
    if (res.status === 501 || res.status === 404 || res.status === 405) { this.natural = false; return null; }
    if (!res.ok || !(res.headers.get('content-type') || '').includes('audio')) { if (!(res.headers.get('content-type') || '').includes('json')) this.natural = false; return null; }
    this.natural = true;
    const url = URL.createObjectURL(await res.blob());
    if (this.audioCache.size > 60) { const [k, u] = this.audioCache.entries().next().value!; URL.revokeObjectURL(u); this.audioCache.delete(k); }
    this.audioCache.set(key, url);
    return url;
  }

  private playUrl(url: string): Promise<void> {
    return new Promise<void>((resolve) => {
      const a = new Audio(url);
      this.audio = a;
      const done = () => { if (this.audio === a) this.audio = null; resolve(); };
      a.onended = done; a.onerror = done; a.onpause = done;
      a.play().catch(done);
    });
  }

  private speakBrowser(text: string, lang: LangCode): Promise<void> {
    return new Promise<void>((resolve) => {
      if (!this.ttsSupported) return resolve();
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/₹\s?/g, '').replace(/(\d),(\d)/g, '$1$2'));
      const tag = bcp(lang);
      u.lang = tag;
      const vs = this.voices.length ? this.voices : speechSynthesis.getVoices();
      const v = vs.find((x) => x.lang === tag) || vs.find((x) => x.lang.startsWith(tag.slice(0, 2))) || vs.find((x) => x.lang === 'en-IN');
      if (v) u.voice = v;
      let finished = false;
      const end = () => { if (!finished) { finished = true; resolve(); } };
      u.onend = end; u.onerror = end;
      setTimeout(end, 4000 + text.length * 90);
      speechSynthesis.speak(u);
    });
  }

  stopSpeaking() {
    this.speakSeq++;
    if (this.audio) { const a = this.audio; this.audio = null; a.pause(); }
    if (this.ttsSupported) speechSynthesis.cancel();
  }
}

export function errorMessage(code: string): string {
  return ({
    'not-allowed': 'Microphone permission was blocked. Allow mic access in the browser, or type instead.',
    'service-not-allowed': 'Speech service is unavailable in this browser. Please type instead.',
    'no-speech': "I didn't hear anything. Tap the mic and speak again — or type.",
    'audio-capture': 'No microphone found. You can type instead.',
    network: 'Speech recognition needs an internet connection (Chrome sends audio to its speech service). You can type instead.',
    unsupported: 'Voice input is not supported in this browser. Use Chrome or Edge for voice, or type below.',
    aborted: 'Listening stopped.',
  } as Record<string, string>)[code] || 'Something went wrong with voice input. Please try again or type.';
}

export const voice = new VoiceEngine();
