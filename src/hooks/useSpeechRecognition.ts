'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Minimal typings for the Web Speech API, which is not in TypeScript's DOM lib.
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike {
  error?: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Plain-English help for each speech error, so the user knows what to do next. */
export function speechErrorMessage(code: string | undefined): string | null {
  switch (code) {
    case 'aborted':
      return null; // The user stopped it.
    case 'not-allowed':
    case 'service-not-allowed':
      return 'The microphone is blocked. Allow the microphone for this website in your browser settings, or type instead.';
    case 'no-speech':
      return 'We did not hear anything. Tap “Speak” and talk close to the phone.';
    case 'audio-capture':
      return 'No microphone was found. Please type instead.';
    case 'network':
      return 'Voice typing needs the internet. Please type instead.';
    default:
      return 'Voice typing stopped. Tap “Speak” to try again, or type instead.';
  }
}

/**
 * Voice input through the browser's speech recognition (Indian English).
 * `interim` holds the words heard so far, so the user sees that it is working.
 * `ready` turns true once feature detection has run; `supported` says if voice works here.
 */
export function useSpeechRecognition(onText: (text: string) => void) {
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  useEffect(() => {
    const Ctor = getRecognitionCtor();
    // Feature detection must run after hydration, so these state updates are intentional.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let added = '';
      let pending = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) added += result[0].transcript;
        else pending += result[0].transcript;
      }
      setInterim(pending);
      if (added) onTextRef.current(added);
    };
    recognition.onend = () => {
      setListening(false);
      setInterim('');
    };
    recognition.onerror = (event) => {
      setListening(false);
      setInterim('');
      setError(speechErrorMessage(event?.error));
    };
    recognitionRef.current = recognition;
    setSupported(true);
    return () => recognition.stop();
  }, []);

  const toggle = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    if (listening) {
      recognition.stop();
      return;
    }
    setError(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setError(speechErrorMessage(undefined));
    }
  }, [listening]);

  return { ready, supported, listening, interim, error, toggle };
}
