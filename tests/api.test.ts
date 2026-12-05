import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/gemini', () => ({ getGeminiAnalyzer: () => null }));

const post = (body: string, ip = '9.9.9.9') =>
  new Request('http://localhost/api/analyze', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body,
  });

describe('POST /api/analyze', () => {
  let POST: (req: Request) => Promise<Response>;

  beforeEach(async () => {
    vi.resetModules();
    ({ POST } = await import('@/app/api/analyze/route'));
  });

  it('returns a SCAM verdict for a digital arrest description', async () => {
    const res = await POST(post(JSON.stringify({ text: 'Mumbai police said I am under digital arrest', checklist: [] })));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const data = await res.json();
    expect(data.verdict).toBe('SCAM');
    expect(data.source).toBe('rules');
  });

  it('rejects invalid JSON', async () => {
    const res = await POST(post('{oops'));
    expect(res.status).toBe(400);
  });

  it('rejects empty input with a friendly message', async () => {
    const res = await POST(post(JSON.stringify({ text: '' })));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Tell us what the caller said/);
  });

  it('rejects oversized bodies', async () => {
    const res = await POST(post(JSON.stringify({ text: 'a'.repeat(20_000) })));
    expect(res.status).toBe(413);
  });

  it('rate limits a single client', async () => {
    const body = JSON.stringify({ text: 'police called' });
    for (let i = 0; i < 20; i += 1) expect((await POST(post(body, '7.7.7.7'))).status).toBe(200);
    const res = await POST(post(body, '7.7.7.7'));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
  });
});
