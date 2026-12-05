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

function canRecord(): boolean {
  return typeof window !== 'undefined' && 'MediaRecorder' in window && Boolean(navigator.mediaDevices?.getUserMedia);
}

/**
 * Browser speech errors that mean "the browser's speech service does not work here"
 * (for example Chromium, Brave or Linux builds without Google's speech service).
 * For these we switch to recording audio and transcribing it on our server.
 */
const SERVICE_ERRORS = new Set(['network', 'service-not-allowed', 'language-not-supported']);

/** Plain-English help for each speech error, so the user knows what to do next. */
export function speechErrorMessage(code: string | undefined): string | null {
  switch (code) {
    case 'aborted':
      return null; // The user stopped it.
    case 'not-allowed':
      return 'The microphone is blocked. Allow the microphone for this website in your browser settings, or type instead.';
    case 'no-speech':
      return 'We did not hear anything. Tap “Speak” and talk close to the phone.';
    case 'audio-capture':
      return 'No microphone was found. Please type instead.';
    case 'network':
    case 'service-not-allowed':
    case 'language-not-supported':
      return 'Voice typing does not work in this browser. Use the 🎤 on your phone keyboard, or type.';
    default:
      return 'Voice typing stopped. Tap “Speak” to try again, or type instead.';
  }
}

const MAX_RECORDING_MS = 60_000;

/**
 * Voice input (Indian English). Uses the browser's live speech recognition when it works.
 * If it is missing or its service fails, records audio and sends it to /api/transcribe
 * (Gemini), so voice typing works in every browser with a microphone.
 *
 * `interim` holds the words heard so far; `transcribing` is true while the server writes down a recording.
 */
export function useSpeechRecognition(onText: (text: string) => void) {
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const useServerRef = useRef(false);
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  /** Records from the microphone until stopped (or 60s), then transcribes on the server. */
  const startRecording = useCallback(async () => {
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setListening(false);
      setError(speechErrorMessage('not-allowed'));
      return;
    }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const timer = window.setTimeout(() => recorder.state === 'recording' && recorder.stop(), MAX_RECORDING_MS);

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = async () => {
      window.clearTimeout(timer);
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      setListening(false);
      const audio = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      if (audio.size === 0) {
        setError(speechErrorMessage('no-speech'));
        return;
      }
      setTranscribing(true);
      try {
        const response = await fetch('/api/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': audio.type },
          body: audio,
          signal: AbortSignal.timeout(25_000),
        });
        const data = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
        if (!response.ok) setError(data.error ?? speechErrorMessage(undefined));
        else if (data.text) onTextRef.current(data.text);
        else setError(speechErrorMessage('no-speech'));
      } catch {
        setError('Voice typing is not available right now. Please type instead.');
      } finally {
        setTranscribing(false);
      }
    };

    recorderRef.current = recorder;
    recorder.start();
    setListening(true);
  }, []);

  useEffect(() => {
    const Ctor = getRecognitionCtor();
    const recordable = canRecord();
    // Feature detection must run after hydration, so these state updates are intentional.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    setSupported(Boolean(Ctor) || recordable);
    if (!Ctor) {
      useServerRef.current = true;
      return;
    }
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
      if (!recorderRef.current) setListening(false);
      setInterim('');
    };
    recognition.onerror = (event) => {
      setInterim('');
      if (event?.error && SERVICE_ERRORS.has(event.error) && recordable) {
        // The browser's speech service is not available: record and transcribe on our server instead.
        useServerRef.current = true;
        void startRecording();
        return;
      }
      setListening(false);
      setError(speechErrorMessage(event?.error));
    };
    recognitionRef.current = recognition;
    return () => recognition.stop();
  }, [startRecording]);

  const toggle = useCallback(() => {
    if (listening) {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      else recognitionRef.current?.stop();
      return;
    }
    setError(null);
    if (useServerRef.current || !recognitionRef.current) {
      void startRecording();
      return;
    }
    try {
      recognitionRef.current.start();
      setListening(true);
    } catch {
      setListening(false);
      setError(speechErrorMessage(undefined));
    }
  }, [listening, startRecording]);

  return { ready, supported, listening, transcribing, interim, error, toggle };
}
