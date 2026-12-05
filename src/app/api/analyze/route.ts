import { isTrustedPost } from '@/lib/request-origin';
import { NextResponse } from 'next/server';
import { InputError, analyze, validateInput } from '@/lib/analyze';
import { getGeminiAnalyzer } from '@/lib/gemini';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 16 * 1024;
const rateLimit = createRateLimiter();
const SAFETY_HINT = 'If you are on a suspicious call, hang up and call 1930.';

function error(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export async function POST(request: Request) {
  if (!isTrustedPost(request)) return error('Please open CallCheck to run this check.', 403);
  const limit = rateLimit(clientIp(request.headers));
  if (!limit.allowed) {
    return error(`Too many checks. Please wait a minute and try again. ${SAFETY_HINT}`, 429, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }

  const raw = await request.text();
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return error('That text is too long. Please shorten it.', 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return error('Request body must be valid JSON.', 400);
  }

  try {
    const input = validateInput(body);
    const result = await analyze(input, getGeminiAnalyzer(), (message) => console.warn(message));
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof InputError) return error(err.message, 400);
    console.error(err);
    return error(`Something went wrong. ${SAFETY_HINT}`, 500);
  }
}
