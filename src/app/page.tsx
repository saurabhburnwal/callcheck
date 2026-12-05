import Image from 'next/image';
import Link from 'next/link';
import { HowItWorks } from '@/components/HowItWorks';
import { InstallApp } from '@/components/InstallApp';
import { ScamChecker } from '@/components/ScamChecker';
import { TextSizeToggle } from '@/components/TextSizeToggle';

export default function Home() {
  return (
    <>
      <header className="mx-auto w-full max-w-2xl px-5">
        <div className="flex items-center justify-between gap-3 border-b border-line py-4">
          <Link href="/" className="flex min-h-12 min-w-0 shrink items-center gap-2 text-xl font-extrabold text-ink sm:text-2xl">
            <Image src="/icon.svg" alt="" width={36} height={36} priority className="shrink-0" />
            CallCheck
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            {/* Phones have the fixed bar at the bottom; larger screens get the button here. */}
            <a
              href="tel:1930"
              className="hidden min-h-12 items-center rounded-xl bg-primary px-4 font-bold text-on-primary lg:inline-flex"
            >
              Call 1930
            </a>
            <TextSizeToggle />
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-2xl px-5 pb-28 lg:pb-12">
        <ScamChecker />
      </main>

      {/* Closed by default so the home stays calm; still in the HTML for screen readers and crawlers. */}
      <HowItWorks />

      {/* Help is always one tap away on phones, whatever screen the user is on. */}
      <a
        href="tel:1930"
        className="fixed inset-x-0 bottom-0 z-40 flex min-h-14 items-center justify-center border-t border-line bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-lg font-bold text-primary shadow-[0_-2px_8px_rgba(0,0,0,0.06)] lg:hidden"
      >
        Need help now? Call 1930
      </a>

      <footer className="mx-auto w-full max-w-2xl px-5 pb-28 lg:pb-10">
        <div className="space-y-4 border-t border-line pt-6 text-muted">
          <p>Free to use · No account needed</p>
          <InstallApp />
          <p>
            CallCheck gives safety guidance, not legal advice or identity verification. In an emergency, call{' '}
            <a className="font-semibold text-primary underline" href="tel:112">
              112
            </a>
            . For cyber fraud, call{' '}
            <a className="font-semibold text-primary underline" href="tel:1930">
              1930
            </a>{' '}
            or visit{' '}
            <a className="font-semibold text-primary underline" href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer">
              cybercrime.gov.in
            </a>
            .
          </p>
          <p>
            What you type or say is sent to our server and an AI service only to check it. CallCheck does not save it. The
            questions work on your phone, even without internet.
          </p>
        </div>
      </footer>
    </>
  );
}
