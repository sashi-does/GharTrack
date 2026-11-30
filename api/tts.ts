// Vercel serverless function: POST /api/tts → natural speech (Cartesia). The key stays server-side.
import { synthesizeCartesia, TTS_MAX_CHARS, type LangCode } from '../packages/core/src/tts';

const LANGS = ['en', 'hi', 'te', 'ta', 'kn'];

export async function GET(): Promise<Response> {
  return Response.json({ enabled: !!process.env.CARTESIA_API_KEY, provider: 'cartesia' });
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.CARTESIA_API_KEY;
  if (!key) return Response.json({ error: 'Natural voice is not configured' }, { status: 501 });
  let body: { text?: unknown; lang?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const lang = (typeof body.lang === 'string' && LANGS.includes(body.lang) ? body.lang : 'en') as LangCode;
  if (!text || text.length > TTS_MAX_CHARS) return Response.json({ error: 'Text is required (max 600 characters)' }, { status: 400 });
  try {
    const audio = await synthesizeCartesia(text, lang, key);
    return new Response(audio, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=86400' } });
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode || 502;
    return Response.json({ error: 'Speech service unavailable' }, { status });
  }
}
