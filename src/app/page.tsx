import Image from 'next/image';
import Link from 'next/link';
import { InstallApp } from '@/components/InstallApp';
import { ScamChecker } from '@/components/ScamChecker';
import { TextSizeToggle } from '@/components/TextSizeToggle';
import { checklistQuestions } from '@/lib/rules';

const FACTS = [
  { title: '“Digital arrest” does not exist.', body: 'No law in India allows anyone to be arrested over a phone or video call.' },
  { title: 'No officer asks for money.', body: 'Police, CBI, RBI and courts never ask you to transfer money to “verify” it.' },
  { title: 'Never share OTP, PIN or your screen.', body: 'Not with police, not with the bank, not with anyone.' },
];

export default function Home() {
  const questions = checklistQuestions();

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold">
            <Image src="/icon.svg" alt="" width={36} height={36} priority />
            CallCheck
          </Link>
          <TextSizeToggle />
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl px-4 pb-24 lg:pb-10">
        <section aria-labelledby="hero-title" className="pb-2 pt-7 lg:pt-10">
          <h1 id="hero-title" className="text-3xl font-extrabold leading-tight sm:text-4xl lg:text-5xl">
            Is this “police” call a scam?
          </h1>
          <p className="mt-3 max-w-3xl text-lg sm:text-xl">
            Someone says you are under <strong>“digital arrest”</strong>? <strong>Hang up first.</strong> Then check here in 10
            seconds. Free, private, no sign-up.
          </p>
          <InstallApp />
        </section>

        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <aside aria-label="Emergency help and key facts" className="space-y-6 lg:sticky lg:top-6 lg:order-2">
            <section aria-labelledby="alert-title" className="rounded-2xl border-4 border-danger bg-danger-soft p-5">
              <p className="text-lg font-bold text-danger">On a “police” call right now?</p>
              <h2 id="alert-title" className="mt-1 text-4xl font-extrabold leading-tight text-danger">
                Hang up now.
              </h2>
              <p className="mt-3 text-lg">
                <strong>You are not under arrest.</strong> Real police never arrest anyone on a phone or video call. You are
                allowed to hang up. You will not get in trouble.
              </p>
              <p className="mt-4 font-bold">After you hang up:</p>
              <ol className="mt-1 list-decimal space-y-1 pl-6">
                <li>Call a family member and tell them.</li>
                <li>If you sent money or an OTP, call 1930 at once.</li>
              </ol>
              <a
                href="tel:1930"
                className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-danger px-4 text-center font-bold text-white"
              >
                Call 1930 – Cyber Crime Helpline
              </a>
            </section>

            <section aria-labelledby="facts-title" className="hidden rounded-2xl bg-brand p-5 text-bg lg:block">
              <FactsList />
            </section>
          </aside>

          <div className="min-w-0 lg:order-1">
            <ScamChecker questions={questions} />
          </div>
        </div>

        <section aria-labelledby="facts-title-mobile" className="mt-6 rounded-2xl bg-brand p-5 text-bg lg:hidden">
          <FactsList headingId="facts-title-mobile" />
        </section>
      </main>

      {/* Always-visible emergency button on phones, so help is one tap away while scrolling. */}
      <a
        href="tel:1930"
        className="fixed inset-x-0 bottom-0 z-40 flex min-h-14 items-center justify-center bg-danger px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-lg font-bold text-white shadow-lg lg:hidden"
      >
        📞 Call 1930 – Cyber Crime Helpline
      </a>

      <footer className="border-t border-line py-6 pb-24 text-sm text-muted lg:pb-6">
        <div className="mx-auto max-w-6xl space-y-1 px-4">
          <p>
            CallCheck gives safety guidance, not legal advice. In an emergency, call{' '}
            <a className="underline" href="tel:112">
              112
            </a>
            . For cyber fraud, call{' '}
            <a className="underline" href="tel:1930">
              1930
            </a>{' '}
            or visit{' '}
            <a className="underline" href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer">
              cybercrime.gov.in
            </a>
            .
          </p>
          <p>What you type or say is only used to check it and is not stored.</p>
        </div>
      </footer>
    </>
  );
}

function FactsList({ headingId = 'facts-title' }: { headingId?: string }) {
  return (
    <>
      <h2 id={headingId} className="text-xl font-bold">
        Remember these 3 facts
      </h2>
      <ul className="mt-3 space-y-3">
        {FACTS.map((fact) => (
          <li key={fact.title}>
            <strong>{fact.title}</strong> {fact.body}
          </li>
        ))}
      </ul>
    </>
  );
}
