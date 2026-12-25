import type { AudioAccent, AudioManifest, AudioProvider, AudioSpeakOptions, AudioVoiceInfo } from './types';

export interface AudioElementLike {
  src: string;
  playbackRate: number;
  currentTime: number;
  play(): Promise<void> | void;
  pause(): void;
  onerror: ((ev: unknown) => unknown) | null;
}

export interface StaticAudioProviderOptions {
  baseUrl?: string;
  manifest?: AudioManifest | null;
  fetchImpl?: typeof fetch;
  createAudio?: (src: string) => AudioElementLike;
  onPlaybackError?: (text: string, options: AudioSpeakOptions) => void;
}

export interface PrecacheProgress {
  done: number;
  total: number;
  failed: number;
}

function normalizeBaseUrl(baseUrl: string): string {
  if (!baseUrl) return './';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

function getDefaultBaseUrl(): string {
  const viteBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL;
  return normalizeBaseUrl(viteBase ?? './');
}

function defaultCreateAudio(src: string): AudioElementLike {
  return new Audio(src) as unknown as AudioElementLike;
}

export const EMPTY_AUDIO_MANIFEST: AudioManifest = {
  version: 1,
  generatedAt: null,
  accents: {
    'en-US': [],
    'en-GB': [],
  },
};

export function normalizeAudioManifest(raw: unknown): AudioManifest {
  if (!raw || typeof raw !== 'object') {
    return EMPTY_AUDIO_MANIFEST;
  }
  const obj = raw as Record<string, unknown>;
  const accentsRaw =
    obj.accents && typeof obj.accents === 'object' ? (obj.accents as Record<string, unknown>) : {};
  const listFor = (accent: AudioAccent): string[] => {
    const val = accentsRaw[accent];
    return Array.isArray(val) ? val.filter((item): item is string => typeof item === 'string') : [];
  };

  return {
    version: 1,
    generatedAt: typeof obj.generatedAt === 'string' ? obj.generatedAt : null,
    accents: {
      'en-US': listFor('en-US'),
      'en-GB': listFor('en-GB'),
    },
  };
}

export class StaticAudioProvider implements AudioProvider {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch | null;
  private readonly createAudio: (src: string) => AudioElementLike;
  private manifest: AudioManifest;
  private keySets: Record<AudioAccent, Set<string>>;
  private currentAudio: AudioElementLike | null = null;
  private manifestLoaded = false;
  private onPlaybackError?: (text: string, options: AudioSpeakOptions) => void;

  constructor(options: StaticAudioProviderOptions = {}) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? getDefaultBaseUrl());
    this.fetchImpl = options.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.createAudio = options.createAudio ?? defaultCreateAudio;
    this.manifest = options.manifest ? normalizeAudioManifest(options.manifest) : EMPTY_AUDIO_MANIFEST;
    this.manifestLoaded = Boolean(options.manifest);
    this.keySets = {
      'en-US': new Set(this.manifest.accents['en-US']),
      'en-GB': new Set(this.manifest.accents['en-GB']),
    };
    this.onPlaybackError = options.onPlaybackError;
  }

  setOnPlaybackError(handler: (text: string, options: AudioSpeakOptions) => void): void {
    this.onPlaybackError = handler;
  }

  setManifest(manifest: AudioManifest): void {
    this.manifest = normalizeAudioManifest(manifest);
    this.keySets = {
      'en-US': new Set(this.manifest.accents['en-US']),
      'en-GB': new Set(this.manifest.accents['en-GB']),
    };
    this.manifestLoaded = true;
  }

  getManifest(): AudioManifest {
    return this.manifest;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getAudioUrl(audioKey: string, accent: AudioAccent): string {
    return `${this.baseUrl}audio/${accent}/${encodeURIComponent(audioKey)}.mp3`;
  }

  getManifestUrl(): string {
    return `${this.baseUrl}audio/manifest.json`;
  }

  async loadManifest(): Promise<AudioManifest> {
    if (this.manifestLoaded || !this.fetchImpl) {
      return this.manifest;
    }
    try {
      const response = await this.fetchImpl(this.getManifestUrl(), { cache: 'no-cache' });
      if (!response.ok) {
        this.manifestLoaded = true;
        return this.manifest;
      }
      const data: unknown = await response.json();
      this.setManifest(normalizeAudioManifest(data));
      return this.manifest;
    } catch {
      this.manifestLoaded = true;
      return this.manifest;
    }
  }

  hasKey(audioKey: string | undefined, accent: AudioAccent): boolean {
    if (!audioKey) return false;
    return this.keySets[accent].has(audioKey);
  }

  getAvailableCounts(): { total: number; 'en-US': number; 'en-GB': number } {
    const us = this.keySets['en-US'].size;
    const gb = this.keySets['en-GB'].size;
    return {
      total: us + gb,
      'en-US': us,
      'en-GB': gb,
    };
  }

  isSupported(): boolean {
    return typeof Audio !== 'undefined' || this.createAudio !== defaultCreateAudio;
  }

  getAvailableVoices(): AudioVoiceInfo[] {
    return [];
  }

  /**
   * Синхронно запускает MP3 по audioKey без await перед audio.play().
   * При отсутствии ключа или ошибке возвращает false (или вызывает onPlaybackError при async отказе).
   */
  speak(text: string, options: AudioSpeakOptions = {}): boolean {
    const accent: AudioAccent = options.accent ?? 'en-US';
    const key = options.audioKey;
    if (!key || !this.hasKey(key, accent) || !this.isSupported()) {
      return false;
    }

    this.stop();

    try {
      const src = this.getAudioUrl(key, accent);
      const audio = this.createAudio(src);
      audio.playbackRate = options.rate ?? 1.0;
      audio.onerror = () => {
        this.onPlaybackError?.(text, options);
      };
      this.currentAudio = audio;

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          this.onPlaybackError?.(text, options);
        });
      }
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
  }

  /**
   * Пакетно прогревает MP3-файлы в Cache Storage через Workbox CacheFirst.
   */
  async precacheAll(
    accent?: AudioAccent,
    onProgress?: (progress: PrecacheProgress) => void,
    batchSize = 4
  ): Promise<PrecacheProgress> {
    if (!this.fetchImpl) {
      return { done: 0, total: 0, failed: 0 };
    }
    await this.loadManifest();

    const targets: Array<{ accent: AudioAccent; key: string }> = [];
    const accents: AudioAccent[] = accent ? [accent] : ['en-US', 'en-GB'];
    for (const acc of accents) {
      for (const key of this.keySets[acc]) {
        targets.push({ accent: acc, key });
      }
    }

    const total = targets.length;
    let done = 0;
    let failed = 0;
    onProgress?.({ done, total, failed });

    for (let i = 0; i < total; i += batchSize) {
      const batch = targets.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (item) => {
          try {
            const res = await this.fetchImpl!(this.getAudioUrl(item.key, item.accent));
            if (!res.ok) {
              failed += 1;
            }
          } catch {
            failed += 1;
          } finally {
            done += 1;
          }
        })
      );
      onProgress?.({ done, total, failed });
    }

    return { done, total, failed };
  }
}
