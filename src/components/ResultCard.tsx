'use client';

import type { Ref } from 'react';
import { useReadAloud } from '@/hooks/useReadAloud';
import { hindiReadout } from '@/lib/advice-hi';
import type { AnalysisResult } from '@/lib/analyze';
import type { Verdict } from '@/lib/rules';
import { FamilyContact } from './FamilyContact';

/** Plain conclusions. LOW_RISK never says "safe": we cannot confirm who called. */
const VERDICT_UI: Record<Verdict, { title: string; lead: string; box: string; heading: string }> = {
  SCAM: {
    title: 'This is likely a scam.',
    lead: 'What you described matches common digital arrest scams. You are not under arrest.',
    box: 'border-danger bg-danger-soft',
    heading: 'text-danger',
  },
  SUSPICIOUS: {
    title: 'This could be a scam. Be careful.',
    lead: 'Some warning signs are present. Do not act on this call until you have checked it yourself.',
    box: 'border-warn bg-warn-soft',
    heading: 'text-warn',
  },
  LOW_RISK: {
    title: 'We need more information.',
    lead: 'We did not find clear scam signs. We cannot confirm who called you, so stay careful.',
    box: 'border-line bg-surface',
    heading: 'text-ink',
  },
};

const button = 'inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-center text-lg font-bold';

export function ResultCard({
  result,
  onReset,
  onPaid,
  wroteSomething = true,
  ref,
}: {
  result: AnalysisResult;
  onReset: () => void;
  onPaid?: () => void;
  /** False when the user only answered questions, so no quote can come from their words. */
  wroteSomething?: boolean;
  ref?: Ref<HTMLElement>;
}) {
  const ui = VERDICT_UI[result.verdict];
  const { speak, stop, speaking, speakError } = useReadAloud();

  function readAloud() {
    const message = [
      ui.title,
      result.summary,
      `What to do now: ${result.whatToDoNow.join('. ')}`,
      `You can say: ${result.whatToSay}`,
    ].join(' ');
    void speak(message, 'en-IN');
  }

  // General guidance only: no personal details are shared.
  const shareText =
    result.verdict === 'LOW_RISK'
      ? 'I got a call I am not sure about. Can you please call me? Tip: real police never arrest anyone on a phone call. Cyber fraud helpline: 1930.'
      : 'I got a call from someone saying they are police or a government office. CallCheck says it is likely a scam. Please call me now. Real police never arrest anyone on a phone or video call. Cyber fraud helpline: 1930.';

  const fromAnswers = wroteSomething ? result.redFlags.filter((flag) => !flag.quote) : result.redFlags;
  const fromWords = wroteSomething ? result.redFlags.filter((flag) => flag.quote) : [];

  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="verdict-title" className="scroll-mt-4 outline-none">
      <div className={`rounded-2xl border-2 p-5 sm:p-6 ${ui.box}`}>
        <h2 id="verdict-title" className={`text-3xl font-extrabold leading-tight sm:text-4xl ${ui.heading}`}>
          {ui.title}
        </h2>
        <p className="mt-2 text-lg">{ui.lead}</p>
        {result.scamType && result.verdict !== 'LOW_RISK' && (
          <p className="mt-2 text-muted">
            <span className="font-semibold">Type of scam:</span> {result.scamType}
          </p>
        )}
      </div>

      <h3 className="mt-7 text-2xl font-bold">Here&apos;s what to do now</h3>
      <ol className="mt-4 space-y-4">
        {result.whatToDoNow.map((step, i) => (
          <li key={`${i}-${step}`} className="flex gap-4">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft font-bold text-primary">
              {i + 1}
            </span>
            <span className="pt-1.5 text-lg font-semibold">{step}</span>
          </li>
        ))}
      </ol>

      <div className="mt-7 grid gap-3 sm:grid-cols-2">
        <a href="tel:1930" className={`${button} bg-primary text-on-primary`}>
          Call 1930 for help
        </a>
        <FamilyContact message={shareText} />
      </div>

      <div className="mt-7 rounded-2xl bg-primary-soft p-5">
        <h3 className="text-lg font-bold">If they are still on the line, you can say:</h3>
        <p className="mt-2 text-xl font-bold">“{result.whatToSay}”</p>
        <p className="mt-2 text-muted">Then end the call. You will not get in trouble.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {speaking ? (
            <button type="button" onClick={stop} className="min-h-12 rounded-xl border-2 border-ink bg-surface px-4 font-bold">
              Stop reading
            </button>
          ) : (
            <>
              <button type="button" onClick={readAloud} className="min-h-12 rounded-xl border-2 border-primary bg-surface px-4 font-bold text-primary">
                Read this aloud
              </button>
              <button
                type="button"
                onClick={() => void speak(hindiReadout(result.verdict), 'hi-IN')}
                className="min-h-12 rounded-xl border-2 border-line bg-surface px-4 font-bold"
              >
                Read aloud in Hindi
              </button>
            </>
          )}
        </div>
        {speakError && (
          <p role="alert" className="mt-2 font-semibold text-warn">
            {speakError}
          </p>
        )}
      </div>

      {onPaid && (
      <div className="mt-7 rounded-2xl border-2 border-danger p-5">
        <h3 className="text-xl font-bold text-danger">Already sent money or shared an OTP?</h3>
        <p className="mt-1 text-lg">Call 1930 and your bank right away. The first few hours matter most.</p>
        <button type="button" onClick={onPaid} className="mt-3 min-h-12 rounded-xl border-2 border-danger bg-surface px-4 font-bold text-danger">
          Show me the steps
        </button>
      </div>
      )}

      {result.redFlags.length > 0 && (
        <details className="mt-7 rounded-2xl border border-line bg-surface p-5" open={result.verdict !== 'LOW_RISK'}>
          <summary className="min-h-12 cursor-pointer text-lg font-bold">Why we think this</summary>
          {fromAnswers.length > 0 && (
            <>
              <p className="mt-3 font-semibold">You told us:</p>
              <ul className="mt-2 space-y-3">
                {fromAnswers.map((flag) => (
                  <li key={flag.label} className="border-l-4 border-danger pl-3">
                    <strong className="block">{flag.label}</strong>
                    <span className="text-muted">{flag.why}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {fromWords.length > 0 && (
            <>
              <p className="mt-4 font-semibold">From what you wrote or said:</p>
              <ul className="mt-2 space-y-3">
                {fromWords.map((flag) => (
                  <li key={flag.label} className="border-l-4 border-danger pl-3">
                    <strong className="block">{flag.label}</strong>
                    <q className="block text-muted">{flag.quote}</q>
                    <span className="text-muted">{flag.why}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {result.summary && <p className="mt-4">{result.summary}</p>}
        </details>
      )}

      <div className="mt-7 grid gap-3 sm:grid-cols-2">
        <a
          href="https://cybercrime.gov.in"
          target="_blank"
          rel="noopener noreferrer"
          className={`${button} border-2 border-line bg-surface text-primary`}
        >
          Report at cybercrime.gov.in
        </a>
        <button type="button" onClick={onReset} className={`${button} border-2 border-line bg-surface`}>
          Check another call
        </button>
      </div>

      <p className="mt-5 text-muted">
        {result.source === 'gemini+rules'
          ? 'Checked online by Google Gemini AI and CallCheck safety rules.'
          : result.source === 'groq+rules'
            ? 'Checked online by AI (Groq) and CallCheck safety rules.'
            : 'Checked on this phone with CallCheck safety rules (no AI). The steps above are still correct.'}{' '}
        Safety guidance, not identity verification.
      </p>
    </section>
  );
}
