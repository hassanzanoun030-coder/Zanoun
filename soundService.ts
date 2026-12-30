// Enhanced sound service with support for custom audio files
// Supports both WebAudio API beeps and custom audio file playback
// Includes default MP3/WAV files from public/sounds directory
import { setLocalStorageItem } from './src/utils/localStorage';
import { NotificationSound } from './types';

interface SoundConfig {
  active: string;      // File path or URL for active sound
  success: string;     // File path or URL for success sound
  error: string;       // File path or URL for error sound
  warning: string;     // File path or URL for warning sound
  useCustom: boolean;  // Whether to use custom sounds
  useDefaultFiles: boolean; // Whether to use default sound files
  volume: number;      // Volume level (0-1)
}

interface CustomAudioPlayer {
  play(): void;
  stop(): void;
}

const PRESET_SOUND_PATTERNS: Record<
  Exclude<NotificationSound, 'custom'>,
  { notes: number[]; waveform: OscillatorType; duration: number }
> = {
  classic: { notes: [660, 880], waveform: 'sine', duration: 0.14 },
  digital: { notes: [880, 660, 880], waveform: 'square', duration: 0.075 },
  chime: { notes: [784, 1047], waveform: 'sine', duration: 0.2 },
  modern: { notes: [523, 659, 784], waveform: 'triangle', duration: 0.12 },
  crystal: { notes: [1047, 1319, 1568], waveform: 'sine', duration: 0.16 },
  marimba: { notes: [659, 784, 988], waveform: 'triangle', duration: 0.11 },
  gentle: { notes: [587, 740], waveform: 'sine', duration: 0.24 },
  ripple: { notes: [988, 784, 622, 784], waveform: 'sine', duration: 0.1 },
  bright: { notes: [784, 988, 1175], waveform: 'triangle', duration: 0.1 }
};

const DEFAULT_SOUND_PATH = './sounds/zanoun-default.mp3';

const DEFAULT_SOUNDS = {
  active: DEFAULT_SOUND_PATH,
  success: DEFAULT_SOUND_PATH,
  error: DEFAULT_SOUND_PATH,
  warning: DEFAULT_SOUND_PATH
};

class CustomAudioService {
  private activePlayer: CustomAudioPlayer | null = null;
  private successPlayer: CustomAudioPlayer | null = null;
  private errorPlayer: CustomAudioPlayer | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeBeep: {
    context: AudioContext;
    oscillators: OscillatorNode[];
    timeoutId: number;
  } | null = null;
  private alarmInterval: any = null;
  private config: SoundConfig = {
    active: DEFAULT_SOUNDS.active,
    success: DEFAULT_SOUNDS.success,
    error: DEFAULT_SOUNDS.error,
    warning: DEFAULT_SOUNDS.warning,
    useCustom: false,
    useDefaultFiles: true, // استخدم الملفات الافتراضية بشكل افتراضي
    volume: 0.5
  };

  constructor() {
    this.loadConfig();
  }

  private loadConfig() {
    try {
      const saved = localStorage.getItem('soundConfig');
      if (saved) {
        this.config = { ...this.config, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.error('Failed to load sound config:', e);
    }
  }

  setConfig(config: Partial<SoundConfig>) {
    this.config = { ...this.config, ...config };
    try {
      setLocalStorageItem('soundConfig', JSON.stringify(this.config));
    } catch (e) {
      console.error('Failed to save sound config:', e);
    }
  }

  getConfig(): SoundConfig {
    return { ...this.config };
  }

  private stopCurrentSound(): void {
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.currentTime = 0;
      this.activeAudio = null;
    }

    if (this.activeBeep) {
      const beep = this.activeBeep;
      this.activeBeep = null;
      clearTimeout(beep.timeoutId);
      for (const oscillator of beep.oscillators) {
        try {
          oscillator.stop();
        } catch (error) {
          console.warn('Failed to stop previous beep:', error);
        }
      }
      void beep.context.close().catch(error => {
        console.warn('Failed to close previous audio context:', error);
      });
    }
  }

  private playCustomAudio(filePath: string, volume = 100): void {
    try {
      if (typeof window === 'undefined') return;
      this.stopCurrentSound();
      const audio = new Audio(filePath);
      this.activeAudio = audio;
      audio.addEventListener('ended', () => {
        if (this.activeAudio === audio) this.activeAudio = null;
      }, { once: true });
      audio.volume = this.config.volume * Math.max(0, Math.min(100, volume)) / 100;
      // محاولة تشغيل الملف الصوتي
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(err => {
          if (this.activeAudio !== audio) return;
          this.activeAudio = null;
          console.warn('Failed to play audio file, falling back to beep:', err);
          // إذا فشل الملف، حاول إنشاء صوت برمجياً
          this.playBeep(660, 140);
        });
      }
    } catch (e) {
      console.warn('Error playing custom audio, falling back to beep:', e);
      this.playBeep(660, 140);
    }
  }

