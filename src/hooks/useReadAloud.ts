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
  // Bumped by every stop() or new speak(), so a late reply or timer from an older request does nothing.
  const requestRef = useRef(0);
  const fetchAbortRef = useRef<AbortController | null>(null);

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


  const stop = useCallback(() => {
    requestRef.current += 1;
    fetchAbortRef.current?.abort();
    fetchAbortRef.current = null;
    utteranceRef.current = null;
    audioRef.current?.pause();
    audioRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  // Leaving the screen (unmount) cancels any pending or playing read-aloud, like Stop.
  useEffect(() => () => stop(), [stop]);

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
    window.setTimeout(() => {
      if (utteranceRef.current === utterance) synth.speak(utterance);
    }, 100);
    window.setTimeout(() => {
      // Stopped, or a newer request took over: leave the speech alone.
      if (utteranceRef.current !== utterance) return;
      if (!started) {
        synth.cancel();
        unavailable();
      }
    }, 2500);
  }, []);

  const speak = useCallback(
    async (message: string, lang: ReadLang = 'en-IN') => {
      stop();
      const request = requestRef.current;
      setSpeakError(null);
      setSpeaking(true);
      const voice = lang === 'hi-IN' ? hindiVoice : null;
      // Stop() or a screen change aborts this request, so audio never plays late.
      const controller = new AbortController();
      fetchAbortRef.current = controller;
      try {
        const response = await fetch('/api/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: message.slice(0, 1500), lang }),
          // AbortSignal.any is missing on older phones; the Stop abort still works there.
          signal: typeof AbortSignal.any === 'function' ? AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]) : controller.signal,
        });
        if (!response.ok) throw new Error(String(response.status));
        const blob = await response.blob();
        // The user pressed Stop or moved on while we waited: do not start playing now.
        if (request !== requestRef.current) return;
        const url = URL.createObjectURL(blob);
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
        try {
          await audio.play();
        } catch (playError) {
          URL.revokeObjectURL(url);
          throw playError;
        }
      } catch {
        if (request !== requestRef.current) return;
        audioRef.current = null;
        speakWithBrowser(message, lang, voice);
      }
    },
    [hindiVoice, speakWithBrowser, stop],
  );

  return { speak, stop, speaking, speakError };
}
