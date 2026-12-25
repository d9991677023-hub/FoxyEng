import type {
  AudioAccent,
  AudioManifest,
  AudioProvider,
  AudioSpeakOptions,
  AudioVoiceInfo,
} from './types';
import { StaticAudioProvider, type PrecacheProgress } from './staticAudioProvider';
import { WebSpeechAudioProvider } from './webSpeechProvider';

export type {
  AudioAccent,
  AudioManifest,
  AudioProvider,
  AudioRate,
  AudioSpeakOptions,
  AudioVoiceInfo,
} from './types';
export { EMPTY_AUDIO_MANIFEST, StaticAudioProvider, type PrecacheProgress } from './staticAudioProvider';
export { selectPreferredEnglishVoice, WebSpeechAudioProvider } from './webSpeechProvider';

/**
 * Гибридный аудио-провайдер:
 * 1) при наличии (audioKey, accent) в manifest.json запускает статический MP3 синхронно;
 * 2) при отсутствии ключа или ошибке загрузки/воспроизведения мгновенно откатывается на WebSpeechAudioProvider.
 */
export class HybridAudioProvider implements AudioProvider {
  readonly staticProvider: StaticAudioProvider;
  readonly speechProvider: AudioProvider;

  constructor(staticProvider: StaticAudioProvider, speechProvider: AudioProvider) {
    this.staticProvider = staticProvider;
    this.speechProvider = speechProvider;
    this.staticProvider.setOnPlaybackError((text, options) => {
      // Fallback без повторного обращения к статическому MP3
      this.speechProvider.speak(text, {
        accent: options.accent,
        rate: options.rate,
        pitch: options.pitch,
      });
    });
  }

  isSupported(): boolean {
    return this.staticProvider.isSupported() || this.speechProvider.isSupported();
  }

  getAvailableVoices(): AudioVoiceInfo[] {
    return this.speechProvider.getAvailableVoices();
  }

  speak(text: string, options: AudioSpeakOptions = {}): boolean {
    const accent: AudioAccent = options.accent ?? 'en-US';
    if (options.audioKey && this.staticProvider.hasKey(options.audioKey, accent)) {
      this.speechProvider.stop();
      const started = this.staticProvider.speak(text, options);
      if (started) {
        return true;
      }
    }
    this.staticProvider.stop();
    return this.speechProvider.speak(text, options);
  }

  stop(): void {
    this.staticProvider.stop();
    this.speechProvider.stop();
  }
}

const defaultStaticProvider = new StaticAudioProvider();
const defaultSpeechProvider = new WebSpeechAudioProvider();
let activeHybrid = new HybridAudioProvider(defaultStaticProvider, defaultSpeechProvider);
let activeProvider: AudioProvider = activeHybrid;

export const audioService = {
  setProvider(provider: AudioProvider): void {
    activeProvider = provider;
  },

  getProvider(): AudioProvider {
    return activeProvider;
  },

  async initManifest(): Promise<AudioManifest> {
    return activeHybrid.staticProvider.loadManifest();
  },

  getManifestStats(): { total: number; 'en-US': number; 'en-GB': number; generatedAt: string | null } {
    const counts = activeHybrid.staticProvider.getAvailableCounts();
    return {
      ...counts,
      generatedAt: activeHybrid.staticProvider.getManifest().generatedAt,
    };
  },

  async precacheOfflineAudio(
    accent?: AudioAccent,
    onProgress?: (progress: PrecacheProgress) => void
  ): Promise<PrecacheProgress> {
    return activeHybrid.staticProvider.precacheAll(accent, onProgress);
  },

  isSupported(): boolean {
    return activeProvider.isSupported();
  },

  getAvailableVoices(): AudioVoiceInfo[] {
    return activeProvider.getAvailableVoices();
  },

  /**
   * Синхронный запуск озвучки — безопасно вызывать напрямую внутри onClick/onTouch.
   */
  speak(text: string, options?: AudioSpeakOptions): boolean {
    return activeProvider.speak(text, options);
  },

  stop(): void {
    activeProvider.stop();
  },
};
