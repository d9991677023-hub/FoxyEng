import { describe, expect, it, vi } from 'vitest';
import { HybridAudioProvider } from '../src/core/audio/audioService';
import {
  StaticAudioProvider,
  type AudioElementLike,
} from '../src/core/audio/staticAudioProvider';
import type { AudioProvider } from '../src/core/audio/types';

function makeSpeechFallback(): AudioProvider & { calls: Array<{ text: string; accent?: string }> } {
  const calls: Array<{ text: string; accent?: string }> = [];
  return {
    calls,
    isSupported: () => true,
    getAvailableVoices: () => [],
    speak: (text, options) => {
      calls.push({ text, accent: options?.accent });
      return true;
    },
    stop: vi.fn(),
  };
}

describe('HybridAudioProvider (MP3 static + Web Speech fallback)', () => {
  it('plays static MP3 with BASE_URL and playbackRate when key exists in manifest', () => {
    const created: AudioElementLike[] = [];
    const playSpy = vi.fn(() => Promise.resolve());
    const staticProvider = new StaticAudioProvider({
      baseUrl: '/FoxyEng/',
      manifest: {
        version: 1,
        generatedAt: '2026-12-25T09:00:00.000Z',
        accents: {
          'en-US': ['drill-d-cloze-01'],
          'en-GB': [],
        },
      },
      createAudio: (src) => {
        const el: AudioElementLike = {
          src,
          playbackRate: 1,
          currentTime: 0,
          play: playSpy,
          pause: vi.fn(),
          onerror: null,
        };
        created.push(el);
        return el;
      },
    });
    const speech = makeSpeechFallback();
    const hybrid = new HybridAudioProvider(staticProvider, speech);

    const started = hybrid.speak('I saw Anna at the cafe yesterday.', {
      audioKey: 'drill-d-cloze-01',
      accent: 'en-US',
      rate: 0.85,
    });

    expect(started).toBe(true);
    expect(created[0]?.src).toBe('/FoxyEng/audio/en-US/drill-d-cloze-01.mp3');
    expect(created[0]?.playbackRate).toBe(0.85);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(speech.calls.length).toBe(0);
  });

  it('falls back immediately to WebSpeechAudioProvider when key is missing from manifest', () => {
    const staticProvider = new StaticAudioProvider({
      baseUrl: '/FoxyEng/',
      manifest: {
        version: 1,
        generatedAt: null,
        accents: { 'en-US': [], 'en-GB': [] },
      },
      createAudio: () => {
        throw new Error('Should not be called');
      },
    });
    const speech = makeSpeechFallback();
    const hybrid = new HybridAudioProvider(staticProvider, speech);

    const started = hybrid.speak('Hello world', {
      audioKey: 'missing-key',
      accent: 'en-GB',
    });

    expect(started).toBe(true);
    expect(speech.calls).toEqual([{ text: 'Hello world', accent: 'en-GB' }]);
  });

  it('falls back to WebSpeechAudioProvider if MP3 playback fails asynchronously', async () => {
    const staticProvider = new StaticAudioProvider({
      baseUrl: '/FoxyEng/',
      manifest: {
        version: 1,
        generatedAt: '2026-12-25T09:00:00.000Z',
        accents: { 'en-US': ['broken-mp3'], 'en-GB': [] },
      },
      createAudio: (src) => ({
        src,
        playbackRate: 1,
        currentTime: 0,
        play: () => Promise.reject(new Error('Network offline')),
        pause: vi.fn(),
        onerror: null,
      }),
    });
    const speech = makeSpeechFallback();
    const hybrid = new HybridAudioProvider(staticProvider, speech);

    hybrid.speak('Fallback sentence', {
      audioKey: 'broken-mp3',
      accent: 'en-US',
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(speech.calls).toEqual([{ text: 'Fallback sentence', accent: 'en-US' }]);
  });
});
