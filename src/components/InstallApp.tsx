'use client';

import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Registers the service worker (offline support) and shows a one-tap
 * "Add to home screen" button on phones that support installing the app.
 */
export function InstallApp() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
        // The app still works online without the service worker.
      });
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!installEvent) return null;

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }

  return (
    <section
      aria-label="Install CallCheck"
      className="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-brand bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p>
        <strong>Keep CallCheck on your phone.</strong> Open it in one tap next time someone calls. Works without internet.
      </p>
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-brand px-5 font-bold text-bg"
      >
        Add to home screen
      </button>
    </section>
  );
}
