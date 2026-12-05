import { beforeEach, describe, expect, it, vi } from 'vitest';

const synthesizeSpeech = vi.fn(async () => Buffer.from('mp3'));
const transcribeAudio = vi.fn(async () => 'Police said I am under digital arrest');

vi.mock('@/lib/voice', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/voice')>();
  return { ...actual, synthesizeSpeech, transcribeAudio };
});

const json = (url: string, body: unknown, ip = '5.5.5.5') =>
  new Request(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });

const audio = (type: string, bytes: number, ip = '6.6.6.6') =>
  new Request('http://localhost/api/transcribe', {
    method: 'POST',
    headers: { 'content-type': type, 'x-forwarded-for': ip },
    body: new Uint8Array(bytes),
  });

describe('baseAudioType', () => {
  it('accepts recorder formats and strips codecs', async () => {
    const { baseAudioType } = await import('@/lib/voice');
    expect(baseAudioType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseAudioType('audio/mp4')).toBe('audio/mp4');
    expect(baseAudioType('text/plain')).toBeNull();
    expect(baseAudioType(null)).toBeNull();
  });
});

describe('POST /api/speak', () => {
  let POST: (req: Request) => Promise<Response>;
  beforeEach(async () => {
    vi.resetModules();
    synthesizeSpeech.mockClear();
    ({ POST } = await import('@/app/api/speak/route'));
  });

  it('returns MP3 audio for English and Hindi', async () => {
    const res = await POST(json('http://localhost/api/speak', { text: 'This is a scam.', lang: 'en-IN' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect((await POST(json('http://localhost/api/speak', { text: 'नमस्ते', lang: 'hi-IN' }))).status).toBe(200);
  });

  it('rejects missing text, long text and other languages', async () => {
    expect((await POST(json('http://localhost/api/speak', {}))).status).toBe(400);
    expect((await POST(json('http://localhost/api/speak', { text: 'a'.repeat(1501) }))).status).toBe(413);
    expect((await POST(json('http://localhost/api/speak', { text: 'hi', lang: 'fr-FR' }))).status).toBe(400);
    expect(synthesizeSpeech).not.toHaveBeenCalled();
  });

  it('fails soft with 503 so the page can use the browser voice', async () => {
    synthesizeSpeech.mockRejectedValueOnce(new Error('down'));
    expect((await POST(json('http://localhost/api/speak', { text: 'hello', lang: 'en-IN' }))).status).toBe(503);
  });
});

describe('POST /api/transcribe', () => {
  let POST: (req: Request) => Promise<Response>;
  beforeEach(async () => {
    vi.resetModules();
    transcribeAudio.mockClear();
    ({ POST } = await import('@/app/api/transcribe/route'));
  });

  it('returns the transcript for recorded audio', async () => {
    const res = await POST(audio('audio/webm;codecs=opus', 2000));
    expect(res.status).toBe(200);
    expect((await res.json()).text).toContain('digital arrest');
    expect(transcribeAudio).toHaveBeenCalledWith(expect.any(Buffer), 'audio/webm');
  });

  it('rejects other formats, empty and oversized audio', async () => {
    expect((await POST(audio('text/plain', 10))).status).toBe(415);
    expect((await POST(audio('audio/ogg', 0))).status).toBe(400);
    expect((await POST(audio('audio/ogg', 1024 * 1024 + 1))).status).toBe(413);
  });

  it('rate limits recordings per client', async () => {
    for (let i = 0; i < 10; i += 1) expect((await POST(audio('audio/ogg', 10, '8.8.8.8'))).status).toBe(200);
    expect((await POST(audio('audio/ogg', 10, '8.8.8.8'))).status).toBe(429);
  });
});
