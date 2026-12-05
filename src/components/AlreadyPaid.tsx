'use client';

import { useEffect, useRef } from 'react';

const STEPS = [
  { title: 'Call 1930 now.', body: 'This is the National Cyber Crime Helpline. The first hours matter most: a fast report can freeze the money.' },
  { title: 'Call your bank.', body: 'Use the official number on your card or passbook. Ask them to block the transaction and your card.' },
  { title: 'Report it online.', body: 'Go to cybercrime.gov.in and file a complaint. It is free.' },
  { title: 'Keep the proof.', body: 'Save the transaction ID, UPI reference, screenshots and the caller’s phone number.' },
  { title: 'Do not pay anyone again.', body: 'People who promise to “recover” your money for a fee are also scammers.' },
];

/** The "I've already sent money" screen: urgent, simple recovery steps. */
export function AlreadyPaid({ onBack }: { onBack: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section aria-labelledby="already-paid-title" className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-12 items-center gap-2 rounded-xl px-2 text-lg font-bold text-primary hover:underline"
      >
        <span aria-hidden="true">‹</span> Back
      </button>

      <div className="rounded-2xl bg-danger-soft p-5 sm:p-6">
        <h2 id="already-paid-title" ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold text-danger outline-none sm:text-3xl">
          Act fast. Money can often be stopped.
        </h2>
        <p className="mt-2 text-lg">This is not your fault. Scammers fool careful people every day. Do these steps now.</p>
      </div>

      <ol className="space-y-4">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-soft text-lg font-bold text-primary"
            >
              {i + 1}
            </span>
            <p className="pt-1 text-lg">
              <strong className="block text-xl">{step.title}</strong>
              {step.body}
            </p>
          </li>
        ))}
      </ol>

      <div className="grid gap-3">
        <a
          href="tel:1930"
          className="flex min-h-16 items-center justify-center rounded-2xl bg-primary px-6 text-xl font-bold text-on-primary hover:opacity-90"
        >
          Call 1930 now
        </a>
        <a
          href="https://cybercrime.gov.in"
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-14 items-center justify-center rounded-2xl border-2 border-line bg-surface px-6 text-lg font-bold text-primary"
        >
          Report at cybercrime.gov.in
        </a>
      </div>
    </section>
  );
}
