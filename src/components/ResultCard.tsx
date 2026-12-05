'use client';

import { useEffect, useRef, useState, type Ref } from 'react';
import { hindiReadout } from '@/lib/advice-hi';
import { FamilyContact } from './FamilyContact';
import type { AnalysisResult } from '@/lib/analyze';
import type { Verdict } from '@/lib/rules';

const VERDICT_UI: Record<Verdict, { icon: string; title: string; risk: string; box: string; border: string; bar: string }> = {
  SCAM: { icon: '⛔', title: 'This is a SCAM. Hang up now.', risk: 'Very high risk', box: 'bg-danger-soft text-danger', border: 'border-danger', bar: 'bg-danger' },
  SUSPICIOUS: {
    icon: '⚠️',
    title: 'Be careful: this looks suspicious',
    risk: 'Medium risk',
    box: 'bg-warn-soft text-warn',
    border: 'border-warn',
    bar: 'bg-warn',
  },
  // Not a green tick: "low risk" must never read as "safe".
  LOW_RISK: { icon: 'ℹ️', title: 'No clear scam signs. Stay careful.', risk: 'Low risk', box: 'bg-ok-soft text-ok', border: 'border-ok', bar: 'bg-ok' },
};

const buttonBase = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 py-2 text-center font-bold';

export function ResultCard({ result, onReset, ref }: { result: AnalysisResult; onReset: () => void; ref?: Ref<HTMLElement> }) {
  const ui = VERDICT_UI[result.verdict];
  const [hindiVoice, setHindiVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [speakError, setSpeakError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Keep the utterance referenced, or some browsers garbage-collect it mid-speech.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    // Voices load late on some phones, so look again when the list changes.
    const findHindi = () => setHindiVoice(synth.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('hi')) ?? null);
    findHindi();
    synth.addEventListener('voiceschanged', findHindi);
    return () => {
      synth.removeEventListener('voiceschanged', findHindi);
      synth.cancel();
    };
  }, []);

  useEffect(() => () => audioRef.current?.pause(), []);

  function stopReading() {
    audioRef.current?.pause();
    audioRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  /** Fallback: the browser's own voice. Many Linux desktops have none, so detect silence. */
  function speakWithBrowser(message: string, lang: string, voice: SpeechSynthesisVoice | null) {
    const unavailable = () => {
      setSpeaking(false);
      setSpeakError('Read aloud is not available on this device right now.');
    };
    if (!('speechSynthesis' in window)) return unavailable();
    const synth = window.speechSynthesis;
    synth.cancel();
    synth.resume();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = lang;
    if (voice) utterance.voice = voice;
    utterance.rate = 0.9;
    let started = false;
    utterance.onstart = () => {
      started = true;
    };
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    utteranceRef.current = utterance;
    // Chrome can drop speak() called straight after cancel().
    window.setTimeout(() => synth.speak(utterance), 100);
    window.setTimeout(() => {
      if (!started) {
        synth.cancel();
        unavailable();
      }
    }, 2500);
  }

  /** Reads text aloud with Google Cloud Text-to-Speech (works on every device), else the browser voice. */
  async function speak(message: string, lang: 'en-IN' | 'hi-IN', voice: SpeechSynthesisVoice | null = null) {
    stopReading();
    setSpeakError(null);
    setSpeaking(true);
    try {
      const response = await fetch('/api/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: message.slice(0, 1500), lang }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(String(response.status));
      const url = URL.createObjectURL(await response.blob());
      const audio = new Audio(url);
      audioRef.current = audio;
      const done = () => {
        URL.revokeObjectURL(url);
        if (audioRef.current === audio) {
          audioRef.current = null;
          setSpeaking(false);
        }
      };
      audio.onended = done;
      audio.onerror = done;
      await audio.play();
    } catch {
      audioRef.current = null;
      speakWithBrowser(message, lang, voice);
    }
  }

  function readAloud() {
    const message = [
      `${ui.title}`,
      result.summary,
      `Say this: ${result.whatToSay}`,
      `What to do now: ${result.whatToDoNow.join('. ')}`,
    ].join(' ');
    void speak(message, 'en-IN');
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
        aria-valuetext={ui.risk}
      >
        <div className={`h-full transition-[width] duration-700 ${ui.bar}`} style={{ width: `${result.riskScore}%` }} />
      </div>
      <p className="mt-1 font-semibold">{ui.risk}</p>

      <p className="mt-4 text-lg font-semibold">{result.summary}</p>

      {result.verdict === 'LOW_RISK' && (
        <p className="mt-4 rounded-xl border-2 border-warn bg-warn-soft p-4 text-lg font-bold text-warn">
          If the caller asks for money or an OTP, or says you will be arrested, it IS a scam. Hang up and call 1930.
        </p>
      )}

      {/* The most important actions come first, so nobody has to scroll to find them. */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <a href="tel:1930" className={`${buttonBase} min-h-14 border-danger bg-danger text-lg text-white`}>
          <span aria-hidden="true">📞</span> Call 1930
        </a>
        <FamilyContact message={shareText} />
      </div>

      {result.verdict !== 'LOW_RISK' && (
        <div className="mt-5 rounded-xl border-4 border-danger p-4">
          <h3 className="text-xl font-extrabold text-danger">Already sent money or shared an OTP?</h3>
          <p className="mt-1 font-semibold">Act now. The first few hours matter most to stop the money.</p>
          <ol className="mt-2 list-decimal space-y-1 pl-6">
            <li>
              <strong>Call 1930 right away</strong> and tell them the amount, the time, and the account or UPI ID you paid.
            </li>
            <li>
              <strong>Call your bank</strong> on the number printed on your card. Ask them to block your account and cards.
            </li>
            <li>
              <strong>Report it</strong> at cybercrime.gov.in. Keep the payment receipt or transaction ID.
            </li>
          </ol>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl bg-surface-soft p-4">
          <h3 className="text-lg font-bold">Say this, then hang up</h3>
          <p className="mt-2 text-xl font-bold italic">“{result.whatToSay}”</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {speaking ? (
              <button type="button" onClick={stopReading} className={`${buttonBase} border-ink`}>
                <span aria-hidden="true">⏹</span> Stop reading
              </button>
            ) : (
              <>
                <button type="button" onClick={readAloud} className={`${buttonBase} border-line`}>
                  <span aria-hidden="true">🔊</span> Read aloud in English
                </button>
                <button
                  type="button"
                  onClick={() => void speak(hindiReadout(result.verdict), 'hi-IN', hindiVoice)}
                  className={`${buttonBase} border-line`}
                >
                  <span aria-hidden="true">🔊</span> Read aloud in Hindi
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

        <div>
          <h3 className="text-lg font-bold">What to do now</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-6 font-semibold">
            {result.whatToDoNow.map((step, i) => (
              <li key={`${i}-${step}`}>{step}</li>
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

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <a href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer" className={`${buttonBase} border-ink`}>
          Report online at cybercrime.gov.in
        </a>
        <button type="button" onClick={onReset} className={`${buttonBase} border-line`}>
          Check another call
        </button>
      </div>

      <p className="mt-4 text-sm text-muted">
        {result.source === 'gemini+rules'
          ? 'Checked by Google Gemini AI and CallCheck safety rules.'
          : result.source === 'groq+rules'
            ? 'Checked by AI (Groq) and CallCheck safety rules.'
            : 'Checked by CallCheck safety rules.'}
      </p>
    </section>
  );
}
