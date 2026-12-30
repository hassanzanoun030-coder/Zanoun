/**
 * Sound Utilities - Common patterns for using custom sounds
 * 
 * This file provides reusable patterns and utilities for integrating
 * custom sounds throughout the application.
 */

import soundService from './soundService';

/**
 * Patterns for common application events
 */
export const soundPatterns = {
  /**
   * تشغيل صوت عند إرسال نموذج بنجاح
   */
  onFormSubmitSuccess: () => soundService.playSuccess(),

  /**
   * تشغيل صوت عند فشل العملية
   */
  onFormSubmitError: () => soundService.playError(),

  /**
   * تشغيل صوت عند إنشاء عنصر جديد
   */
  onItemCreated: () => soundService.playSuccess(),

  /**
   * تشغيل صوت عند حذف عنصر
   */
  onItemDeleted: () => soundService.playActive(),

  /**
   * تشغيل صوت عند تحديث عنصر
   */
  onItemUpdated: () => soundService.playActive(),

  /**
   * تشغيل صوت عند استقبال رسالة جديدة
   */
  onNewMessage: () => soundService.playActive(),

  /**
   * تشغيل صوت عند استقبال بريد جديد
   */
  onNewEmail: () => soundService.playSuccess(),

  /**
   * تشغيل صوت عند تنبيه مهم
   */
  onImportantAlert: () => soundService.startAlarm(),

  /**
   * إيقاف صوت التنبيه المهم
   */
  dismissImportantAlert: () => soundService.stopAlarm(),

  /**
   * تشغيل صوت عند بداية عملية التحميل
   */
  onLoadingStart: () => soundService.playActive(),

  /**
   * تشغيل صوت عند اكتمال التحميل
   */
  onLoadingComplete: () => soundService.playSuccess(),
};

/**
 * Hook wrapper for sound effects - use in React components
 */
export const useSoundEffect = (trigger: (callback: () => void) => void) => {
  return (soundType: 'active' | 'success' | 'error' = 'success') => {
    trigger(() => soundService.play(soundType));
  };
};

/**
 * Enhanced button component with sound feedback
 * 
 * Usage:
 * <SoundButton onClick={handleClick}>أضغط هنا</SoundButton>
 */
export function createSoundButton(
  component: React.ComponentType<any>,
  soundType: 'active' | 'success' | 'error' = 'success'
) {
  return (props: any) => {
    const handleClickWithSound = (e: React.MouseEvent) => {
      soundService.play(soundType);
      props.onClick?.(e);
    };

    return React.createElement(component, {
      ...props,
      onClick: handleClickWithSound
    });
  };
}

/**
 * Sound effect decorator for async operations
 * 
 * Usage:
 * const result = await withSoundEffect(
 *   fetchData(),
 *   'success',
 *   'error'
 * );
 */
export async function withSoundEffect<T>(
  promise: Promise<T>,
  successSound: 'active' | 'success' | 'error' = 'success',
  errorSound: 'active' | 'success' | 'error' = 'error'
): Promise<T> {
  try {
    const result = await promise;
    soundService.play(successSound);
    return result;
  } catch (error) {
    soundService.play(errorSound);
    throw error;
  }
}

/**
 * Debounced sound effect - prevents sound spam
 * 
 * Usage:
 * const debouncedSound = createDebouncedSound('success', 500);
 * debouncedSound();
 * debouncedSound(); // Won't play - within 500ms
 */
export function createDebouncedSound(
  soundType: 'active' | 'success' | 'error',
  delay: number = 500
) {
  let timeout: NodeJS.Timeout | null = null;
  
  return () => {
    if (timeout) clearTimeout(timeout);
    
    soundService.play(soundType);
    
    timeout = setTimeout(() => {
      timeout = null;
    }, delay);
  };
}

