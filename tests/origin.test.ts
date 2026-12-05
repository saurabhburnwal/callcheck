import { expect, it } from 'vitest';
import { POST as analyze } from '@/app/api/analyze/route';
import { POST as document } from '@/app/api/check-document/route';
import { POST as transcribe } from '@/app/api/transcribe/route';
import { POST as speak } from '@/app/api/speak/route';
import { isTrustedPost } from '@/lib/request-origin';
import { SITE_URL } from '@/lib/site';

it.each([analyze, document, transcribe, speak])('rejects foreign browser origins before processing a POST', async post => {
  const request = new Request('http://localhost/api', { method: 'POST', headers: { origin: 'https://other.example' } });
  expect((await post(request)).status).toBe(403);
});

it('permits the public HTTPS origin behind the Cloud Run proxy', () => {
  expect(isTrustedPost(new Request('http://localhost:8080/api', { headers: { origin: SITE_URL } }))).toBe(true);
});

it('rejects a cross-site fetch even without an Origin header', () => {
  expect(isTrustedPost(new Request('http://localhost/api', { headers: { 'sec-fetch-site': 'cross-site' } }))).toBe(false);
});
