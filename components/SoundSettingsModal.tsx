import React, { useState, useEffect } from 'react';
import { X, Music, Volume2, Upload } from 'lucide-react';
import soundService from '../soundService';
import { FullPageModal } from './common/FullPageModal';

interface SoundConfig {
  active: string;
  success: string;
  error: string;
  useCustom: boolean;
  volume: number;
}

const SoundSettingsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [config, setConfig] = useState<SoundConfig>(soundService.getConfig());
  const [previewingSound, setPreviewingSound] = useState<'active' | 'success' | 'error' | null>(null);

  const soundLabels = {
    active: 'صوت التنشيط',
    success: 'صوت النجاح',
    error: 'صوت الخطأ'
  };

  const handleFileUpload = (soundType: 'active' | 'success' | 'error', file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setConfig(prev => ({
        ...prev,
        [soundType]: dataUrl
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleVolumeChange = (value: number) => {
    setConfig(prev => ({
      ...prev,
      volume: value
    }));
  };

  const handleToggleCustom = () => {
    setConfig(prev => ({
      ...prev,
      useCustom: !prev.useCustom
    }));
  };

  const handleSave = () => {
    soundService.setConfig(config);
    alert('تم حفظ إعدادات الأصوات بنجاح');
    onClose();
  };

  const playPreview = (soundType: 'active' | 'success' | 'error') => {
    setPreviewingSound(soundType);
    if (config.useCustom && config[soundType]) {
      const audio = new Audio(config[soundType]);
      audio.volume = config.volume;
      audio.play();
    } else {
      soundService.play(soundType);
    }
    setTimeout(() => setPreviewingSound(null), 1000);
  };

  return (
    <FullPageModal isOpen={true} onClose={onClose} contentClassName="max-w-2xl overflow-hidden">
      <div className="bg-white rounded-[32px] shadow-xl w-full h-full overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <div className="flex items-center gap-2">
            <Music className="w-5 h-5 text-blue-600" />
            <h2 className="text-xl font-bold">إعدادات الأصوات</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Volume Control */}
          <div className="space-y-3">
            <label className="flex items-center gap-2 font-semibold text-gray-800">
              <Volume2 className="w-4 h-4" />
              مستوى الصوت
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={config.volume}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              className="w-full"
            />
            <span className="text-sm text-gray-600">{Math.round(config.volume * 100)}%</span>
          </div>

          {/* Custom Sound Toggle */}
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="useCustom"
              checked={config.useCustom}
              onChange={handleToggleCustom}
              className="w-4 h-4 cursor-pointer"
            />
            <label htmlFor="useCustom" className="font-semibold text-gray-800 cursor-pointer">
              استخدام أصوات مخصصة
            </label>
          </div>

          {/* Custom Sounds */}
          {config.useCustom && (
            <div className="space-y-4 bg-gray-50 p-4 rounded-lg">
              {(['active', 'success', 'error'] as const).map(soundType => (
                <div key={soundType} className="space-y-2">
                  <label className="block font-semibold text-gray-800">
                    {soundLabels[soundType]}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          handleFileUpload(soundType, e.target.files[0]);
                        }
                      }}
                      className="flex-1 text-sm"
                    />
                    <button
                      onClick={() => playPreview(soundType)}
                      disabled={!config[soundType]}
                      className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-sm"
                    >
                      {previewingSound === soundType ? 'يشتغل...' : 'استمع'}
                    </button>
                  </div>
                  {config[soundType] && (
                    <p className="text-xs text-green-600">✓ تم تحميل الملف</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Test Default Sounds */}
          {!config.useCustom && (
            <div className="space-y-3 bg-gray-50 p-4 rounded-lg">
              <p className="font-semibold text-gray-800">اختبر الأصوات الافتراضية:</p>
              <div className="flex gap-2">
                {(['active', 'success', 'error'] as const).map(soundType => (
                  <button
                    key={soundType}
                    onClick={() => playPreview(soundType)}
                    disabled={previewingSound === soundType}
                    className="flex-1 px-3 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-green-400 text-sm"
                  >
                    {soundLabels[soundType]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 p-6 border-t bg-gray-50">
          <button
            onClick={handleSave}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded font-semibold hover:bg-blue-700"
          >
            حفظ التغييرات
          </button>
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-300 text-gray-800 rounded font-semibold hover:bg-gray-400"
          >
            إلغاء
          </button>
        </div>
      </div>
    </FullPageModal>
  );
};

export default SoundSettingsModal;
