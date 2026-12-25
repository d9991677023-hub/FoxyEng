import type { AudioAccent, AudioProvider, AudioSpeakOptions, AudioVoiceInfo } from './types';

export interface SpeechSynthesisLike {
  getVoices(): SpeechSynthesisVoice[];
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
  onvoiceschanged: ((this: SpeechSynthesis, ev: Event) => unknown) | null;
}

export interface SpeechUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  voice: SpeechSynthesisVoice | null;
}

const PREFERRED_VOICE_NAMES: Readonly<Record<AudioAccent, readonly string[]>> = {
  'en-US': [
    'samantha',
    'google us english',
    'alex',
    'ava',
    'allison',
    'aaron',
    'nicky',
    'karen',
  ],
  'en-GB': [
    'daniel',
    'serena',
    'google uk english female',
    'google uk english male',
    'kate',
    'martha',
    'oliver',
    'arthur',
  ],
};

function normalizeLangTag(lang: string): string {
  return lang.replace(/_/g, '-').toLowerCase();
}

function isEnglishLang(lang: string): boolean {
  const norm = normalizeLangTag(lang);
  return norm === 'en' || norm.startsWith('en-');
}

function scoreEnglishVoice(voice: SpeechSynthesisVoice, accent: AudioAccent): number {
  const normLang = normalizeLangTag(voice.lang);
  const normAccent = normalizeLangTag(accent);
  const normName = voice.name.toLowerCase();

  if (!isEnglishLang(normLang)) {
    return -1;
  }

  let score = 0;

  if (normLang === normAccent) {
    score += 100;
  } else if (normLang.startsWith(`${normAccent}-`)) {
    score += 80;
  } else {
    score += 20;
  }

  const preferredNames = PREFERRED_VOICE_NAMES[accent];
  const preferredIdx = preferredNames.findIndex((name) => normName.includes(name));
  if (preferredIdx !== -1) {
    score += 50 - preferredIdx;
  }

  if (normName.includes('enhanced') || normName.includes('premium') || normName.includes('natural')) {
    score += 25;
  }

  if (voice.localService) {
    score += 15;
  }

  if (voice.default) {
    score += 5;
  }

  return score;
}

/**
 * Выбирает лучший английский голос с приоритетом нужной локали и enhanced/локальных голосов.
 * Гарантирует, что не-английские голоса (например, ru-RU) никогда не выбираются.
 */
export function selectPreferredEnglishVoice(
  voices: readonly SpeechSynthesisVoice[],
  accent: AudioAccent = 'en-US'
): SpeechSynthesisVoice | null {
  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const score = scoreEnglishVoice(voice, accent);
    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice;
}

function getDefaultSynthesis(): SpeechSynthesisLike | null {
  if (typeof window === 'undefined') return null;
  if (!('speechSynthesis' in window) || !window.speechSynthesis) return null;
  return window.speechSynthesis;
}

function defaultCreateUtterance(text: string): SpeechSynthesisUtterance | null {
  if (typeof window === 'undefined' || typeof window.SpeechSynthesisUtterance === 'undefined') {
    return null;
  }
  return new window.SpeechSynthesisUtterance(text);
}

export class WebSpeechAudioProvider implements AudioProvider {
  private readonly synth: SpeechSynthesisLike | null;
  private readonly createUtterance: (text: string) => SpeechSynthesisUtterance | null;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private listenerAttached = false;

  constructor(
    synth: SpeechSynthesisLike | null = getDefaultSynthesis(),
    createUtterance: (text: string) => SpeechSynthesisUtterance | null = defaultCreateUtterance
  ) {
    this.synth = synth;
    this.createUtterance = createUtterance;
    this.initVoiceCache();
  }

  private initVoiceCache(): void {
    if (!this.synth) return;
    this.refreshVoices();
    if (!this.listenerAttached) {
      this.listenerAttached = true;
      this.synth.onvoiceschanged = () => {
        this.refreshVoices();
      };
    }
  }

  private refreshVoices(): SpeechSynthesisVoice[] {
    if (!this.synth) return [];
    try {
      const voices = this.synth.getVoices();
      if (voices.length > 0) {
        this.cachedVoices = voices;
      }
      return this.cachedVoices;
    } catch {
      return this.cachedVoices;
    }
  }

  isSupported(): boolean {
    return this.synth !== null && typeof this.synth.speak === 'function';
  }

  getAvailableVoices(): AudioVoiceInfo[] {
    const voices = this.cachedVoices.length > 0 ? this.cachedVoices : this.refreshVoices();
    return voices
      .filter((v) => isEnglishLang(v.lang))
      .map((v) => ({
        name: v.name,
        lang: v.lang,
        localService: Boolean(v.localService),
        default: Boolean(v.default),
      }));
  }

  /**
   * Синхронно очищает очередь и запускает произношение фразы без await.
   */
  speak(text: string, options: AudioSpeakOptions = {}): boolean {
    const cleaned = text.trim();
    if (!cleaned || !this.synth) {
      return false;
    }

    const utterance = this.createUtterance(cleaned);
    if (!utterance) {
      return false;
    }

    const accent: AudioAccent = options.accent ?? 'en-US';
    const rate = options.rate ?? 1.0;
    const voices = this.cachedVoices.length > 0 ? this.cachedVoices : this.refreshVoices();
    const selectedVoice = selectPreferredEnglishVoice(voices, accent);

    utterance.lang = accent;
    utterance.rate = rate;
    utterance.pitch = options.pitch ?? 1.0;
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    try {
      // Защита от зависания очереди speechSynthesis в iOS Safari
      this.synth.cancel();
      this.synth.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    if (!this.synth) return;
    try {
      this.synth.cancel();
    } catch {
      // Безопасная деградация
    }
  }
}