/**
 * Sound sequence - play multiple sounds in order
 * 
 * Usage:
 * const sequence = new SoundSequence([
 *   { sound: 'active', delay: 0 },
 *   { sound: 'success', delay: 500 }
 * ]);
 * sequence.play();
 */
export class SoundSequence {
  private queue: Array<{ sound: 'active' | 'success' | 'error'; delay: number }> = [];

  constructor(
    sounds: Array<{ sound: 'active' | 'success' | 'error'; delay: number }>
  ) {
    this.queue = sounds;
  }

  play() {
    this.queue.forEach(({ sound, delay }) => {
      setTimeout(() => soundService.play(sound), delay);
    });
  }

  clear() {
    this.queue = [];
  }

  add(sound: 'active' | 'success' | 'error', delay: number) {
    this.queue.push({ sound, delay });
  }
}

/**
 * Volume control utilities
 */
export const volumeUtils = {
  /**
   * تعيين مستوى الصوت (0-1)
   */
  setVolume: (level: number) => {
    const config = soundService.getConfig();
    soundService.setConfig({
      ...config,
      volume: Math.max(0, Math.min(1, level))
    });
  },

  /**
   * الحصول على مستوى الصوت الحالي
   */
  getVolume: () => soundService.getConfig().volume,

  /**
   * زيادة الصوت بمقدار معين
   */
  increaseVolume: (amount: number = 0.1) => {
    const current = soundService.getConfig().volume;
    volumeUtils.setVolume(current + amount);
  },

  /**
   * تقليل الصوت بمقدار معين
   */
  decreaseVolume: (amount: number = 0.1) => {
    const current = soundService.getConfig().volume;
    volumeUtils.setVolume(current - amount);
  },

  /**
   * كتم الصوت
   */
  mute: () => volumeUtils.setVolume(0),

  /**
   * إلغاء كتم الصوت
   */
  unmute: () => volumeUtils.setVolume(0.5),
};

/**
 * Event handler wrapper - add sound effects to existing handlers
 * 
 * Usage:
 * const handleClick = addSoundEffect(originalHandler, 'success');
 */
export function addSoundEffect(
  handler: (...args: any[]) => void,
  soundType: 'active' | 'success' | 'error' = 'success'
) {
  return (...args: any[]) => {
    soundService.play(soundType);
    handler(...args);
  };
}

/**
 * Conditional sound effect - play sound based on condition
 * 
 * Usage:
 * conditionalSound(isSuccess, 'success', 'error');
 */
export function conditionalSound(
  condition: boolean,
  trueSound: 'active' | 'success' | 'error' = 'success',
  falseSound: 'active' | 'success' | 'error' = 'error'
) {
  soundService.play(condition ? trueSound : falseSound);
}

/**
 * Get sound preferences as object
 */
export function getSoundPreferences() {
  const config = soundService.getConfig();
  return {
    enabled: config.useCustom,
    volume: Math.round(config.volume * 100),
    hasCustomSounds: {
      active: !!config.active,
      success: !!config.success,
      error: !!config.error
    }
  };
}

/**
 * Reset sound settings to defaults
 */
export function resetSoundSettings() {
  soundService.setConfig({
    active: '',
    success: '',
    error: '',
    useCustom: false,
    volume: 0.5
  });
  soundService.play('success');
}

/**
 * Test all sounds with custom messages
 */
export async function testAllSounds() {
  const sounds = ['active', 'success', 'error'] as const;
  const labels = {
    active: 'صوت التنشيط',
    success: 'صوت النجاح',
    error: 'صوت الخطأ'
  };

  for (const sound of sounds) {
    console.log(`🔊 اختبار: ${labels[sound]}`);
    soundService.play(sound);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

export default {
  soundPatterns,
  useSoundEffect,
  createSoundButton,
  withSoundEffect,
  createDebouncedSound,
  SoundSequence,
  volumeUtils,
  addSoundEffect,
  conditionalSound,
  getSoundPreferences,
  resetSoundSettings,
  testAllSounds
};
