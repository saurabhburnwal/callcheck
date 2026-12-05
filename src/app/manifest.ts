import type { MetadataRoute } from 'next';

/**
 * Makes CallCheck installable as a phone app (home-screen icon, full screen).
 * share_target lets users share a suspicious WhatsApp/SMS message straight
 * into CallCheck from the phone's Share menu, with no copy-paste.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'CallCheck – Spot Digital Arrest Scams',
    short_name: 'CallCheck',
    description: 'Check in seconds if a "police" or "CBI" call is a Digital Arrest scam, and learn what to do now.',
    start_url: '/?source=app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f6f3ec',
    theme_color: '#0f2a43',
    categories: ['security', 'utilities'],
    lang: 'en-IN',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    share_target: {
      action: '/',
      method: 'GET',
      enctype: 'application/x-www-form-urlencoded',
      params: { title: 'title', text: 'text', url: 'url' },
    },
    shortcuts: [
      { name: 'Call 1930 – Cyber Crime Helpline', short_name: 'Call 1930', url: '/?action=call1930' },
    ],
  };
}