  private playBeep(freq = 440, duration = 120, volume = 100) {
    try {
      if (typeof window === 'undefined' || !window.AudioContext) return;
      this.stopCurrentSound();
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(
        0.2 * this.config.volume * Math.max(0, Math.min(100, volume)) / 100,
        ctx.currentTime + 0.01
      );
      const beep = {
        context: ctx,
        oscillators: [o],
        timeoutId: 0
      };
      this.activeBeep = beep;
      beep.timeoutId = window.setTimeout(() => {
        if (this.activeBeep !== beep) return;
        this.activeBeep = null;
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.01);
        o.stop();
        void ctx.close().catch(error => {
          console.warn('Failed to close audio context:', error);
        });
      }, duration);
    } catch (e) {
      // ignore audio errors
    }
  }

  private playPreset(sound: Exclude<NotificationSound, 'custom'>, volume = 100): void {
    try {
      if (typeof window === 'undefined' || !window.AudioContext) return;
      this.stopCurrentSound();
      const pattern = PRESET_SOUND_PATTERNS[sound];
      const ctx = new window.AudioContext();
      const oscillators: OscillatorNode[] = [];
      const noteGap = 0.045;

      pattern.notes.forEach((frequency, index) => {
        const startTime = ctx.currentTime + index * (pattern.duration + noteGap);
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = pattern.waveform;
        oscillator.frequency.setValueAtTime(frequency, startTime);
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.exponentialRampToValueAtTime(
          0.12 * this.config.volume * Math.max(0, Math.min(100, volume)) / 100,
          startTime + 0.012
        );
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + pattern.duration);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start(startTime);
        oscillator.stop(startTime + pattern.duration + 0.01);
        oscillators.push(oscillator);
      });

      const totalDuration = pattern.notes.length * (pattern.duration + noteGap);
      const soundState = {
        context: ctx,
        oscillators,
        timeoutId: 0
      };
      this.activeBeep = soundState;
      soundState.timeoutId = window.setTimeout(() => {
        if (this.activeBeep !== soundState) return;
        this.activeBeep = null;
        void ctx.close().catch(error => {
          console.warn('Failed to close preset audio context:', error);
        });
      }, totalDuration * 1000 + 50);
    } catch (error) {
      console.warn('Failed to play preset notification sound:', error);
      this.playBeep(660, 140);
    }
  }

  playActive(): void {
    // استخدم الملفات الصوتية الافتراضية أولاً إذا كانت مفعلة
    if (this.config.useDefaultFiles && DEFAULT_SOUNDS.active) {
      this.playCustomAudio(DEFAULT_SOUNDS.active);
    } else if (this.config.useCustom && this.config.active) {
      // ثم استخدم الملفات المخصصة للمستخدم
      this.playCustomAudio(this.config.active);
    } else {
      // وإلا استخدم Web Audio API
      this.playBeep(660, 140);
    }
  }

  playSuccess(sound?: NotificationSound, custom?: string, volume = 100): void {
    const normalizedVolume = Math.max(0, Math.min(100, volume));
    if (normalizedVolume === 0) return;

    if (sound && sound !== 'custom') {
      this.playPreset(sound, normalizedVolume);
      return;
    }
    if (sound === 'custom' && custom) {
      this.playCustomAudio(custom, normalizedVolume);
      return;
    }
    if (this.config.useDefaultFiles && DEFAULT_SOUNDS.success) {
      this.playCustomAudio(DEFAULT_SOUNDS.success, normalizedVolume);
    } else if (this.config.useCustom && this.config.success) {
      this.playCustomAudio(this.config.success, normalizedVolume);
    } else {
      this.playBeep(880, 180, normalizedVolume);
    }
  }

  playError(): void {
    if (this.config.useDefaultFiles && DEFAULT_SOUNDS.error) {
      this.playCustomAudio(DEFAULT_SOUNDS.error);
    } else if (this.config.useCustom && this.config.error) {
      this.playCustomAudio(this.config.error);
    } else {
      this.playBeep(220, 220);
    }
  }

  playWarning(): void {
    if (this.config.useDefaultFiles && DEFAULT_SOUNDS.warning) {
      this.playCustomAudio(DEFAULT_SOUNDS.warning);
    } else if (this.config.useCustom && this.config.warning) {
      this.playCustomAudio(this.config.warning);
    } else {
      this.playBeep(550, 200); // صوت تنبيه مميز
    }
  }

  play(type: 'active' | 'success' | 'error' | 'warning' = 'active'): void {
    if (type === 'active') return this.playActive();
    if (type === 'success') return this.playSuccess();
    if (type === 'error') return this.playError();
    if (type === 'warning') return this.playWarning();
  }

  startAlarm(): void {
    if (this.alarmInterval) return;
    this.alarmInterval = setInterval(() => {
      if (this.config.useDefaultFiles && DEFAULT_SOUNDS.error) {
        this.playCustomAudio(DEFAULT_SOUNDS.error);
      } else if (this.config.useCustom && this.config.error) {
        this.playCustomAudio(this.config.error);
      } else {
        this.playBeep(440, 120);
      }
    }, 800);
  }

  stopAlarm(): void {
    if (!this.alarmInterval) return;
    clearInterval(this.alarmInterval);
    this.alarmInterval = null;
  }
}

