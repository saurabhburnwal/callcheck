'use client';

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useReadAloud } from '@/hooks/useReadAloud';
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition';
import { analyze, type AnalysisResult } from '@/lib/analyze';
import { EXAMPLES } from '@/lib/examples';
import { detectRedFlags } from '@/lib/rules';
import { sharedTextFromSearch } from '@/lib/share';
import { DocumentCheck } from './DocumentCheck';
import { FamilyContact } from './FamilyContact';
import { ResultCard } from './ResultCard';

const MAX_LENGTH = 4000;
/**
 * How long the browser waits for the server. It must cover the server's whole AI budget
 * (14s across Gemini keys and Groq, see TOTAL_BUDGET_MS in lib/gemini.ts) plus network time.
 * After this, the safety rules answer on the phone.
 */
const SERVER_WAIT_MS = 15_000;

/**
 * The guided questions, one at a time, most telling first. Each id is a rule id in
 * lib/rules.ts, so a "Yes" feeds the same detection logic as the old checklist.
 */
const GUIDED = [
  {
    id: 'authority_impersonation',
    question: 'Did the caller say they are from the police, CBI, a court or the government?',
    hint: 'Or from a courier company that then passed you to an "officer".',
  },
  {
    id: 'digital_arrest',
    question: 'Did the caller say you are under arrest?',
    hint: 'For example "digital arrest", or that you committed a crime.',
  },
  {
    id: 'money_demand',
    question: 'Did they ask you to send money?',
    hint: 'For example a fine, a deposit, or moving money to a "safe" account.',
  },
  {
    id: 'sensitive_data',
    question: 'Did they ask for an OTP, PIN or bank details?',
    hint: 'Or ask you to install an app like AnyDesk or TeamViewer.',
  },
  {
    id: 'secrecy',
    question: 'Did they tell you not to tell anyone?',
    hint: 'Not your family, your friends or your bank.',
  },
  {
    id: 'stay_on_call',
    question: 'Did they tell you to stay on the call and not hang up?',
    hint: 'Or to keep your video camera on.',
  },
] as const;

type Answer = 'yes' | 'no' | 'unsure';
type View =
  | { kind: 'home' }
  | { kind: 'question'; index: number }
  | { kind: 'describe'; fromQuestions: boolean }
  | { kind: 'paid'; back: View }
  | { kind: 'loading' }
  | { kind: 'result'; result: AnalysisResult };

const card = 'flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border-2 px-5 py-4 text-left';
const bigButton = 'inline-flex min-h-14 w-full items-center justify-center rounded-2xl px-5 py-3 text-center text-lg font-bold';

