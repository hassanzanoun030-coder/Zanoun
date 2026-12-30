import { useState, useCallback } from 'react';
import soundService from '../soundService';

interface SoundConfig {
  active: string;
  success: string;
  error: string;
  useCustom: boolean;
  useDefaultFiles: boolean;
  volume: number;
}

export const useSoundSettings = () => {
  const [config, setConfigState] = useState<SoundConfig>(soundService.getConfig());

  const setConfig = useCallback((newConfig: Partial<SoundConfig>) => {
    soundService.setConfig(newConfig);
    setConfigState(prev => ({ ...prev, ...newConfig }));
  }, []);

  const playSound = useCallback((type: 'active' | 'success' | 'error') => {
    soundService.play(type);
  }, []);

  const playCustomSound = useCallback((filePath: string) => {
    try {
      const audio = new Audio(filePath);
      audio.volume = config.volume;
      audio.play();
    } catch (e) {
      console.error('Error playing custom sound:', e);
    }
  }, [config.volume]);

  const startAlarm = useCallback(() => {
    soundService.startAlarm();
  }, []);

  const stopAlarm = useCallback(() => {
    soundService.stopAlarm();
  }, []);

  const uploadCustomSound = useCallback(async (file: File, soundType: 'active' | 'success' | 'error'): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        setConfig({ [soundType]: dataUrl });
        resolve(dataUrl);
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }, [setConfig]);

  return {
    config,
    setConfig,
    playSound,
    playCustomSound,
    startAlarm,
    stopAlarm,
    uploadCustomSound
  };
};

export default useSoundSettings;
