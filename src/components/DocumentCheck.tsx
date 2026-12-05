'use client';

import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { DOCUMENT_TYPES, MAX_DOCUMENT_BYTES, PDF_TYPE } from '@/lib/document-formats';
import type { DocumentResult } from '@/lib/document';

const MAX_SIDE = 1600;
const WAIT_MS = 25_000;

const VERDICT_TEXT: Record<DocumentResult['verdict'], { title: string; box: string; text: string }> = {
  SCAM: { title: 'This document shows strong scam warning signs.', box: 'bg-danger-soft border-danger', text: 'text-danger' },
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

async function prepareUpload(file: File, mimeType: string) {
  if (mimeType !== PDF_TYPE) {
    try {
      const image = await shrink(file);
      if (image) return { image, mimeType: 'image/jpeg' };
    } catch {
      // Some browsers can upload a supported image even when their decoder cannot open it.
    }
  }
  if (!DOCUMENT_TYPES.includes(mimeType)) throw new Error('Please choose a PDF or take a screenshot.');
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error('Choose a file under 4 MiB or take a screenshot.');
  const image = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('This file could not be opened. Please choose it again.'));
    reader.readAsDataURL(file);
  });
  return { image, mimeType };
}

/** "Got a warrant or ID card on WhatsApp?": upload a photo and Gemini checks it for forgery. */
export function DocumentCheck({ onGuidedCheck }: { onGuidedCheck: () => void }) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [preview, setPreview] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const ids = { title: useId(), input: useId(), instructions: useId(), resultTitle: useId() };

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
    setPreview(null);
    // Some mobile file pickers return an empty or generic MIME type for downloaded PDFs.
    const unspecifiedType = !file.type || file.type === 'application/octet-stream';
    const mimeType = unspecifiedType && /\.pdf$/i.test(file.name) ? PDF_TYPE : file.type;
    if (mimeType !== PDF_TYPE && !mimeType.startsWith('image/')) {
      setStatus({ kind: 'error', message: 'Please choose a photo or PDF.' });
      return;
    }
    setPreview(mimeType === PDF_TYPE ? null : URL.createObjectURL(file));
    setStatus({ kind: 'loading' });
    try {
      let upload;
      try {
        upload = await prepareUpload(file, mimeType);
      } catch (error) {
        setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Please choose the file again.' });
        return;
      }
      const response = await fetch('/api/check-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(upload),
        signal: AbortSignal.timeout(WAIT_MS),
      });
      const data = (await response.json().catch(() => null)) as (DocumentResult & { error?: string }) | null;
      if (!response.ok || !data || data.error) {
        setStatus({ kind: 'error', message: data?.error || 'We could not check this file. Please try again.' });
        return;
      }
      setStatus({ kind: 'done', result: data });
    } catch {
      setStatus({
        kind: 'error',
        message: 'We could not read this file. You can still use the Yes/No questions to check what the caller asked you to do.',
      });
    }
  }

  function reset() {
    setStatus({ kind: 'idle' });
    setPreview(null);
    inputRef.current?.focus();
  }

  const assessment = status.kind === 'done' && status.result.source !== 'rules'
    ? VERDICT_TEXT[status.result.verdict]
    : { title: 'We could not assess this file.', box: 'bg-surface-soft border-line', text: 'text-ink' };

  return (
    <section aria-labelledby={ids.title} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id={ids.title} className="text-2xl font-bold text-ink">
        Got a warrant or ID card on WhatsApp?
      </h2>
      <p id={ids.instructions} className="mt-2 text-lg text-muted">
        Scammers send fake arrest warrants, police ID cards and notices. Choose a photo, screenshot or PDF to check for warning signs.
        CallCheck does not save the file. PDFs can be up to 4 MiB.
      </p>

      <label
        htmlFor={ids.input}
        className="mt-4 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 text-xl font-bold text-on-primary focus-within:outline focus-within:outline-2 focus-within:outline-offset-2"
      >
        <span aria-hidden="true">📷</span> {status.kind === 'idle' ? 'Check a photo or PDF' : 'Check another file'}
        <input
          ref={inputRef}
          id={ids.input}
          type="file"
          accept="image/*,application/pdf,.pdf"
          aria-describedby={ids.instructions}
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
        {status.kind === 'loading' && <p className="text-lg font-semibold text-ink">Checking the file…</p>}

        {status.kind === 'error' && (
          <div ref={resultRef} tabIndex={-1} role="alert" className="rounded-xl bg-warn-soft p-4 text-lg text-ink outline-none">
            {status.message}
          </div>
        )}

        {status.kind === 'done' && (
          <div
            ref={resultRef}
            tabIndex={-1}
            role="region"
            aria-labelledby={ids.resultTitle}
            className={`rounded-xl border-2 p-4 outline-none ${assessment.box}`}
          >
            <h3 id={ids.resultTitle} className={`text-2xl font-extrabold ${assessment.text}`}>
              {assessment.title}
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
              {status.result.source === 'rules'
                ? 'General safety guidance. The file contents could not be checked.'
                : 'Checked by Google Gemini and CallCheck safety rules.'}
            </p>
          </div>
        )}
        {(status.kind === 'error' || (status.kind === 'done' && status.result.source === 'rules')) && (
          <button type="button" className="mt-3 min-h-14 w-full rounded-xl bg-primary px-5 text-lg font-bold text-on-primary" onClick={onGuidedCheck}>
            Check the call with Yes/No questions
          </button>
        )}
      </div>
    </section>
  );
}
