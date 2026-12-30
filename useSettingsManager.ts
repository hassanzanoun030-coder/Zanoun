import { useState, useCallback, useEffect } from 'react';
import { AppSettings } from './types';
import { dbService } from './dbService';
import { setLocalStorageItem } from './src/utils/localStorage';

export const useSettingsManager = (getInitialSettings: () => AppSettings) => {
  const [settings, setSettings] = useState<AppSettings>(getInitialSettings);
  const [isSettingsLoaded, setIsSettingsLoaded] = useState(false);

  const updateSettings = useCallback((s: Partial<AppSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...s };
      if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
      dbService.saveSettings(next);
      return next;
    });
  }, []);

  const saveSettingsAsDefault = async (fetchApi: any, isAr: boolean) => {
    try {
      const response = await fetchApi('/api/settings/save-defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      if (response.ok) {
        const data = await response.json();
        if (data.settings) {
          setSettings(data.settings);
          setLocalStorageItem('zanoun_app_settings', JSON.stringify(data.settings));
        }
        return { success: true };
      }
      throw new Error('Failed to save');
    } catch (e) {
      return { success: false };
    }
  };

  useEffect(() => {
    setIsSettingsLoaded(true);
  }, []);

  return {
    settings,
    setSettings,
    updateSettings,
    saveSettingsAsDefault,
    isSettingsLoaded,
    setIsSettingsLoaded
  };
};