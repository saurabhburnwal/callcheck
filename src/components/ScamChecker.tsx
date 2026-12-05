'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { analyze, type AnalysisResult } from '@/lib/analyze';
import { EXAMPLES } from '@/lib/examples';
import { detectRedFlags, type Verdict } from '@/lib/rules';
import { sharedTextFromSearch } from '@/lib/share';
import { ResultCard } from './ResultCard';

const MAX_LENGTH = 4000;
/**
 * How long the browser waits for the server. It must cover the server's whole AI budget
 * (14s across Gemini keys and Groq, see TOTAL_BUDGET_MS in lib/gemini.ts) plus network time.
 * After this, the safety rules answer on the phone.
 */
const SERVER_WAIT_MS = 15_000;

type Example = (typeof EXAMPLES)[number];

interface Question {
  id: string;
  question: string;
}

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'done'; result: AnalysisResult };

/** The main flow: tick warning signs and/or describe the call, then get a verdict. */
export function ScamChecker({ questions }: { questions: Question[] }) {
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [sharedNotice, setSharedNotice] = useState(false);
  const [pendingExample, setPendingExample] = useState<Example | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLElement>(null);
  const ids = { text: useId(), help: useId(), error: useId() };

  const appendSpeech = useCallback((spoken: string) => {
    setText((current) => `${current} ${spoken}`.trim().slice(0, MAX_LENGTH));
  }, []);
  const voice = useSpeechRecognition(appendSpeech);

  // Text shared into the installed app from WhatsApp/SMS (manifest share_target),
  // or the "Call 1930" home-screen shortcut.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'call1930') {
      window.location.href = 'tel:1930';
      return;
    }
    const shared = sharedTextFromSearch(window.location.search, MAX_LENGTH);
    if (shared) {
      // Reading the URL must run after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setText(shared);
      setSharedNotice(true);
      // Drop the shared text from the address bar and history.
      window.history.replaceState(null, '', window.location.pathname);
      textAreaRef.current?.scrollIntoView({ block: 'center' });
      textAreaRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (status.kind === 'done') {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      resultRef.current?.focus({ preventScroll: true });
    }
  }, [status]);

  // Instant answer from the safety rules while the user ticks boxes or types: no server, no waiting.
  const instantVerdict = useMemo<Verdict | null>(
    () => (checked.size > 0 || text.trim() ? detectRedFlags(text, [...checked]).verdict : null),
    [checked, text],
  );

  function applyExample(example: Example) {
    setText(example.text);
    setPendingExample(null);
    textAreaRef.current?.focus();
  }

  function pickExample(example: Example) {
    const ownText = text.trim() && !EXAMPLES.some((known) => known.text === text);
    // Never silently wipe what the user typed or said about their own call.
    if (ownText) setPendingExample(example);
    else applyExample(example);
  }

  function toggle(id: string) {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && checked.size === 0) {
      setStatus({ kind: 'error', message: 'Please tick at least one box, or tell us what the caller said.' });
      return;
    }
    setStatus({ kind: 'loading' });
    const input = { text: trimmed, checklist: [...checked] };
    // No internet, or the server is busy/down: run the safety rules on the phone,
    // so a scared user always gets an answer.
    const checkOnDevice = async () => setStatus({ kind: 'done', result: await analyze(input, null) });
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(SERVER_WAIT_MS),
      });
      const data: unknown = await response.json().catch(() => ({}));
      if (response.status === 429 || response.status >= 500) {
        await checkOnDevice();
        return;
      }
      if (!response.ok) {
        const message = (data as { error?: string }).error ?? 'Something went wrong. Please try again.';
        setStatus({ kind: 'error', message });
        return;
      }
      setStatus({ kind: 'done', result: data as AnalysisResult });
    } catch {
      await checkOnDevice();
    }
  }

  function reset() {
    window.speechSynthesis?.cancel();
    setChecked(new Set());
    setText('');
    setSharedNotice(false);
    setPendingExample(null);
    setStatus({ kind: 'idle' });
    textAreaRef.current?.focus();
  }

  const loading = status.kind === 'loading';

  return (
    <>
      <form
        onSubmit={onSubmit}
        noValidate
        aria-describedby={status.kind === 'error' ? ids.error : undefined}
        className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-7"
      >
        <h2 className="text-2xl font-bold">Check your call</h2>
        <p className="mt-1 text-muted">Answer what you can. You do not need to fill everything.</p>

        <fieldset className="mt-6">
          <legend className="mb-3 flex items-center gap-2 text-lg font-bold">
            <StepBadge n={1} /> Tick everything that happened
          </legend>
          <p className="-mt-1 mb-3 text-muted">Not sure about one? Leave it empty.</p>
          <div className="grid gap-2 md:grid-cols-2">
            {questions.map(({ id, question }) => {
              const isChecked = checked.has(id);
              return (
                <label
                  key={id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition-colors ${
                    isChecked ? 'border-danger bg-danger-soft' : 'border-line bg-surface hover:border-muted'
                  }`}
                >
                  <input
                    type="checkbox"
                    name="checklist"
                    value={id}
                    checked={isChecked}
                    onChange={() => toggle(id)}
                    className="mt-1 size-6 shrink-0 accent-danger"
                  />
                  <span>{question}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {instantVerdict && instantVerdict !== 'LOW_RISK' && status.kind !== 'done' && (
          <InstantVerdict verdict={instantVerdict} loading={loading} />
        )}

        <div className="mt-6">
          <label htmlFor={ids.text} className="mb-2 flex flex-wrap items-center gap-2 text-lg font-bold">
            <StepBadge n={2} /> What did the caller say or send? <span className="font-normal text-muted">(optional)</span>
          </label>

          {/* Voice first: many users find speaking much easier than typing. */}
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              disabled={voice.transcribing}
              aria-pressed={voice.listening}
              className={`mb-3 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border-2 px-4 text-lg font-bold sm:w-auto ${
                voice.listening ? 'border-danger bg-danger-soft text-danger' : 'border-ink bg-surface'
              }`}
            >
              <span aria-hidden="true">{voice.listening ? '⏹' : '🎤'}</span>
              {voice.listening ? 'Stop listening' : 'Speak instead of typing'}
            </button>
          )}
          {voice.listening && (
            <p role="status" className="mb-3 rounded-lg bg-danger-soft px-3 py-2 font-semibold text-danger">
              Listening… Say what the caller told you.
              {voice.interim && <span className="mt-1 block font-normal italic text-ink">“{voice.interim}”</span>}
            </p>
          )}
          {voice.transcribing && (
            <p role="status" className="mb-3 rounded-lg bg-surface-soft px-3 py-2 font-semibold">
              Writing down what you said…
            </p>
          )}
          {voice.error && (
            <p role="alert" className="mb-3 rounded-lg bg-warn-soft px-3 py-2 font-semibold text-warn">
              {voice.error}
            </p>
          )}
          {voice.ready && !voice.supported && (
            <p className="mb-3 text-muted">
              Voice typing does not work in this browser. You can tap the <span aria-hidden="true">🎤</span> microphone on
              your phone keyboard instead.
            </p>
          )}

          <textarea
            id={ids.text}
            ref={textAreaRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={MAX_LENGTH}
            rows={5}
            aria-describedby={ids.help}
            placeholder="Type here what the caller said…"
            className="w-full resize-y rounded-xl border-2 border-line bg-surface p-3 text-ink placeholder:text-muted focus:border-focus"
          />
          {sharedNotice && (
            <p role="status" className="mt-2 rounded-lg bg-warn-soft px-3 py-2 font-semibold text-warn">
              We added the message you shared. Tick anything else that happened, then tap “Check now”.
            </p>
          )}
          <p id={ids.help} className="mt-2 font-semibold">
            Never type your OTP, PIN or bank password here.
            {/* Only show the limit when it starts to matter. */}
            {text.length > MAX_LENGTH - 500 && (
              <span className="ml-1 font-normal text-muted">
                ({MAX_LENGTH - text.length} letters left)
              </span>
            )}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="See a sample call">
            <span className="text-muted">Not sure what to write? See a sample call:</span>
            {EXAMPLES.map((example) => (
              <button
                key={example.id}
                type="button"
                onClick={() => pickExample(example)}
                className="min-h-10 rounded-full border border-line bg-surface-soft px-3 hover:border-muted"
              >
                {example.label}
              </button>
            ))}
          </div>
          {pendingExample && (
            <div role="alert" className="mt-3 rounded-xl border-2 border-warn bg-warn-soft p-3">
              <p className="font-bold text-warn">This will remove what you wrote about your call. Replace it with the sample?</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingExample(null);
                    textAreaRef.current?.focus();
                  }}
                  className="min-h-12 rounded-xl border-2 border-ink bg-surface px-4 font-bold"
                >
                  No, keep what I wrote
                </button>
                <button
                  type="button"
                  onClick={() => applyExample(pendingExample)}
                  className="min-h-12 rounded-xl border-2 border-line bg-surface px-4 font-bold"
                >
                  Yes, show the sample
                </button>
              </div>
            </div>
          )}
        </div>

        {status.kind === 'error' && (
          <p id={ids.error} role="alert" className="mt-4 font-bold text-danger">
            {status.message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          aria-busy={loading}
          className="mt-6 min-h-16 w-full rounded-xl bg-primary px-6 text-xl font-bold text-on-primary hover:opacity-90 disabled:cursor-progress disabled:opacity-60"
        >
          {loading ? 'Checking…' : 'Check now'}
        </button>
        {loading && (
          <p role="status" className="mt-3 text-center text-lg font-semibold">
            This takes a few seconds. Please wait. If you are still on the call, hang up now.
          </p>
        )}
      </form>

      <div aria-live="polite">
        {status.kind === 'done' && <ResultCard ref={resultRef} result={status.result} onReset={reset} />}
      </div>
    </>
  );
}

/** Shown as soon as the ticked boxes or typed words point to a scam, before any server call. */
function InstantVerdict({ verdict, loading }: { verdict: Exclude<Verdict, 'LOW_RISK'>; loading: boolean }) {
  const scam = verdict === 'SCAM';
  return (
    <div
      role="status"
      aria-live="polite"
      // Sticky so it stays on screen while the user is still ticking the boxes above it.
      // On phones it sits just above the fixed "Call 1930" bar, so it stays compact there.
      className={`sticky bottom-[4.75rem] z-30 mt-5 rounded-2xl border-4 p-4 shadow-xl sm:p-5 lg:bottom-4 ${
        scam ? 'border-danger bg-danger-soft' : 'border-warn bg-warn-soft'
      }`}
    >
      <p className={`text-xl font-extrabold sm:text-2xl ${scam ? 'text-danger' : 'text-warn'}`}>
        <span aria-hidden="true">{scam ? '⛔ ' : '⚠️ '}</span>
        {scam ? 'This is a SCAM. Hang up now.' : 'Warning signs found. Do not send money.'}
      </p>
      <p className="mt-2 hidden text-lg font-semibold sm:block">
        {scam
          ? 'You are not under arrest. Real police never arrest anyone or ask for money on a call.'
          : 'Do not share any OTP, PIN or bank details. Hang up and check with family first.'}
      </p>
      <div className="mt-3 grid gap-3 sm:mt-4 lg:grid-cols-2">
        <button
          type="submit"
          disabled={loading}
          aria-busy={loading}
          className="min-h-14 rounded-xl bg-primary px-4 text-lg font-bold text-on-primary hover:opacity-90 disabled:cursor-progress disabled:opacity-60"
        >
          {loading ? 'Checking…' : 'Show me what to say and do'}
        </button>
        {/* Phones already have the fixed "Call 1930" bar at the bottom. */}
        <a
          href="tel:1930"
          className="hidden min-h-14 items-center justify-center rounded-xl border-2 border-danger bg-danger px-4 text-center text-lg font-bold text-white lg:inline-flex"
        >
          Call 1930 after you hang up
        </a>
      </div>
    </div>
  );
}

function StepBadge({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="inline-grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-bg">
      {n}
    </span>
  );
}
