import { isTrustedPost } from '@/lib/request-origin';
import { NextResponse } from 'next/server';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';
import { MAX_SPEAK_CHARS, SPEAK_LANGS, synthesizeSpeech, type SpeakLang } from '@/lib/voice';

export const runtime = 'nodejs';

const rateLimit = createRateLimiter({ limit: 20 });

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** POST { text, lang } -> MP3 audio. On any failure the page falls back to the browser's own voice. */
export async function POST(request: Request) {
  if (!isTrustedPost(request)) return error('Please open CallCheck to run this check.', 403);
  if (!rateLimit(clientIp(request.headers)).allowed) return error('Too many requests.', 429);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error('Request body must be valid JSON.', 400);
  }
  const { text, lang = 'en-IN' } = (body ?? {}) as { text?: unknown; lang?: unknown };
  if (typeof text !== 'string' || !text.trim()) return error('"text" is required.', 400);
  if (text.length > MAX_SPEAK_CHARS) return error('Text is too long to read aloud.', 413);
  if (typeof lang !== 'string' || !(SPEAK_LANGS as readonly string[]).includes(lang)) return error('Unsupported language.', 400);

  try {
    const audio = await synthesizeSpeech(text.trim(), lang as SpeakLang);
    return new Response(new Uint8Array(audio), {
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.warn(`Read aloud failed: ${err instanceof Error ? err.message : String(err)}`);
    return error('Read aloud is not available right now.', 503);
  }
}
