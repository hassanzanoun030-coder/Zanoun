
import React, { useRef, useState } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  Volume2, 
  PlayCircle, 
  Upload, 
  Clock, 
  Timer, 
  BellRing, 
  Settings as SettingsIcon,
  Music,
  AlertCircle,
  CheckCircle2,
  Zap,
  Hammer,
  Package,
  Calendar,
  History,
  Trash2
} from 'lucide-react';
import { AppSettings, CommandSoundSetting } from '../../types';
import ManagerEmailToggle from '../ManagerEmailToggle';
import { toast } from 'sonner';
import { soundService } from '../../soundService';
import { motion, AnimatePresence } from 'framer-motion';
import { notificationSoundOptions } from '../../src/utils/notificationSoundOptions';

const SoundSettings: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const isAr = settings.language === 'ar';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const preFileInputRef = useRef<HTMLInputElement>(null);
  const reminderFileInputRef = useRef<HTMLInputElement>(null);
  const preCommandFileInputRef = useRef<HTMLInputElement>(null);
  const [activeCommandId, setActiveCommandId] = useState<string | null>(null);
  const [activePreCommandId, setActivePreCommandId] = useState<string | null>(null);

  const soundOptions = notificationSoundOptions.map((option) => ({
    id: option.id,
    label: ['classic', 'digital', 'chime', 'modern', 'custom'].includes(option.id)
      ? t(`sound_${option.id}`)
      : (isAr ? option.labelAr : option.labelEn),
  }));

  const handleCommandSoundUpload = (e: React.ChangeEvent<HTMLInputElement>, commandId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.includes('mpeg') && !file.type.includes('mp3')) {
      toast.error(t('error'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      const updatedSounds = settings.commandSounds.map(s => 
        s.id === commandId ? { ...s, sound: 'custom' as const, customSound: base64 } : s
      );
      updateSettings({ commandSounds: updatedSounds });
      soundService.playSuccess('custom', base64);
      toast.success(t('soundUpdated'));
    };
    reader.readAsDataURL(file);
  };

  const handlePreSoundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.includes('mpeg') && !file.type.includes('mp3')) {
      toast.error(t('error'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      updateSettings({ 
        preNotification: { 
          ...settings.preNotification, 
          sound: 'custom', 
          customSound: base64 
        } 
      });
      soundService.playSuccess('custom', base64);
      toast.success(t('soundUpdated'));
    };
    reader.readAsDataURL(file);
  };

  const handleReminderSoundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.includes('mpeg') && !file.type.includes('mp3')) {
      toast.error(t('error'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      updateSettings({ 
        timeReminderSound: 'custom', 
        customTimeReminderSound: base64 
      });
      soundService.playSuccess('custom', base64);
      toast.success(t('soundUpdated'));
    };
    reader.readAsDataURL(file);
  };

  const handleCommandPreSoundUpload = (e: React.ChangeEvent<HTMLInputElement>, commandId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.includes('mpeg') && !file.type.includes('mp3')) {
      toast.error(t('error'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      const updatedSounds = settings.commandSounds.map(s => 
        s.id === commandId ? { ...s, preNotification: { ...s.preNotification!, sound: 'custom' as const, customSound: base64 } } : s
      );
      updateSettings({ commandSounds: updatedSounds });
      soundService.playSuccess('custom', base64);
      toast.success(t('soundUpdated'));
    };
    reader.readAsDataURL(file);
  };

  const updateCommandSound = (commandId: string, sound: AppSettings['notificationSound']) => {
    const updatedSounds = settings.commandSounds.map(s => 
      s.id === commandId ? { ...s, sound } : s
    );
    updateSettings({ commandSounds: updatedSounds });
    const command = updatedSounds.find(s => s.id === commandId);
    soundService.playSuccess(sound, command?.customSound, command?.volume);
  };

  const updateCommandVolume = (commandId: string, volume: number) => {
    updateSettings({
      commandSounds: settings.commandSounds.map(command =>
        command.id === commandId ? { ...command, volume } : command
      )
    });
  };

  const getCommandIcon = (id: string) => {
    switch (id) {
      case 'new_order': return <Zap size={16} />;
      case 'order_completed': return <CheckCircle2 size={16} />;
      case 'maintenance_request': return <Hammer size={16} />;
      case 'low_stock': return <Package size={16} />;
      case 'shift_start':
      case 'shift_end': return <Calendar size={16} />;
      case 'overtime_start':
      case 'overtime_end': return <History size={16} />;
      case 'break_start':
      case 'break_end': return <Clock size={16} />;
      default: return <Music size={16} />;
    }
  };

  return (
    <div className="space-y-8">
      {/* Command Sounds Section */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-blue-500 border-b border-gray-100 pb-4">
          <Volume2 size={24} />
          <h2 className="text-lg font-black text-gray-700">{t('commandSounds')}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {settings.commandSounds.map((cmd) => (
            <div key={cmd.id} className="neu-inset p-5 rounded-[24px] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-blue-600">
                  {getCommandIcon(cmd.id)}
                  <h3 className="text-[11px] font-black uppercase tracking-widest">
                    {isAr ? cmd.name.ar : cmd.name.en}
                  </h3>
                </div>
                <button 
                  onClick={() => soundService.playSuccess(cmd.sound, cmd.customSound, cmd.volume)}
                  className="p-2 neu-button rounded-xl text-blue-500 hover:scale-110 transition-all"
                >
                  <PlayCircle size={14} />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {soundOptions.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => updateCommandSound(cmd.id, opt.id)}
                    className={`py-2 px-1 rounded-xl text-[9px] font-black transition-all ${
                      cmd.sound === opt.id ? 'neu-inset text-blue-600' : 'neu-button text-gray-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <Volume2 size={14} className="shrink-0 text-blue-500" />
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={cmd.volume ?? 100}
                  aria-label={isAr ? `مستوى صوت ${cmd.name.ar}` : `${cmd.name.en} volume`}
                  onChange={(event) => updateCommandVolume(cmd.id, Number(event.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-blue-500"
                />
                <span className="w-10 text-center text-[10px] font-black text-blue-600">
                  {cmd.volume ?? 100}%
                </span>
              </div>

              <div className="pt-2">
                <button 
                  onClick={() => {
                    setActiveCommandId(cmd.id);
                    fileInputRef.current?.click();
                  }}
                  className="w-full py-2 neu-button rounded-xl text-[9px] font-black text-gray-500 flex items-center justify-center gap-2"
                >
                  <Upload size={12} /> {t('uploadCustom')}
                </button>
              </div>

              {cmd.preNotification && (
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-orange-500">
                      <BellRing size={14} />
                      <span className="text-[10px] font-black uppercase tracking-widest">{t('preNotification')}</span>
                    </div>
                    <button 
                      onClick={() => {
                        const updated = settings.commandSounds.map(s => 
                          s.id === cmd.id ? { ...s, preNotification: { ...s.preNotification!, enabled: !s.preNotification!.enabled } } : s
                        );
                        updateSettings({ commandSounds: updated });
                      }}
                      className={`w-10 h-5 rounded-full transition-all relative ${cmd.preNotification.enabled ? 'bg-orange-500' : 'bg-gray-300'}`}
                    >
                      <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${cmd.preNotification.enabled ? (isAr ? 'left-1' : 'right-1') : (isAr ? 'left-6' : 'right-6')}`} />
                    </button>
                  </div>
                  
                  {cmd.preNotification.enabled && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <input 
                          type="range" min="1" max="30" value={cmd.preNotification.timeBefore}
                          onChange={(e) => {
                            const updated = settings.commandSounds.map(s => 
                              s.id === cmd.id ? { ...s, preNotification: { ...s.preNotification!, timeBefore: parseInt(e.target.value) } } : s
                            );
                            updateSettings({ commandSounds: updated });
                          }}
                          className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
                        />
                        <span className="text-[9px] font-black text-gray-700 min-w-[40px]">
                          {cmd.preNotification.timeBefore} {t('minutes')}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-1">
                        {soundOptions.map((opt) => (
                          <button
                            key={`${cmd.id}-pre-${opt.id}`}
                            onClick={() => {
                              const updated = settings.commandSounds.map(s => 
                                s.id === cmd.id ? { ...s, preNotification: { ...s.preNotification!, sound: opt.id } } : s
                              );
                              updateSettings({ commandSounds: updated });
                            }}
                            className={`py-1.5 px-1 rounded-lg text-[8px] font-black transition-all ${
                              cmd.preNotification?.sound === opt.id ? 'neu-inset text-orange-600' : 'neu-button text-gray-400'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      
                      <button 
                        onClick={() => {
                          setActivePreCommandId(cmd.id);
                          preCommandFileInputRef.current?.click();
                        }}
                        className="w-full py-1.5 neu-button rounded-lg text-[8px] font-black text-gray-500 flex items-center justify-center gap-2"
                      >
                        <Upload size={10} /> {t('uploadCustom')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
        <input 
          type="file" 
          ref={fileInputRef} 
          className="hidden" 
          accept="audio/*" 
          onChange={(e) => activeCommandId && handleCommandSoundUpload(e, activeCommandId)} 
        />
        <input 
          type="file" 
          ref={preCommandFileInputRef} 
          className="hidden" 
          accept="audio/*" 
          onChange={(e) => activePreCommandId && handleCommandPreSoundUpload(e, activePreCommandId)} 
        />
      </section>

      {/* Playback & Snooze Settings */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-purple-500 border-b border-gray-100 pb-4">
          <SettingsIcon size={24} />
          <ManagerEmailToggle />
          <h2 className="text-lg font-black text-gray-700">{t('playbackSettings')}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-purple-600">
              <Timer size={18} />
              <h3 className="text-sm font-black text-gray-700">{t('snoozeDuration')}</h3>
            </div>
            <div className="flex items-center gap-4">
              <input 
                type="range" min="1" max="60" value={settings.snoozeDuration}
                onChange={(e) => updateSettings({ snoozeDuration: parseInt(e.target.value) })}
                className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-sm font-black text-gray-700 min-w-[60px] text-center">
                {settings.snoozeDuration} {t('minutes')}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-2 text-purple-600">
              <Clock size={18} />
              <h3 className="text-sm font-black text-gray-700">{t('soundDuration')}</h3>
            </div>
            <div className="flex items-center gap-4">
              <input 
                type="range" min="1" max="120" value={settings.soundDuration}
                onChange={(e) => updateSettings({ soundDuration: parseInt(e.target.value) })}
                className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <span className="text-sm font-black text-gray-700 min-w-[60px] text-center">
                {settings.soundDuration} {t('seconds')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Data Update Reminder Section */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center gap-3 text-indigo-500 border-b border-gray-100 pb-4">
          <Clock size={24} />
          <h2 className="text-lg font-black text-gray-700">{isAr ? 'تذكير تحديث البيانات' : 'Data Update Reminder'}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div className="space-y-4">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                {isAr ? 'تكرار التذكير (دقائق)' : 'Reminder Interval (Minutes)'}
              </label>
              <div className="flex items-center gap-4">
                <input 
                  type="range" min="0" max="120" step="5" value={settings.timeReminderInterval}
                  onChange={(e) => updateSettings({ timeReminderInterval: parseInt(e.target.value) })}
                  className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
                <span className="text-sm font-black text-gray-700 min-w-[60px] text-center">
                  {settings.timeReminderInterval} {t('minutes')}
                </span>
              </div>
              <p className="text-[10px] text-gray-400 font-bold">
                {isAr ? '0 لتعطيل التنبيه' : '0 to disable reminder'}
              </p>
            </div>

            <div className="space-y-4">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                {isAr ? 'نغمة التذكير' : 'Reminder Sound'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {soundOptions.map((opt) => (
                  <button
                    key={`reminder-${opt.id}`}
                    onClick={() => updateSettings({ timeReminderSound: opt.id })}
                    className={`py-2 px-1 rounded-xl text-[9px] font-black transition-all ${
                      settings.timeReminderSound === opt.id ? 'neu-inset text-indigo-600' : 'neu-button text-gray-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button 
                onClick={() => reminderFileInputRef.current?.click()}
                className="w-full py-2 neu-button rounded-xl text-[9px] font-black text-gray-500 flex items-center justify-center gap-2"
              >
                <Upload size={12} /> {t('uploadCustom')}
              </button>
              <input type="file" ref={reminderFileInputRef} className="hidden" accept="audio/*" onChange={handleReminderSoundUpload} />
            </div>
          </div>

          <div className="neu-inset p-6 rounded-[24px] flex flex-col items-center justify-center text-center space-y-4">
            <div className="p-4 bg-indigo-50 rounded-full text-indigo-500 shadow-inner">
              <Timer size={32} />
            </div>
            <div>
              <h4 className="text-sm font-black text-gray-700 mb-1">{isAr ? 'معاينة التذكير' : 'Reminder Preview'}</h4>
              <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                {isAr 
                  ? `سيتم تنبيهك كل ${settings.timeReminderInterval} دقيقة لتحديث البيانات.` 
                  : `You will be reminded every ${settings.timeReminderInterval} minutes to update data.`}
              </p>
            </div>
            <button 
              onClick={() => soundService.playSuccess(settings.timeReminderSound, settings.customTimeReminderSound)}
              className="neu-button px-6 py-2 rounded-xl text-indigo-600 font-black text-[10px] flex items-center gap-2"
            >
              <PlayCircle size={14} /> {t('testSound')}
            </button>
          </div>
        </div>
      </section>

      {/* Pre-Notification Section */}
      <section className="neu-flat p-6 rounded-[32px] space-y-6">
        <div className="flex items-center justify-between border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3 text-orange-500">
            <BellRing size={24} />
            <h2 className="text-lg font-black text-gray-700">{t('preNotification')}</h2>
          </div>
          <button 
            onClick={() => updateSettings({ preNotification: { ...settings.preNotification, enabled: !settings.preNotification.enabled } })}
            className={`w-12 h-6 rounded-full transition-all relative ${settings.preNotification.enabled ? 'bg-orange-500' : 'bg-gray-300'}`}
          >
            <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${settings.preNotification.enabled ? (isAr ? 'left-1' : 'right-1') : (isAr ? 'left-7' : 'right-7')}`} />
          </button>
        </div>

        <AnimatePresence>
          {settings.preNotification.enabled && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
                <div className="space-y-6">
                  <div className="space-y-4">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('preAlertTime')}</label>
                    <div className="flex items-center gap-4">
                      <input 
                        type="range" min="1" max="30" value={settings.preNotification.timeBefore}
                        onChange={(e) => updateSettings({ preNotification: { ...settings.preNotification, timeBefore: parseInt(e.target.value) } })}
                        className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
                      />
                      <span className="text-sm font-black text-gray-700 min-w-[60px] text-center">
                        {settings.preNotification.timeBefore} {t('minutes')}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{t('preAlertSound')}</label>
                    <div className="grid grid-cols-3 gap-2">
                      {soundOptions.map((opt) => (
                        <button
                          key={`pre-${opt.id}`}
                          onClick={() => updateSettings({ preNotification: { ...settings.preNotification, sound: opt.id } })}
                          className={`py-2 px-1 rounded-xl text-[9px] font-black transition-all ${
                            settings.preNotification.sound === opt.id ? 'neu-inset text-orange-600' : 'neu-button text-gray-400'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <button 
                      onClick={() => preFileInputRef.current?.click()}
                      className="w-full py-2 neu-button rounded-xl text-[9px] font-black text-gray-500 flex items-center justify-center gap-2"
                    >
                      <Upload size={12} /> {t('uploadCustom')}
                    </button>
                    <input type="file" ref={preFileInputRef} className="hidden" accept="audio/*" onChange={handlePreSoundUpload} />
                  </div>
                </div>

                <div className="neu-inset p-6 rounded-[24px] flex flex-col items-center justify-center text-center space-y-4">
                  <div className="p-4 bg-orange-50 rounded-full text-orange-500 shadow-inner">
                    <AlertCircle size={32} />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-gray-700 mb-1">{t('preAlertPreview')}</h4>
                    <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                      {t('preAlertDescription', { time: settings.preNotification.timeBefore })}
                    </p>
                  </div>
                  <button 
                    onClick={() => soundService.playSuccess(settings.preNotification.sound, settings.preNotification.customSound)}
                    className="neu-button px-6 py-2 rounded-xl text-orange-600 font-black text-[10px] flex items-center gap-2"
                  >
                    <PlayCircle size={14} /> {t('testSound')}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
};

export default SoundSettings;
