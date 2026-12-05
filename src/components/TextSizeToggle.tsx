'use client';

import { useEffect, useState } from 'react';

const STORAGE_KEY = 'callcheck-text-xl';

/** Lets older readers enlarge all text. The choice is remembered on this device. */
export function TextSizeToggle() {
  const [large, setLarge] = useState(false);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      // Storage can be blocked (private mode); the default size still works.
    }
    // Reading device storage must run after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLarge(saved);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('text-xl', large);
  }, [large]);

  function toggle() {
    const next = !large;
    setLarge(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore: the setting just will not be remembered.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={large}
      className="inline-flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border-2 border-line bg-surface px-3 font-bold hover:border-muted sm:px-4"
    >
      {/* Spelled out on every screen size: "A+" alone means nothing to many older users. */}
      <span aria-hidden="true">{large ? 'A−' : 'A+'}</span>
      {/* Short visible label so it fits beside the logo on small phones; the full name is read out. */}
      <span>
        <span className="sr-only">Bigger </span>Text
      </span>
    </button>
  );
}
