import React, { useState, useEffect } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { Monitor } from 'lucide-react';

const GraphicsSettings: React.FC = () => {
  const { settings, updateSettings } = useApp();
  const { t } = useTranslation();
  const [value, setValue] = useState<'auto' | 'high' | 'low'>(settings.graphicsQuality || 'auto');

  useEffect(() => {
    setValue(settings.graphicsQuality || 'auto');
  }, [settings.graphicsQuality]);

  const applyImmediate = async (next: 'auto' | 'high' | 'low') => {
    // Persist
    updateSettings({ graphicsQuality: next });

    // If low => enable reduced-graphics CSS fallback immediately
    try {
      if (typeof window !== 'undefined' && (window as any).electronAPI && (window as any).electronAPI.toggleReducedGraphics) {
        if (next === 'low') {
          await (window as any).electronAPI.toggleReducedGraphics(true);
        } else {
          await (window as any).electronAPI.toggleReducedGraphics(false);
        }
      } else {
        // Fallback: toggle class on documentElement
        if (next === 'low') document.documentElement.classList.add('reduced-graphics');
        else document.documentElement.classList.remove('reduced-graphics');
      }
    } catch (e) {
      console.warn('toggleReducedGraphics failed', e);
    }

    // If user chose high, inform them a restart may be required for full effect
    if (next === 'high') {
      // Show a subtle in-app toast if available and expose restart button below
      try { (window as any).toast?.success?.(t('restartRecommended') || 'Restart recommended for full quality'); } catch {}
    }
  };

  return (
    <div className="neu-flat p-6 rounded-[32px] space-y-4">
      <div className="flex items-center gap-3 text-blue-600">
        <Monitor size={20} />
        <h3 className="text-lg font-black">{t('graphicsQuality') || 'Graphics Quality'}</h3>
      </div>

      <div className="space-y-3 text-sm text-gray-600">
        <label className="flex items-center gap-3 p-3 rounded-xl cursor-pointer neu-button">
          <input type="radio" name="graphicsQuality" value="auto" checked={value === 'auto'} onChange={() => { setValue('auto'); applyImmediate('auto'); }} />
          <div className="font-bold ml-2">{t('auto') || 'Automatic'}</div>
          <div className="text-xs text-gray-400 ml-auto">{t('autoGraphicsHint') || 'Selects best experience for your device'}</div>
        </label>

        <label className="flex items-center gap-3 p-3 rounded-xl cursor-pointer neu-button">
          <input type="radio" name="graphicsQuality" value="high" checked={value === 'high'} onChange={() => { setValue('high'); applyImmediate('high'); }} />
          <div className="font-bold ml-2">{t('high') || 'High'}</div>
          <div className="text-xs text-gray-400 ml-auto">{t('highGraphicsHint') || 'Prioritize visual quality (may use more GPU)'} </div>
        </label>

        <label className="flex items-center gap-3 p-3 rounded-xl cursor-pointer neu-button">
          <input type="radio" name="graphicsQuality" value="low" checked={value === 'low'} onChange={() => { setValue('low'); applyImmediate('low'); }} />
          <div className="font-bold ml-2">{t('low') || 'Low'}</div>
          <div className="text-xs text-gray-400 ml-auto">{t('lowGraphicsHint') || 'Reduce effects for maximum stability'} </div>
        </label>
      </div>

      {value === 'high' && (
        <div className="mt-4 p-4 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-between">
          <div className="text-sm text-blue-700">{t('restartNowHint') || 'To fully enable high-quality graphics, restart the application.'}</div>
          <div>
            <button
              className="neu-button px-4 py-2 rounded-xl font-black text-white bg-blue-600 hover:opacity-95"
              onClick={async () => {
                try {
                  const consent = window.confirm(t('restartConfirm') || 'Restart now to apply high-quality graphics?');
                  if (!consent) return;
                  if ((window as any).electronAPI && (window as any).electronAPI.requestRestart) {
                    await (window as any).electronAPI.requestRestart();
                  } else {
                    // fallback: prompt user to restart manually
                    alert(t('restartManual') || 'Please restart the application to apply changes.');
                  }
                } catch (e) {
                  console.warn('requestRestart failed', e);
                }
              }}
            >
              {t('restartNow') || 'Restart Now'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GraphicsSettings;
