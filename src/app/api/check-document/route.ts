import { isTrustedPost } from '@/lib/request-origin';
import { NextResponse } from 'next/server';
import { InputError } from '@/lib/analyze';
import { DocumentSizeError, MAX_IMAGE_BASE64, checkDocument, getDocumentReader, validateDocumentInput } from '@/lib/document';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Image (base64) plus a little JSON around it. */
const MAX_BODY_BYTES = MAX_IMAGE_BASE64 + 1024;
// Photo checks are heavier than text checks, so the limit is lower.
const rateLimit = createRateLimiter({ limit: 10 });
const SAFETY_HINT = 'If you are on a suspicious call, hang up and call 1930.';

function error(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

/** POST { image: base64, mimeType }: reads the photo with Gemini, checks it with the rules. Nothing is stored. */
export async function POST(request: Request) {
  if (!isTrustedPost(request)) return error('Please open CallCheck to run this check.', 403);
  const limit = rateLimit(clientIp(request.headers));
  if (!limit.allowed) {
    return error(`Too many checks. Please wait a minute and try again. ${SAFETY_HINT}`, 429, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }

  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) return error('That file is too large. Please try a smaller one.', 413);
  const raw = await request.text();
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return error('That file is too large. Please try a smaller one.', 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return error('Request body must be valid JSON.', 400);
  }

  try {
    const input = validateDocumentInput(body);
    const result = await checkDocument(input, getDocumentReader(), (message) => console.warn(message));
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof DocumentSizeError) return error(err.message, 413);
    if (err instanceof InputError) return error(err.message, 400);
    console.error(err);
    return error(`Something went wrong. ${SAFETY_HINT}`, 500);
  }
}
