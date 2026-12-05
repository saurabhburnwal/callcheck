'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type ReadLang = 'en-IN' | 'hi-IN';

/**
 * Reads text aloud. Google Cloud Text-to-Speech (/api/speak) first, because it works on
 * every device; the browser's own voice is the fallback. Also finds a Hindi browser voice.
 */
export function useReadAloud() {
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

  const stop = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  /** Fallback: the browser's own voice. Many Linux desktops have none, so detect silence. */
  const speakWithBrowser = useCallback((message: string, lang: ReadLang, voice: SpeechSynthesisVoice | null) => {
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
  }, []);

  const speak = useCallback(
    async (message: string, lang: ReadLang = 'en-IN') => {
      stop();
      setSpeakError(null);
      setSpeaking(true);
      const voice = lang === 'hi-IN' ? hindiVoice : null;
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
    },
    [hindiVoice, speakWithBrowser, stop],
  );

  return { speak, stop, speaking, speakError };
}
