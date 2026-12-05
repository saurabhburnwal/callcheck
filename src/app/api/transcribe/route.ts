import { isTrustedPost } from '@/lib/request-origin';
import { NextResponse } from 'next/server';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';
import { MAX_AUDIO_BYTES, baseAudioType, transcribeAudio } from '@/lib/voice';

export const runtime = 'nodejs';

const rateLimit = createRateLimiter({ limit: 10 });

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * POST raw audio (Content-Type audio/webm, audio/ogg, audio/mp4…) -> { text }.
 * Used when the browser's own speech recognition is not available.
 * The transcript is untrusted text: it only fills the text box, and goes through /api/analyze like typed text.
 */
export async function POST(request: Request) {
  if (!isTrustedPost(request)) return error('Please open CallCheck to run this check.', 403);
  if (!rateLimit(clientIp(request.headers)).allowed) return error('Too many recordings. Please type instead.', 429);

  const mimeType = baseAudioType(request.headers.get('content-type'));
  if (!mimeType) return error('Unsupported audio format.', 415);
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_AUDIO_BYTES) return error('The recording is too long. Please keep it under one minute.', 413);

  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.byteLength > MAX_AUDIO_BYTES) return error('The recording is too long. Please keep it under one minute.', 413);
  if (audio.byteLength === 0) return error('The recording was empty.', 400);

  try {
    const text = (await transcribeAudio(audio, mimeType)).slice(0, 4000);
    return NextResponse.json({ text }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.warn(`Transcription failed: ${err instanceof Error ? err.message : String(err)}`);
    return error('Voice typing is not available right now. Please type instead.', 503);
  }
}
