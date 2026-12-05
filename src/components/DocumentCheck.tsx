'use client';

import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import type { DocumentResult } from '@/lib/document';

const MAX_SIDE = 1600;
const WAIT_MS = 25_000;

const VERDICT_TEXT: Record<DocumentResult['verdict'], { title: string; box: string; text: string }> = {
  SCAM: { title: 'This is a fake. It is a scam.', box: 'bg-danger-soft border-danger', text: 'text-danger' },
  SUSPICIOUS: { title: 'Be careful. This looks suspicious.', box: 'bg-warn-soft border-warn', text: 'text-ink' },
  LOW_RISK: { title: 'We found no clear scam signs.', box: 'bg-ok-soft border-ok', text: 'text-ink' },
};

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'done'; result: DocumentResult };

/** Shrinks the photo in the browser so it uploads fast on a slow phone connection. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
}

/** "Got a warrant or ID card on WhatsApp?": upload a photo and Gemini checks it for forgery. */
export function DocumentCheck() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [preview, setPreview] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const ids = { title: useId(), input: useId() };

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (status.kind === 'done' || status.kind === 'error') resultRef.current?.focus();
  }, [status.kind]);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatus({ kind: 'error', message: 'Please choose a photo or screenshot.' });
      return;
    }
    setPreview(URL.createObjectURL(file));
    setStatus({ kind: 'loading' });
    try {
      const image = await shrink(file);
      const response = await fetch('/api/check-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, mimeType: 'image/jpeg' }),
        signal: AbortSignal.timeout(WAIT_MS),
      });
      const data = (await response.json().catch(() => null)) as (DocumentResult & { error?: string }) | null;
      if (!response.ok || !data || data.error) {
        setStatus({ kind: 'error', message: data?.error || 'We could not check this photo. Please try again.' });
        return;
      }
      setStatus({ kind: 'done', result: data });
    } catch {
      setStatus({
        kind: 'error',
        message: 'We could not check this photo right now. Police never send warrants on WhatsApp. If in doubt, call 1930.',
      });
    }
  }

  function reset() {
    setStatus({ kind: 'idle' });
    setPreview(null);
    inputRef.current?.focus();
  }

  return (
    <section aria-labelledby={ids.title} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id={ids.title} className="text-2xl font-bold text-ink">
        Got a warrant or ID card on WhatsApp?
      </h2>
      <p className="mt-2 text-lg text-muted">
        Scammers send fake arrest warrants, police ID cards and notices. Take a photo or screenshot and we will check it.
        The photo is not stored.
      </p>

      <label
        htmlFor={ids.input}
        className="mt-4 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-xl font-bold text-on-primary focus-within:outline focus-within:outline-2 focus-within:outline-offset-2"
      >
        <span aria-hidden="true">📷</span> {status.kind === 'idle' ? 'Check a photo' : 'Check another photo'}
        <input
          ref={inputRef}
          id={ids.input}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={onFile}
          disabled={status.kind === 'loading'}
        />
      </label>

      {preview && (
        // A local blob preview of the user's own photo; next/image cannot optimise blob URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="The photo you chose" className="mt-4 max-h-56 rounded-xl border border-line object-contain" />
      )}

      <div aria-live="polite" className="mt-4">
        {status.kind === 'loading' && <p className="text-lg font-semibold text-ink">Checking the photo…</p>}

        {status.kind === 'error' && (
          <div ref={resultRef} tabIndex={-1} role="alert" className="rounded-xl bg-warn-soft p-4 text-lg text-ink outline-none">
            {status.message}
          </div>
        )}

        {status.kind === 'done' && (
          <div
            ref={resultRef}
            tabIndex={-1}
            className={`rounded-xl border-2 p-4 outline-none ${VERDICT_TEXT[status.result.verdict].box}`}
          >
            <h3 className={`text-2xl font-extrabold ${VERDICT_TEXT[status.result.verdict].text}`}>
              {VERDICT_TEXT[status.result.verdict].title}
            </h3>
            {status.result.documentType && <p className="mt-1 text-base text-muted">{status.result.documentType}</p>}
            <p className="mt-2 text-lg text-ink">{status.result.summary}</p>

            {status.result.redFlags.length > 0 && (
              <>
                <h4 className="mt-4 text-lg font-bold text-ink">What looks fake</h4>
                <ul className="mt-2 list-disc space-y-2 pl-6 text-lg text-ink">
                  {status.result.redFlags.map((flag, i) => (
                    <li key={`${i}-${flag.label}`}>
                      <strong>{flag.label}.</strong> {flag.quote && <q className="italic">{flag.quote}</q>} {flag.why}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <h4 className="mt-4 text-lg font-bold text-ink">What to do now</h4>
            <ol className="mt-2 list-decimal space-y-2 pl-6 text-lg text-ink">
              {status.result.whatToDoNow.map((step, i) => (
                <li key={`${i}-${step}`}>{step}</li>
              ))}
            </ol>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <a
                href="tel:1930"
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-danger px-5 text-lg font-bold text-on-primary"
              >
                Call 1930
              </a>
              <button
                type="button"
                onClick={reset}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-line bg-surface px-5 text-lg font-semibold text-ink"
              >
                Clear
              </button>
            </div>
            <p className="mt-3 text-sm text-muted">
              Checked by {status.result.source === 'rules' ? 'safety rules only' : 'Google Gemini and safety rules'}.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
