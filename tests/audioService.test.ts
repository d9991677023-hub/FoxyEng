import { describe, expect, it, vi } from 'vitest';
import {
  selectPreferredEnglishVoice,
  WebSpeechAudioProvider,
  type SpeechSynthesisLike,
} from '../src/core/audio/webSpeechProvider';

function makeVoice(
  name: string,
  lang: string,
  options: { localService?: boolean; default?: boolean } = {}
): SpeechSynthesisVoice {
  return {
    name,
    lang,
    voiceURI: `${name}-${lang}`,
    localService: options.localService ?? false,
    default: options.default ?? false,
  };
}

function makeMockSynth(initialVoices: SpeechSynthesisVoice[]) {
  const calls: string[] = [];
  const spoken: SpeechSynthesisUtterance[] = [];
  let currentVoices = initialVoices;

  const synth: SpeechSynthesisLike = {
    getVoices: vi.fn(() => currentVoices),
    cancel: vi.fn(() => {
      calls.push('cancel');
    }),
    speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
      calls.push('speak');
      spoken.push(utterance);
    }),
    onvoiceschanged: null,
  };

  return {
    synth,
    calls,
    spoken,
    setVoices(next: SpeechSynthesisVoice[]) {
      currentVoices = next;
      synth.onvoiceschanged?.call(synth as unknown as SpeechSynthesis, new Event('voiceschanged'));
    },
  };
}

function makeMockUtterance(text: string): SpeechSynthesisUtterance {
  return {
    text,
    lang: '',
    rate: 1,
    pitch: 1,
    voice: null,
  } as unknown as SpeechSynthesisUtterance;
}

describe('audioService & WebSpeechAudioProvider', () => {
  it('selects preferred en-US and en-GB English voices and ignores ru-RU voices', () => {
    const voices = [
      makeVoice('Milena', 'ru-RU', { localService: true, default: true }),
      makeVoice('Compact EN', 'en-US', { localService: false }),
      makeVoice('Samantha', 'en-US', { localService: true }),
      makeVoice('Daniel', 'en-GB', { localService: true }),
    ];

    expect(selectPreferredEnglishVoice(voices, 'en-US')?.name).toBe('Samantha');
    expect(selectPreferredEnglishVoice(voices, 'en-GB')?.name).toBe('Daniel');

    const onlyRussian = [makeVoice('Milena', 'ru-RU', { localService: true, default: true })];
    expect(selectPreferredEnglishVoice(onlyRussian, 'en-US')).toBeNull();
  });

  it('subscribes to onvoiceschanged, calls cancel() before speak(), and applies accent/rate', () => {
    const mock = makeMockSynth([]);
    const provider = new WebSpeechAudioProvider(mock.synth, makeMockUtterance);

    expect(provider.isSupported()).toBe(true);
    expect(typeof mock.synth.onvoiceschanged).toBe('function');

    // Simulate lazy voice loading on iOS Safari
    mock.setVoices([
      makeVoice('Milena', 'ru-RU', { localService: true, default: true }),
      makeVoice('Daniel', 'en-GB', { localService: true }),
      makeVoice('Samantha', 'en-US', { localService: true }),
    ]);

    const ok = provider.speak('I have already written this email.', {
      accent: 'en-GB',
      rate: 0.85,
    });

    expect(ok).toBe(true);
    expect(mock.calls).toEqual(['cancel', 'speak']);
    expect(mock.spoken[0]?.voice?.name).toBe('Daniel');
    expect(mock.spoken[0]?.lang).toBe('en-GB');
    expect(mock.spoken[0]?.rate).toBe(0.85);
    expect(provider.getAvailableVoices().map((v) => v.name)).toEqual(['Daniel', 'Samantha']);
  });

  it('degrades safely when Web Speech API is unavailable', () => {
    const provider = new WebSpeechAudioProvider(null, () => null);
    expect(provider.isSupported()).toBe(false);
    expect(provider.getAvailableVoices()).toEqual([]);
    expect(provider.speak('Hello')).toBe(false);
    expect(() => provider.stop()).not.toThrow();
  });
});
