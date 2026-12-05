import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { SITE_URL } from './robots';
import './globals.css';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  title: 'CallCheck – Spot Digital Arrest Scams',
  description:
    "Got a call from 'police' or 'CBI' saying you are under digital arrest? Check in seconds if it is a scam, and learn exactly what to do now. Google Gemini with a rule-based safety floor.",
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
      'A "police" or "CBI" call says you are under digital arrest? CallCheck tells you in seconds if it is a scam and exactly what to say and do. Free, no sign-up.',
    images: [{ url: '/icon-512.png', width: 512, height: 512, alt: 'CallCheck shield logo' }],
    locale: 'en_IN',
  },
  twitter: {
    card: 'summary',
    title: 'CallCheck – Spot Digital Arrest Scams',
    description: 'Check in seconds if a "police" call is a Digital Arrest scam, and what to do now.',
    images: ['/icon-512.png'],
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
