export type AudioAccent = 'en-US' | 'en-GB';
export type AudioRate = 0.85 | 1.0;

export interface AudioSpeakOptions {
  accent?: AudioAccent;
  rate?: AudioRate;
  pitch?: number;
  audioKey?: string;
}

export interface AudioVoiceInfo {
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
}

export interface AudioManifest {
  version: 1;
  generatedAt: string | null;
  accents: Record<AudioAccent, string[]>;
}

export interface AudioProvider {
  isSupported(): boolean;
  getAvailableVoices(): AudioVoiceInfo[];
  /**
   * Запускает озвучку синхронно в контексте пользовательского жеста (без await),
   * чтобы iOS Safari не блокировал воспроизведение.
   */
  speak(text: string, options?: AudioSpeakOptions): boolean;
  stop(): void;
}
