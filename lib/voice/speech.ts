"use client";

/**
 * Shared Browser Audio Unlock & Speech Synthesis Utilities
 *
 * Ensures AudioContext is created/resumed synchronously inside a user gesture
 * and provides clean markdown-stripped speech synthesis for JARVIS and Chat.
 */

export function createUnlockedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtxClass) return null;
  try {
    const ctx = new AudioCtxClass();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    // Play a 1-sample silent buffer to unlock iOS/Safari/Chrome audio hardware immediately
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    return ctx;
  } catch {
    return null;
  }
}

export function cleanTextForSpeech(raw: string): string {
  return String(raw || "")
    .replace(/```[\s\S]*?```/g, " Code snippet omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[(?:S|W)\d+\]/g, "")
    .replace(/#{1,6}\s*/g, "")
    .replace(/[*_~>]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function pickPreferredVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;
  const english = voices.filter((v) => /^en/i.test(v.lang));
  const pool = english.length > 0 ? english : voices;
  const preferred =
    pool.find((v) => /natural|neural|google|samantha|daniel|aria|jenny|zira/i.test(v.name)) ||
    pool.find((v) => v.default) ||
    pool[0];
  return preferred || null;
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {}
}

export function speakText(
  rawText: string,
  {
    rate = 1.02,
    onStart,
    onEnd,
    onError,
  }: {
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  } = {}
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }
  const clean = cleanTextForSpeech(rawText);
  if (!clean) return false;

  try {
    window.speechSynthesis.cancel();
    // Chrome quirk: resume if paused before speaking
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const utt = new SpeechSynthesisUtterance(clean);
    utt.rate = rate;
    utt.pitch = 1.0;
    utt.volume = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const chosen = pickPreferredVoice(voices);
    if (chosen) utt.voice = chosen;

    utt.onstart = () => onStart?.();
    utt.onend = () => onEnd?.();
    utt.onerror = () => onError?.();

    window.speechSynthesis.speak(utt);
    return true;
  } catch {
    onError?.();
    return false;
  }
}
