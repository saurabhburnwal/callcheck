'use client';

import { useEffect, useState, type Ref } from 'react';
import type { AnalysisResult } from '@/lib/analyze';
import type { Verdict } from '@/lib/rules';

const VERDICT_UI: Record<Verdict, { icon: string; title: string; risk: string; box: string; border: string; bar: string }> = {
  SCAM: { icon: '⛔', title: 'This is a SCAM', risk: 'Very high risk', box: 'bg-danger-soft text-danger', border: 'border-danger', bar: 'bg-danger' },
  SUSPICIOUS: {
    icon: '⚠️',
    title: 'Be careful: this looks suspicious',
    risk: 'Medium risk',
    box: 'bg-warn-soft text-warn',
    border: 'border-warn',
    bar: 'bg-warn',
  },
  LOW_RISK: { icon: '✅', title: 'No clear scam signs found', risk: 'Low risk', box: 'bg-ok-soft text-ok', border: 'border-ok', bar: 'bg-ok' },
};

const buttonBase = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 py-2 text-center font-bold';

export function ResultCard({ result, onReset, ref }: { result: AnalysisResult; onReset: () => void; ref?: Ref<HTMLElement> }) {
  const ui = VERDICT_UI[result.verdict];
  const [canSpeak, setCanSpeak] = useState(false);

  useEffect(() => {
    // Feature detection must run after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanSpeak('speechSynthesis' in window);
    return () => window.speechSynthesis?.cancel();
  }, []);

  function readAloud() {
    const message = [
      `${ui.title}.`,
      result.summary,
      `Say this: ${result.whatToSay}`,
      `What to do now: ${result.whatToDoNow.join('. ')}`,
    ].join(' ');
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = 'en-IN';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }

  const shareText =
    result.verdict === 'SCAM'
      ? 'I got a call from someone saying they are police and I am under "digital arrest". CallCheck says it is a SCAM. Please call me now.'
      : 'I got a suspicious call from someone saying they are police. Can you please call me now?';

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="verdict-title"
      className={`mt-6 scroll-mt-4 rounded-2xl border-4 bg-surface p-5 shadow-sm outline-none sm:p-7 ${ui.border}`}
    >
      <div className={`flex items-center gap-4 rounded-xl p-4 ${ui.box}`}>
        <span aria-hidden="true" className="text-4xl leading-none sm:text-5xl">
          {ui.icon}
        </span>
        <div>
          <h2 id="verdict-title" className="text-2xl font-extrabold sm:text-3xl">
            {ui.title}
          </h2>
          {result.scamType && <p className="mt-1 font-semibold">{result.scamType}</p>}
        </div>
      </div>

      <div
        className="mt-4 h-3 overflow-hidden rounded-full border border-line bg-surface-soft"
        role="meter"
        aria-label="Scam risk"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={result.riskScore}
        aria-valuetext={`${ui.risk}, ${result.riskScore} out of 100`}
      >
        <div className={`h-full transition-[width] duration-700 ${ui.bar}`} style={{ width: `${result.riskScore}%` }} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {ui.risk} ({result.riskScore} out of 100)
      </p>

      <p className="mt-4 text-lg font-semibold">{result.summary}</p>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl bg-surface-soft p-4">
          <h3 className="text-lg font-bold">Say this, then hang up</h3>
          <p className="mt-2 text-xl font-bold italic">“{result.whatToSay}”</p>
          {canSpeak && (
            <button type="button" onClick={readAloud} className={`${buttonBase} mt-3 border-line`}>
              <span aria-hidden="true">🔊</span> Read my result aloud
            </button>
          )}
        </div>

        <div>
          <h3 className="text-lg font-bold">What to do now</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-6 font-semibold">
            {result.whatToDoNow.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>

      {result.redFlags.length > 0 && (
        <>
          <h3 className="mt-6 text-lg font-bold">Warning signs we found</h3>
          <ul className="mt-2 grid gap-2 md:grid-cols-2">
            {result.redFlags.map((flag) => (
              <li key={flag.label} className="rounded-r-xl border-l-4 border-danger bg-surface-soft p-3">
                <strong className="block">{flag.label}</strong>
                {flag.quote && <q className="mt-1 block text-sm text-muted">{flag.quote}</q>}
                <span className="mt-1 block">{flag.why}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <a href="tel:1930" className={`${buttonBase} border-danger bg-danger text-white`}>
          Call 1930
        </a>
        <a href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer" className={`${buttonBase} border-ink`}>
          Report online
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonBase} border-ink`}
        >
          Tell my family
        </a>
        <button type="button" onClick={onReset} className={`${buttonBase} border-line`}>
          Check another call
        </button>
      </div>

      <p className="mt-4 text-sm text-muted">
        {result.source === 'gemini+rules' ? 'Checked by Google Gemini AI and CallCheck safety rules.' : 'Checked by CallCheck safety rules.'}
      </p>
    </section>
  );
}
