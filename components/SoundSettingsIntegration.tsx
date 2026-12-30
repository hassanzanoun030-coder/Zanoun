import React, { useState } from 'react';
import { Music, Settings } from 'lucide-react';
import SoundSettingsModal from '../components/SoundSettingsModal';
import useSoundSettings from '../hooks/useSoundSettings';

/**
 * SoundSettingsIntegration Component
 * 
 * This component shows how to integrate the sound settings feature
 * into your application's settings page or preferences menu.
 * 
 * Features:
 * - Configure custom sound files for different event types
 * - Adjust volume levels
 * - Test sounds before saving
 * - Persistent storage via localStorage
 */

const SoundSettingsIntegration: React.FC = () => {
  const [showSoundModal, setShowSoundModal] = useState(false);
  const { config, playSound } = useSoundSettings();

  return (
    <div className="space-y-4">
      {/* Sound Settings Card */}
      <div className="bg-white rounded-lg shadow p-6 border border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Music className="w-6 h-6 text-blue-600" />
            <div>
              <h3 className="font-bold text-gray-900">إعدادات الأصوات والنوتيفيكشن</h3>
              <p className="text-sm text-gray-600">
                {config.useCustom 
                  ? 'استخدام أصوات مخصصة' 
                  : 'استخدام الأصوات الافتراضية'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => playSound('success')}
              className="px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded text-gray-800 font-medium"
            >
              اختبر الصوت
            </button>
            <button
              onClick={() => setShowSoundModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 font-medium"
            >
              <Settings className="w-4 h-4" />
              التعديل
            </button>
          </div>
        </div>
      </div>

      {/* Volume Indicator */}
      <div className="bg-blue-50 rounded-lg p-4">
        <p className="text-sm text-gray-700">
          <span className="font-semibold">مستوى الصوت الحالي:</span> {Math.round(config.volume * 100)}%
        </p>
      </div>

      {/* Sound Settings Modal */}
      {showSoundModal && (
        <SoundSettingsModal onClose={() => setShowSoundModal(false)} />
      )}
    </div>
  );
};

export default SoundSettingsIntegration;

/**
 * INTEGRATION INSTRUCTIONS
 * 
 * 1. Add this component to your settings page:
 *    import SoundSettingsIntegration from './SoundSettingsIntegration';
 *    
 *    <SoundSettingsIntegration />
 * 
 * 2. Using the hook in your components:
 *    import useSoundSettings from '../hooks/useSoundSettings';
 *    
 *    const { playSound, config } = useSoundSettings();
 *    
 *    // Play a sound when something happens
 *    const handleSuccess = () => {
 *      playSound('success');
 *    };
 * 
 * 3. Use soundService directly in any component:
 *    import soundService from '../soundService';
 *    
 *    soundService.play('success');
 *    soundService.play('error');
 *    soundService.play('active');
 * 
 * 4. Play custom sounds on specific events:
 *    import { playClose, playAlert, playOpen } from '../soundService';
 *    
 *    onOrderComplete={() => playClose()};
 *    onError={() => playAlert()};
 *    onNotification={() => playOpen()};
 */
