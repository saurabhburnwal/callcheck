import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { SITE_URL } from '@/lib/site';
import './globals.css';

const inter = localFont({ src: './fonts/inter-latin.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: 'CallCheck – Spot Digital Arrest Scams',
  description:
    "Got a call from 'police' or 'CBI' saying you are under digital arrest? Check the warning signs and learn what to do next. Google Gemini with a rule-based safety floor.",
  applicationName: 'CallCheck',
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'CallCheck', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: '/' },
  keywords: ['digital arrest scam', 'fake police call', 'CBI scam', 'cyber fraud India', '1930', 'Gemini', 'scam checker'],
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'CallCheck',
    title: 'CallCheck – Spot Digital Arrest Scams',
    description:
      'A "police" or "CBI" call says you are under digital arrest? Check the warning signs and get words to end the call. Free, no sign-up.',
    locale: 'en_IN',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CallCheck – Spot Digital Arrest Scams',
    description: 'Check a "police" call for digital arrest scam tactics and see what to do next.',
    images: ['/opengraph-image'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf9f5' },
    { media: '(prefers-color-scheme: dark)', color: '#121a16' },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-dvh font-sans leading-relaxed antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
