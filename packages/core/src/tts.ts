// Natural text-to-speech via Cartesia (server-side only — the API key must never reach the browser).
import type { LangCode } from './types';

export const CARTESIA_MODEL = 'sonic-3';
export const CARTESIA_VERSION = '2025-04-16';

/** Warm, friendly native voices per language (English uses an Indian-English voice). */
export const CARTESIA_VOICES: Record<LangCode, { id: string; name: string }> = {
  en: { id: 'e6b71342-48f1-4c70-a13a-d197b176ff24', name: 'Sana' },
  hi: { id: 'e6b71342-48f1-4c70-a13a-d197b176ff24', name: 'Sana' },
  te: { id: 'cf061d8b-a752-4865-81a2-57570a6e0565', name: 'Ramya' },
  ta: { id: 'd4470f50-295e-4e11-82a2-158d45bf6abc', name: 'Anitha' },
  kn: { id: '414a9c07-766e-4eab-87b2-805d424516e8', name: 'Chaitra' },
};

export const TTS_MAX_CHARS = 600;

export function cleanForSpeech(text: string): string {
  return text.replace(/₹\s?/g, '').replace(/(\d),(\d)/g, '$1$2').replace(/\s+/g, ' ').trim().slice(0, TTS_MAX_CHARS);
}

/** Calls Cartesia and returns MP3 bytes. Throws with a status code on failure. */
export async function synthesizeCartesia(text: string, lang: LangCode, apiKey: string): Promise<ArrayBuffer> {
  const voice = CARTESIA_VOICES[lang] ?? CARTESIA_VOICES.en;
  const res = await fetch('https://api.cartesia.ai/tts/bytes', {
    method: 'POST',
    headers: { 'X-API-Key': apiKey, 'Cartesia-Version': CARTESIA_VERSION, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model_id: CARTESIA_MODEL,
      transcript: cleanForSpeech(text),
      voice: { mode: 'id', id: voice.id },
      language: lang,
      output_format: { container: 'mp3', sample_rate: 44100, bit_rate: 128000 },
    }),
  });
  if (!res.ok) throw Object.assign(new Error(`Speech service error (${res.status})`), { statusCode: res.status === 429 ? 429 : 502 });
  return res.arrayBuffer();
}