/** The whole guided flow: home, questions, describe, already paid, and the result. */
export function ScamChecker() {
  const [view, setView] = useState<View>({ kind: 'home' });
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sharedNotice, setSharedNotice] = useState(false);
  const [online, setOnline] = useState(true);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLElement>(null);
  const ids = { text: useId(), help: useId(), error: useId(), question: useId(), hint: useId(), progress: useId() };
  const reader = useReadAloud();
  const stopReading = reader.stop;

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
      setView({ kind: 'describe', fromQuestions: false });
      // Drop the shared text from the address bar and history.
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  // Tell the user honestly when only the on-phone check is available.
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // Move focus to the new screen's heading (or the result), so screen readers and keyboards follow.
  const screenKey = view.kind === 'question' ? `question-${view.index}` : view.kind;
  const lastScreen = useRef(screenKey);
  useEffect(() => {
    // Not on first load (and not twice in React strict mode): only when the screen really changes.
    if (lastScreen.current === screenKey) return;
    lastScreen.current = screenKey;
    stopReading();
    window.scrollTo({ top: 0 });
    if (screenKey === 'result') resultRef.current?.focus();
    else headingRef.current?.focus();
  }, [screenKey, stopReading]);

  const yesIds: string[] = GUIDED.map((q) => q.id).filter((id) => answers[id] === 'yes');
  // A strong sign (e.g. "digital arrest", or an "officer" asking for money): show safety advice at once.
  const strongSign = yesIds.length > 0 && detectRedFlags('', yesIds).verdict === 'SCAM';
  // Announce the strong-sign box as an alert only on the screen where it first appears.
  const [alertScreen, setAlertScreen] = useState<string | null>(null);
  useEffect(() => {
    // Records which screen first showed the alert; must run after render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (strongSign && alertScreen === null) setAlertScreen(screenKey);
  }, [strongSign, alertScreen, screenKey]);
  const announceAlert = alertScreen === null || alertScreen === screenKey;

  async function runCheck() {
    const fromQuestions = view.kind !== 'describe' || view.fromQuestions;
    const input = { text: text.trim(), checklist: yesIds };
    if (!input.text && input.checklist.length === 0) {
      // Nothing to send (all "No" / "Not sure"): the rules still give careful advice.
      setView({ kind: 'result', result: await analyze(input, null) });
      return;
    }
    setError(null);
    setView({ kind: 'loading' });
    // No internet, or the server is busy/down: run the safety rules on the phone,
    // so a scared user always gets an answer.
    const checkOnDevice = async () => setView({ kind: 'result', result: await analyze(input, null) });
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
        setError((data as { error?: string }).error ?? 'Something went wrong. Please try again.');
        setView({ kind: 'describe', fromQuestions });
        return;
      }
      setView({ kind: 'result', result: data as AnalysisResult });
    } catch {
      await checkOnDevice();
    }
  }

  function answer(index: number, value: Answer | null) {
    const id = GUIDED[index].id;
    setAnswers((current) => {
      const next = { ...current };
      if (value) next[id] = value;
      else delete next[id];
      return next;
    });
    if (index + 1 < GUIDED.length) setView({ kind: 'question', index: index + 1 });
    else setView({ kind: 'describe', fromQuestions: true });
  }

  function onDescribeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (view.kind === 'describe' && !view.fromQuestions && !text.trim() && yesIds.length === 0) {
      setError('Please tell us a little about the call, or go back and answer the questions instead.');
      return;
    }
    void runCheck();
  }

  function reset() {
    setAlertScreen(null);
    setAnswers({});
    setText('');
    setError(null);
    setSharedNotice(false);
    setView({ kind: 'home' });
  }

  const heading = 'text-3xl font-extrabold leading-tight outline-none sm:text-4xl';

  if (view.kind === 'home') {
    return (
      <div className="pt-8">
        <h1 ref={headingRef} tabIndex={-1} className={`${heading} lg:text-5xl`}>
          Worried about a phone call?
        </h1>
        <p className="mt-3 text-xl text-muted">We&apos;ll help you understand what is happening and what to do next.</p>

        <div className="mt-7 rounded-2xl bg-primary-soft p-5">
          <p className="text-2xl font-bold text-primary">You can end the call.</p>
          <p className="mt-1 text-lg">You don&apos;t have to send money or share personal information.</p>
        </div>

        {!online && (
          <p role="status" className="mt-5 rounded-2xl border-2 border-warn bg-warn-soft p-4 text-lg">
            <strong>You are offline.</strong> You can still answer the questions. We will check on this phone with our
            safety rules (no AI).
          </p>
        )}

        <h2 className="mt-8 text-2xl font-bold">How can we help you?</h2>
        <div className="mt-4 space-y-4">
          <button
            type="button"
            onClick={() => setView({ kind: 'question', index: 0 })}
            className={`${card} border-primary bg-primary text-on-primary`}
          >
            <span>
              <span className="block text-2xl font-bold">Check a suspicious call</span>
              <span className="mt-1 block text-lg opacity-90">Answer a few simple questions</span>
            </span>
            <Chevron />
          </button>
          <button
            type="button"
            onClick={() => setView({ kind: 'describe', fromQuestions: false })}
            className={`${card} border-line bg-surface`}
          >
            <span>
              <span className="block text-2xl font-bold">Tell us what happened</span>
              <span className="mt-1 block text-lg text-muted">Speak or type in your own words</span>
            </span>
            <Chevron className="text-primary" />
          </button>
          <button type="button" onClick={() => setView({ kind: 'paid', back: { kind: 'home' } })} className={`${card} border-line bg-surface`}>
            <span>
              <span className="block text-2xl font-bold text-danger">I&apos;ve already sent money</span>
              <span className="mt-1 block text-lg text-muted">Get help immediately</span>
            </span>
            <Chevron className="text-danger" />
          </button>
        </div>

        {/* Secondary: checking a photo of a "warrant" or ID card sent on WhatsApp. */}
        <div className="mt-10">
          <DocumentCheck onGuidedCheck={() => setView({ kind: 'question', index: 0 })} />
        </div>

        <section id="example" aria-labelledby="example-title" className="mt-10 space-y-3 border-t border-line pt-6 text-lg">
          <h2 id="example-title" className="text-2xl font-bold">Example of a suspicious call</h2>
          <blockquote className="border-l-4 border-line pl-4">“Keep your camera on. Do not tell your daughter. Move your savings into our verification account.”</blockquote>
          <p><strong>This is likely a scam.</strong> The check flagged the request to move savings into a “verification account.”</p>
          <p><strong>First step from this check:</strong> “Cut the phone call immediately and turn off your phone or camera.”</p>
          <p><strong>Words to end the call:</strong> “I know this is a fake call. I am hanging up right now.”</p>
          <p className="text-muted">Sample call checked online by Google Gemini and CallCheck safety rules. The rules look for 10 digital arrest tactics, including secrecy and demands for money. AI can raise the warning level and must preserve any stronger warning from the rules.</p>
        </section>
      </div>
    );
  }

  if (view.kind === 'question') {
    const q = GUIDED[view.index];
    const step = view.index + 1;
    return (
      <div className="pt-6">
        <div className="flex items-center justify-between gap-3">
          <BackButton
            onClick={() => setView(view.index === 0 ? { kind: 'home' } : { kind: 'question', index: view.index - 1 })}
          />
          <p id={ids.progress} className="text-muted">
            Question {step} of {GUIDED.length}
          </p>
        </div>
        <div
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-line"
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={1}
          aria-valuemax={GUIDED.length}
          aria-valuenow={step}
          aria-valuetext={`Question ${step} of ${GUIDED.length}`}
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${(step / GUIDED.length) * 100}%` }} />
        </div>

        <h1 id={ids.question} ref={headingRef} tabIndex={-1} aria-describedby={`${ids.progress} ${ids.hint}`} className={`${heading} mt-8`}>
          {q.question}
        </h1>
        <p id={ids.hint} className="mt-3 text-xl text-muted">{q.hint}</p>

        {strongSign && <StrongSignAlert announce={announceAlert} onSee={() => void runCheck()} />}

        <div className="mt-7 space-y-3" role="group" aria-labelledby={ids.question}>
          {(
            [
              ['yes', 'Yes'],
              ['no', 'No'],
              ['unsure', 'I’m not sure'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => answer(view.index, value)}
              aria-pressed={answers[q.id] === value}
              className={`${card} text-2xl font-bold ${answers[q.id] === value ? 'border-primary bg-primary-soft' : 'border-line bg-surface'}`}
            >
              {label}
              <Chevron className="text-primary" />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => (reader.speaking ? reader.stop() : void reader.speak(`${q.question} ${q.hint}`))}
          className="mt-5 min-h-14 w-full rounded-2xl bg-primary-soft px-5 text-left text-lg font-bold text-primary"
        >
          {reader.speaking ? 'Stop reading' : 'Read this question aloud'}
        </button>
        {reader.speakError && (
          <p role="alert" className="mt-2 font-semibold text-warn">
            {reader.speakError}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
          <button type="button" onClick={() => answer(view.index, null)} className="min-h-12 text-lg font-semibold text-primary underline">
            Skip this question
          </button>
          <button
            type="button"
            onClick={() => setView({ kind: 'describe', fromQuestions: true })}
            className="min-h-12 text-lg font-semibold text-primary underline"
          >
            Describe what happened instead
          </button>
        </div>
        <p className="mt-4 text-lg text-muted">You can end a suspicious call at any time.</p>
      </div>
    );
  }

  if (view.kind === 'describe') {
    return (
      <form onSubmit={onDescribeSubmit} noValidate aria-describedby={error ? ids.error : undefined} className="pt-6">
        <BackButton
          onClick={() => setView(view.fromQuestions ? { kind: 'question', index: GUIDED.length - 1 } : { kind: 'home' })}
        />
        <h1 ref={headingRef} tabIndex={-1} className={`${heading} mt-4`}>
          {view.fromQuestions ? 'Anything else to tell us?' : 'Tell us what happened'}
        </h1>
        <p className="mt-3 text-xl text-muted">
          {view.fromQuestions
            ? 'This is optional. You can skip it and see your result.'
            : 'Speak or type what the caller said or sent. Short is fine.'}
        </p>

        {strongSign && <StrongSignAlert announce={announceAlert} onSee={() => void runCheck()} />}

        {/* Voice first: many users find speaking much easier than typing. */}
        {voice.supported && (
          <button
            type="button"
            onClick={voice.toggle}
            disabled={voice.transcribing}
            aria-pressed={voice.listening}
            className={`mt-6 ${bigButton} border-2 disabled:opacity-60 ${
              voice.listening ? 'border-danger bg-danger-soft text-danger' : 'border-primary bg-surface text-primary'
            }`}
          >
            {voice.listening ? 'Stop listening' : 'Speak instead of typing'}
          </button>
        )}
        {voice.listening && (
          <p role="status" className="mt-3 rounded-xl bg-primary-soft px-4 py-3 text-lg font-semibold">
            Listening… Say what the caller told you.
            {voice.interim && <span className="mt-1 block font-normal italic">“{voice.interim}”</span>}
          </p>
        )}
        {voice.transcribing && (
          <p role="status" className="mt-3 rounded-xl bg-primary-soft px-4 py-3 text-lg font-semibold">
            Writing down what you said…
          </p>
        )}
        {voice.error && (
          <p role="alert" className="mt-3 rounded-xl bg-warn-soft px-4 py-3 font-semibold text-warn">
            {voice.error} On a call? You can type or use the guided questions.
            <button type="button" className="block min-h-12 font-semibold underline"
              onClick={() => setView({ kind: 'question', index: 0 })}>
              Use Yes/No questions
            </button>
          </p>
        )}
        {voice.ready && !voice.supported && (
          <p className="mt-4 text-muted">
            Voice typing does not work in this browser. You can use the microphone on your phone keyboard.
          </p>
        )}

        <label htmlFor={ids.text} className="mt-6 block text-lg font-bold">
          What did the caller say?
        </label>
        <textarea
          id={ids.text}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_LENGTH}
          rows={5}
          aria-describedby={ids.help}
          placeholder="For example: They said they are from the police and I must pay a fine."
          className="mt-2 w-full resize-y rounded-2xl border-2 border-line bg-surface p-4 text-lg text-ink placeholder:text-muted focus:border-primary"
        />
        {sharedNotice && (
          <p role="status" className="mt-2 rounded-xl bg-primary-soft px-4 py-3 font-semibold">
            We added the message you shared. Tap “Check this call” when you are ready.
          </p>
        )}
        <p id={ids.help} className="mt-2 font-semibold">
          Never type your OTP, PIN or bank password here.
          {text.length > MAX_LENGTH - 500 && (
            <span className="ml-1 font-normal text-muted">({MAX_LENGTH - text.length} letters left)</span>
          )}
        </p>

        {!text.trim() && !view.fromQuestions && (
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Try a sample call">
            <span className="text-muted">Want to see how it works? Try a sample:</span>
            {EXAMPLES.map((example) => (
              <button
                key={example.id}
                type="button"
                onClick={() => setText(example.text)}
                className="min-h-12 rounded-full border border-line bg-surface px-4"
              >
                {example.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p id={ids.error} role="alert" className="mt-4 text-lg font-bold text-danger">
            {error}
          </p>
        )}

        <button type="submit" className={`mt-6 ${bigButton} bg-primary text-on-primary`}>
          {view.fromQuestions && !text.trim() ? 'See my result' : 'Check this call'}
        </button>
        {!online && (
          <p className="mt-3 text-muted">You are offline. We will check on this phone with our safety rules (no AI).</p>
        )}
      </form>
    );
  }

  if (view.kind === 'paid') {
    return (
      <div className="pt-6">
        <BackButton onClick={() => setView(view.back)} />
        <h1 ref={headingRef} tabIndex={-1} className={`${heading} mt-4 text-danger`}>
          Act now. The first few hours matter most.
        </h1>
        <p className="mt-3 text-xl text-muted">Fast reporting can stop the money. Do these steps in order.</p>
        <ol className="mt-6 space-y-6">
          <PaidStep n={1} title="Call 1930 now">
            <p>Tell them how much you sent, when, and the account or UPI ID you paid.</p>
            <a href="tel:1930" className={`mt-3 ${bigButton} bg-danger text-white`}>
              Call 1930 now
            </a>
          </PaidStep>
          <PaidStep n={2} title="Call your bank">
            <p>Use the number on your bank card or passbook. Ask them to block your account and cards.</p>
          </PaidStep>
          <PaidStep n={3} title="Report it online">
            <p>Keep the transaction ID or a screenshot of the payment.</p>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-3 ${bigButton} border-2 border-line bg-surface text-primary`}
            >
              Report at cybercrime.gov.in
            </a>
          </PaidStep>
          <PaidStep n={4} title="Tell someone you trust">
            <FamilyContact message="I sent money to someone who said they were police or an officer. I think it was a scam. Please call me now. Cyber fraud helpline: 1930." />
          </PaidStep>
        </ol>
        <p className="mt-6 rounded-2xl bg-warn-soft p-4 text-lg">
          <strong>Be careful:</strong> anyone who calls offering to get your money back for a fee is also a scammer.
        </p>
        <button
          type="button"
          onClick={() => setView({ kind: 'question', index: 0 })}
          className="mt-6 min-h-12 text-lg font-semibold text-primary underline"
        >
          Check the call too
        </button>
      </div>
    );
  }

  if (view.kind === 'loading') {
    return (
      <div className="pt-10" role="status" aria-live="polite">
        <h1 ref={headingRef} tabIndex={-1} className={heading}>
          Checking…
        </h1>
        <p className="mt-3 text-xl text-muted">This takes a few seconds.</p>
        <p className="mt-6 rounded-2xl bg-primary-soft p-5 text-lg">
          <strong>If you are still on the call, you can end it now.</strong> You do not need to send money or share any OTP.
        </p>
      </div>
    );
  }

  return (
    <div className="pt-6" aria-live="polite">
      <ResultCard
        ref={resultRef}
        result={view.result}
        onReset={reset}
        onPaid={() => setView({ kind: 'paid', back: view })}
        wroteSomething={Boolean(text.trim())}
      />
    </div>
  );
}

/** Shown as soon as an answer is a strong digital arrest sign, before any server call. */
function StrongSignAlert({ announce, onSee }: { announce: boolean; onSee: () => void }) {
  return (
    // An alert the first time only; on later questions it stays visible without being re-announced.
    <div role={announce ? 'alert' : undefined} className="mt-6 rounded-2xl border-2 border-danger bg-danger-soft p-5">
      <p className="text-2xl font-bold text-danger">This is likely a scam. You can end the call now.</p>
      <p className="mt-2 text-lg">Real police never arrest anyone or ask for money on a phone or video call.</p>
      <button type="button" onClick={onSee} className={`mt-4 ${bigButton} bg-danger text-white`}>
        See what to do now
      </button>
    </div>
  );
}

function PaidStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft font-bold text-danger">
        {n}
      </span>
      <div className="min-w-0 flex-1 text-lg">
        <h2 className="text-xl font-bold">{title}</h2>
        <div className="mt-1">{children}</div>
      </div>
    </li>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-12 items-center gap-2 text-lg font-bold text-primary">
      <span aria-hidden="true">‹</span> Back
    </button>
  );
}

function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-7 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
