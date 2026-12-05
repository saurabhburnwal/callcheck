import { describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/check-document/route';
import { GET } from '@/app/api/health/route';
import { getGeminiAnalyzer } from '@/lib/gemini';
import { getDocumentReader } from '@/lib/document';

vi.mock('@/lib/document', async (load) => ({
  ...await load<typeof import('@/lib/document')>(),
  getDocumentReader: vi.fn(() => null),
}));
vi.mock('@/lib/gemini', async (load) => ({
  ...await load<typeof import('@/lib/gemini')>(),
  getGeminiAnalyzer: vi.fn(() => null),
}));

const docUrl = 'http://localhost/api/check-document';
const pdf = { image: Buffer.from('%PDF-1.4\n%%EOF').toString('base64'), mimeType: 'application/pdf' };
function upload(ip: string, headers: Record<string, string> = {}) {
  return new Request(docUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...headers },
    body: JSON.stringify(pdf),
  });
}

describe('document route', () => {
  it('passes the PDF to the reader with the original MIME type', async () => {
    const reader = vi.fn().mockResolvedValue({
      verdict: 'SCAM', summary: 'They demand payment.', extractedText: 'verification account',
      redFlags: [], whatToDoNow: ['Hang up.', 'Ask your family.'],
    });
    vi.mocked(getDocumentReader).mockReturnValueOnce(reader);
    const res = await POST(upload('pdf', { origin: 'http://localhost' }));
    expect(res.status).toBe(200);
    expect(reader).toHaveBeenCalledWith(pdf);
    expect(await res.json()).toMatchObject({ verdict: 'SCAM', source: 'gemini+rules' });
  });

  it('rejects oversized uploads before calling the reader', async () => {
    expect(await POST(upload('large', { 'content-length': '6000000' }))).toHaveProperty('status', 413);
  });

  it('limits document checks to ten per minute on one client', async () => {
    for (let i = 0; i < 10; i++) expect((await POST(upload('limited'))).status).toBe(200);
    const rejected = await POST(upload('limited'));
    expect(rejected.status).toBe(429);
    expect(Number(rejected.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});

describe('health route', () => {
  it('reports whether an analyzer is configured', async () => {
    expect(await GET().json()).toEqual({ status: 'ok', ai: false });
    vi.mocked(getGeminiAnalyzer).mockReturnValueOnce(vi.fn());
    expect(await GET().json()).toEqual({ status: 'ok', ai: true });
  });
});
