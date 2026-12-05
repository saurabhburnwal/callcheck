import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/check-document/route';
import { GET } from '@/app/api/health/route';
import { getGeminiAnalyzer } from '@/lib/gemini';
import { createDocumentReader, getDocumentReader } from '@/lib/document';

vi.mock('@/lib/document', async (load) => ({
  ...await load<typeof import('@/lib/document')>(),
  getDocumentReader: vi.fn(() => null),
}));
vi.mock('@/lib/gemini', async (load) => ({
  ...await load<typeof import('@/lib/gemini')>(),
  getGeminiAnalyzer: vi.fn(() => null),
}));

const docUrl = 'http://localhost/api/check-document';
const pdf = { image: readFileSync(new URL('./fixtures/sample-call-notice.pdf', import.meta.url)).toString('base64'), mimeType: 'application/pdf' };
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

  it('serializes the complete PDF with the real Gemini SDK and handles an unavailable reader', async () => {
    // Intercept the SDK transport. No credentials or external requests are needed.
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 400 }));
    vi.stubGlobal('fetch', fetchMock);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      vi.mocked(getDocumentReader).mockReturnValueOnce(createDocumentReader({ NODE_ENV: 'test', GEMINI_API_KEY: 'local-test' }));
      const res = await POST(upload('sdk-pdf'));
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [target, init] = fetchMock.mock.calls[0];
      const sent = await new Request(target, init).json();
      expect(sent.contents[0].parts).toContainEqual({
        inlineData: { mimeType: pdf.mimeType, data: pdf.image },
      });
      expect(await res.json()).toMatchObject({
        source: 'rules', redFlags: [], summary: expect.stringContaining('Yes/No questions'),
      });
    } finally {
      warn.mockRestore();
      vi.unstubAllGlobals();
    }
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
