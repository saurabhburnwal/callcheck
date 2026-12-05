'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  FAMILY_STORAGE_KEY,
  callLink,
  loadFamilyContact,
  normalizeIndianMobile,
  whatsAppLink,
  type FamilyContact as Contact,
} from '@/lib/family';

const buttonBase = 'inline-flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 px-4 py-2 text-center text-lg font-bold';

/**
 * One-tap "call / message my family". The number is saved only on this phone.
 * Without a saved number, WhatsApp opens so the user can pick a person.
 */
export function FamilyContact({ message }: { message: string }) {
  const [contact, setContact] = useState<Contact | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const ids = { name: useId(), phone: useId(), error: useId() };

  useEffect(() => {
    // Reading device storage must run after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setContact(loadFamilyContact(window.localStorage));
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = normalizeIndianMobile(phone);
    if (!clean) {
      setError('Please enter a 10-digit mobile number, like 98765 43210.');
      return;
    }
    const next = { name: name.trim().slice(0, 40), phone: clean };
    try {
      window.localStorage.setItem(FAMILY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: still use the number for now.
    }
    setContact(next);
    setEditing(false);
    setError('');
  }

  function startEditing() {
    setName(contact?.name ?? '');
    setPhone(contact?.phone ?? '');
    setError('');
    setEditing(true);
  }

  const who = contact?.name || 'my family';

  if (editing) {
    return (
      <form onSubmit={save} noValidate className="rounded-xl border-2 border-ink bg-surface-soft p-4 sm:col-span-2">
        <p className="text-lg font-bold">Save a family member&apos;s number</p>
        <p className="text-muted">It is saved only on this phone. Next time you can call them with one tap.</p>
        <label htmlFor={ids.name} className="mt-3 block font-semibold">
          Their name (optional)
        </label>
        <input
          id={ids.name}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          autoComplete="off"
          placeholder="Example: Rahul (son)"
          className="mt-1 min-h-12 w-full rounded-xl border-2 border-line bg-surface px-3"
        />
        <label htmlFor={ids.phone} className="mt-3 block font-semibold">
          Their mobile number
        </label>
        <input
          id={ids.phone}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? ids.error : undefined}
          placeholder="98765 43210"
          className="mt-1 min-h-12 w-full rounded-xl border-2 border-line bg-surface px-3 text-lg"
        />
        {error && (
          <p id={ids.error} role="alert" className="mt-2 font-bold text-danger">
            {error}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="submit" className={`${buttonBase} border-primary bg-primary text-on-primary`}>
            Save number
          </button>
          <button type="button" onClick={() => setEditing(false)} className={`${buttonBase} border-line`}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  if (contact) {
    return (
      <>
        <a href={callLink(contact)} className={`${buttonBase} border-ink bg-surface`}>
          <span aria-hidden="true">📞</span> Call {who}
        </a>
        <div className="flex flex-col gap-1">
          <a href={whatsAppLink(contact, message)} target="_blank" rel="noopener noreferrer" className={`${buttonBase} border-ink`}>
            <span aria-hidden="true">💬</span> WhatsApp {who}
          </a>
          <button type="button" onClick={startEditing} className="self-start text-sm text-muted underline">
            Change number
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <a href={whatsAppLink(null, message)} target="_blank" rel="noopener noreferrer" className={`${buttonBase} border-ink`}>
        <span aria-hidden="true">💬</span> Tell my family on WhatsApp
      </a>
      <button type="button" onClick={startEditing} className="self-start py-1 text-left font-semibold text-primary underline">
        Save a family number for one-tap calling
      </button>
    </div>
  );
}
