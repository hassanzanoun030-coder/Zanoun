import React from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { 
  Volume2, Music, Bell, Clock, Play, Zap, CheckCircle2, 
  Wrench, Box, CalendarClock, History, Coffee, Upload, AlertCircle
} from 'lucide-react';
import { soundService } from '../../soundService';
import { toast } from 'sonner';
import { CommandSoundSetting } from '../../types';
import { notificationSoundOptions } from '../../src/utils/notificationSoundOptions';

const SoundsSettingsTab: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const isAr = settings.language === 'ar';

  const handleSoundChange = (id: string, sound: CommandSoundSetting['sound']) => {
    const updatedSounds = settings.commandSounds.map(s => 
      s.id === id ? { ...s, sound } : s
    );
    updateSettings({ commandSounds: updatedSounds });
    
    const target = updatedSounds.find(s => s.id === id);
    if (target) {
      soundService.playSuccess(sound, target.customSound, target.volume);
    }
  };

  const handleVolumeChange = (id: string, volume: number) => {
    updateSettings({
      commandSounds: settings.commandSounds.map(sound =>
        sound.id === id ? { ...sound, volume } : sound
      )
    });
  };

  const handleCustomSoundUpload = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      toast.error(isAr ? 'يرجى اختيار ملف صوتي صالح' : 'Please select a valid audio file');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      const updatedSounds = settings.commandSounds.map(s => 
        s.id === id ? { ...s, customSound: base64, sound: 'custom' as const } : s
      );
      updateSettings({ commandSounds: updatedSounds });
      soundService.playSuccess('custom', base64);
      toast.success(isAr ? 'تم تحديث الصوت بنجاح' : 'Sound updated successfully');
    };
    reader.readAsDataURL(file);
  };

  const handlePreNotificationToggle = (id: string) => {
    const updatedSounds = settings.commandSounds.map(s => {
      if (s.id === id) {
        return {
          ...s,
          preNotification: {
            enabled: !s.preNotification?.enabled,
            sound: s.preNotification?.sound || 'custom',
            customSound: s.preNotification?.customSound || '/sounds/attendance-default.mp3',
            timeBefore: s.preNotification?.timeBefore || 5
          }
        };
      }
      return s;
    });
    updateSettings({ commandSounds: updatedSounds });
  };

  const handlePreNotificationSoundChange = (id: string, sound: CommandSoundSetting['sound']) => {
    updateSettings({
      commandSounds: settings.commandSounds.map(command =>
        command.id === id && command.preNotification
          ? { ...command, preNotification: { ...command.preNotification, sound } }
          : command
      )
    });
  };

  const handlePreNotificationSoundUpload = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      toast.error(isAr ? 'يرجى اختيار ملف صوتي صالح' : 'Please select a valid audio file');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const customSound = event.target?.result;
      if (typeof customSound !== 'string') {
        toast.error(isAr ? 'تعذر قراءة الملف الصوتي' : 'Could not read the audio file');
        return;
      }
      updateSettings({
        commandSounds: settings.commandSounds.map(command =>
          command.id === id && command.preNotification
            ? {
                ...command,
                preNotification: { ...command.preNotification, sound: 'custom', customSound }
              }
            : command
        )
      });
      soundService.playSuccess('custom', customSound);
      toast.success(isAr ? 'تم تحديث نغمة التنبيه المسبق' : 'Pre-notification sound updated');
    };
    reader.onerror = () => {
      toast.error(isAr ? 'تعذر قراءة الملف الصوتي' : 'Could not read the audio file');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const playSound = (id: string) => {
    const soundSetting = settings.commandSounds.find(s => s.id === id);
    if (soundSetting) {
      soundService.playSuccess(soundSetting.sound, soundSetting.customSound, soundSetting.volume);
    }
  };

  const getIcon = (id: string) => {
    switch (id) {
      case 'new_order': return <Zap size={18} className="text-blue-500" />;
      case 'order_completed': return <CheckCircle2 size={18} className="text-emerald-500" />;
      case 'maintenance_request': return <Wrench size={18} className="text-amber-500" />;
      case 'maintenance_completed': return <Music size={18} className="text-purple-500" />;
      case 'low_stock': return <Box size={18} className="text-rose-500" />;
      case 'shift_start': return <CalendarClock size={18} className="text-indigo-500" />;
      case 'shift_end': return <CalendarClock size={18} className="text-rose-500" />;
      case 'overtime_start': return <History size={18} className="text-blue-600" />;
      case 'overtime_end': return <History size={18} className="text-orange-500" />;
      case 'break_start': return <Clock size={18} className="text-cyan-500" />;
      case 'break_end': return <Clock size={18} className="text-teal-500" />;
      case 'incoming_email': return <Bell size={18} className="text-emerald-500" />;
      case 'outgoing_email': return <Play size={18} className="text-blue-500" />;
      default: return <Bell size={18} />;
    }
  };

  const renderSoundCard = (sound: CommandSoundSetting) => (
    <div key={sound.id} className="neu-flat p-5 rounded-[32px] space-y-4 relative overflow-hidden group">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button 
          onClick={() => playSound(sound.id)}
          className="p-2 neu-button rounded-full text-gray-400 hover:text-blue-500 transition-all active:scale-90"
        >
          <Play size={14} fill="currentColor" />
        </button>
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-black text-gray-700">{sound.name[isAr ? 'ar' : 'en']}</span>
          {getIcon(sound.id)}
        </div>
      </div>

      {/* Sound Options Grid */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {notificationSoundOptions.map((opt) => (
            <button
              key={opt.id}
              onClick={() => handleSoundChange(sound.id, opt.id)}
              className={`py-2 px-1 rounded-xl text-[9px] font-black transition-all text-center ${
                sound.sound === opt.id ? 'neu-inset text-blue-600' : 'neu-button text-gray-400'
              }`}
            >
              {isAr ? opt.labelAr : opt.labelEn}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 pt-1">
        <Volume2 size={14} className="shrink-0 text-blue-500" />
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={sound.volume ?? 100}
          aria-label={isAr ? `مستوى صوت ${sound.name.ar}` : `${sound.name.en} volume`}
          onChange={(event) => handleVolumeChange(sound.id, Number(event.target.value))}
          className="h-2 flex-1 cursor-pointer accent-blue-500"
        />
        <span className="w-10 text-center text-[10px] font-black text-blue-600">
          {sound.volume ?? 100}%
        </span>
      </div>

      {/* Upload Button */}
      <div className="relative">
        <button 
          onClick={() => document.getElementById(`upload-${sound.id}`)?.click()}
          className="w-full py-2.5 neu-button rounded-xl text-gray-500 font-black text-[10px] flex items-center justify-center gap-2 hover:text-blue-500 transition-all"
        >
          <Upload size={14} />
          {isAr ? 'رفع مخصص' : 'Upload Custom'}
        </button>
        <input 
          id={`upload-${sound.id}`}
          type="file" 
          className="hidden" 
          accept="audio/*" 
          onChange={(e) => handleCustomSoundUpload(sound.id, e)} 
        />
      </div>

      {/* Pre-notification Toggle (Only for specific sounds) */}
      {['shift_end', 'overtime_end', 'break_start', 'break_end'].includes(sound.id) && (
        <div className="space-y-3 border-t border-gray-50 pt-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button 
                onClick={() => handlePreNotificationToggle(sound.id)}
                aria-label={isAr ? 'تفعيل تنبيه ما قبل الإشعار' : 'Enable pre-notification'}
                aria-pressed={!!sound.preNotification?.enabled}
                className={`w-8 h-4 rounded-full transition-all relative ${sound.preNotification?.enabled ? 'bg-blue-500' : 'bg-gray-200'}`}
              >
                <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all ${isAr ? (sound.preNotification?.enabled ? 'left-0.5' : 'left-4.5') : (sound.preNotification?.enabled ? 'right-0.5' : 'right-4.5')}`} />
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-orange-400">
              <span className="text-[9px] font-black">{isAr ? 'تنبيه ما قبل الإشعار' : 'Pre-notification Alert'}</span>
              <AlertCircle size={12} />
            </div>
          </div>
          {sound.preNotification?.enabled && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Clock size={13} className="shrink-0 text-orange-400" />
                <input
                  type="range"
                  min="1"
                  max="60"
                  step="1"
                  value={sound.preNotification.timeBefore || 5}
                  aria-label={isAr ? 'عدد دقائق التنبيه المسبق' : 'Pre-notification lead time in minutes'}
                  onChange={(event) => {
                    const timeBefore = Number(event.target.value);
                    updateSettings({
                      commandSounds: settings.commandSounds.map(command =>
                        command.id === sound.id && command.preNotification
                          ? { ...command, preNotification: { ...command.preNotification, timeBefore } }
                          : command
                      )
                    });
                  }}
                  className="h-2 flex-1 cursor-pointer accent-orange-500"
                />
                <span className="min-w-[52px] text-center text-[9px] font-black text-orange-500">
                  {sound.preNotification.timeBefore || 5} {isAr ? 'دقيقة' : 'min'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {notificationSoundOptions.map(option => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handlePreNotificationSoundChange(sound.id, option.id)}
                    className={`py-2 px-1 rounded-xl text-[9px] font-black transition-all text-center ${
                      sound.preNotification?.sound === option.id ? 'neu-inset text-orange-600' : 'neu-button text-gray-400'
                    }`}
                  >
                    {isAr ? option.labelAr : option.labelEn}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => document.getElementById(`upload-pre-${sound.id}`)?.click()}
                  className="flex-1 py-2 neu-button rounded-xl text-gray-500 font-black text-[10px] flex items-center justify-center gap-2 hover:text-orange-500 transition-all"
                >
                  <Upload size={14} />
                  {isAr ? 'رفع نغمة التنبيه المسبق' : 'Upload pre-notification sound'}
                </button>
                <input
                  id={`upload-pre-${sound.id}`}
                  type="file"
                  className="hidden"
                  accept="audio/*"
                  onChange={(event) => handlePreNotificationSoundUpload(sound.id, event)}
                />
                <button
                  type="button"
                  aria-label={isAr ? 'معاينة نغمة التنبيه المسبق' : 'Preview pre-notification sound'}
                  onClick={() => soundService.playSuccess(
                    sound.preNotification?.sound,
                    sound.preNotification?.customSound,
                    sound.volume
                  )}
                  className="px-3 neu-button rounded-xl text-gray-500 hover:text-orange-500 transition-all"
                >
                  <Play size={14} fill="currentColor" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const commandSounds = settings.commandSounds.filter(s => 
    ['new_order', 'order_completed', 'maintenance_request', 'maintenance_completed', 'low_stock', 'shift_start'].includes(s.id)
  );

  const timeSounds = settings.commandSounds.filter(s => 
    ['shift_end', 'overtime_start', 'overtime_end', 'break_start', 'break_end'].includes(s.id)
  );

  const emailSounds = settings.commandSounds.filter(s => 
    ['incoming_email', 'outgoing_email'].includes(s.id)
  );

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8 pb-10"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Command Sounds Section */}
      <section className="neu-flat p-8 rounded-[40px] space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-blue-500">
            <Volume2 size={24} />
            <h2 className="text-xl font-black text-gray-700">{isAr ? 'أصوات الأوامر' : 'Command Sounds'}</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-6">
          {commandSounds.map(sound => renderSoundCard(sound))}
        </div>
      </section>

      {/* Email Sounds Section */}
      <section className="neu-flat p-8 rounded-[40px] space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-emerald-500">
            <Bell size={24} />
            <h2 className="text-xl font-black text-gray-700">{isAr ? 'أصوات البريد الإلكتروني' : 'Email Sound Settings'}</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-6">
          {emailSounds.map(sound => renderSoundCard(sound))}
        </div>
      </section>

      {/* Time & Shift Sounds Section */}
      <section className="neu-flat p-8 rounded-[40px] space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-orange-500">
            <Clock size={24} />
            <h2 className="text-xl font-black text-gray-700">{isAr ? 'أصوات الدوام والوقت' : 'Shift & Time Sounds'}</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-6">
          {timeSounds.map(sound => renderSoundCard(sound))}
        </div>
      </section>


      {/* Global Sound Settings */}
      <section className="neu-flat p-8 rounded-[40px] space-y-6">
        <div className="flex items-center gap-3 text-gray-400 border-b border-gray-100 pb-4">
          <Bell size={24} />
          <h2 className="text-xl font-black text-gray-700">{isAr ? 'إعدادات عامة' : 'Global Settings'}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1">
              {isAr ? 'مدة تشغيل الصوت (ثواني)' : 'Sound Duration (seconds)'}
            </label>
            <div className="flex items-center gap-4">
              <input 
                type="range"
                min="1"
                max="30"
                step="1"
                className="flex-1 accent-blue-500"
                value={settings.soundDuration || 10}
                onChange={(e) => updateSettings({ soundDuration: Number(e.target.value) })}
              />
              <span className="w-16 text-center py-2 neu-inset rounded-xl text-[12px] font-black text-blue-600">
                {settings.soundDuration || 10} {isAr ? 'ث' : 's'}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1">
              {isAr ? 'مدة الغفوة (دقائق)' : 'Snooze Duration (minutes)'}
            </label>
            <div className="flex items-center gap-4">
              <input 
                type="range"
                min="1"
                max="60"
                step="1"
                className="flex-1 accent-orange-500"
                value={settings.snoozeDuration || 5}
                onChange={(e) => updateSettings({ snoozeDuration: Number(e.target.value) })}
              />
              <span className="w-16 text-center py-2 neu-inset rounded-xl text-[12px] font-black text-orange-600">
                {settings.snoozeDuration || 5} {isAr ? 'د' : 'm'}
              </span>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
};

export default SoundsSettingsTab;
