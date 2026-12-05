import { SITE_URL } from './site';

/** Browsers supply Origin on cross-origin POSTs. Native clients may omit it. */
export function isTrustedPost(request: Request): boolean {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = request.headers.get('origin');
  return origin === null || origin === new URL(request.url).origin || origin === SITE_URL;
}