const customAudio = new CustomAudioService();

export const soundService: any = {
  playActive: () => customAudio.playActive(),
  playSuccess: (sound?: NotificationSound, custom?: string, volume?: number) => customAudio.playSuccess(sound, custom, volume),
  playError: (sound?: string) => customAudio.playError(),
  playWarning: () => customAudio.playWarning(), // جديد
  play: (type: 'active' | 'success' | 'error' | 'warning' = 'active') => customAudio.play(type),
  setConfig: (config: Partial<SoundConfig>) => customAudio.setConfig(config),
  getConfig: () => customAudio.getConfig(),
  startAlarm: () => customAudio.startAlarm(),
  stopAlarm: () => customAudio.stopAlarm(),
  // دوال جديدة للتحكم بالملفات الافتراضية
  useDefaultSounds: () => customAudio.setConfig({ useDefaultFiles: true, useCustom: false }),
  useCustomSounds: () => customAudio.setConfig({ useCustom: true, useDefaultFiles: false }),
  getDefaultSoundPaths: () => ({ ...DEFAULT_SOUNDS })
};

export default soundService;

// Backwards-compatible helpers for UI code that expects richer API
let _alarmInterval: any = null;
export const playOpen = (sound?: string) => customAudio.playActive();
export const playClose = (sound?: string) => customAudio.playSuccess();
export const playAlert = (sound?: string) => customAudio.playError();
export const playInactive = () => customAudio.playActive();
export const startAlarm = () => customAudio.startAlarm();
export const stopAlarm = () => customAudio.stopAlarm();

// attach to default export for compatibility
(soundService as any).playOpen = playOpen;
(soundService as any).playClose = playClose;
(soundService as any).playAlert = playAlert;
(soundService as any).playInactive = playInactive;
(soundService as any).startAlarm = startAlarm;
(soundService as any).stopAlarm = stopAlarm;