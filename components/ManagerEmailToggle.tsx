
import React from 'react';
import { useApp } from '../AppContext';
import { Mail, MailX } from 'lucide-react';
import { toast } from 'sonner';
import { soundService } from '../soundService';

interface ManagerEmailToggleProps {
  size?: number;
  className?: string;
}

const ManagerEmailToggle: React.FC<ManagerEmailToggleProps> = ({ size = 16, className = "" }) => {
  const { settings, updateSettings, isAr, user } = useApp();

  if (user?.role !== 'hassan') return null;

  return (
    <button 
      onClick={() => {
        updateSettings({ stopSendingToManager: !settings.stopSendingToManager });
        soundService.playActive();
        toast.info(isAr 
          ? (settings.stopSendingToManager ? 'تم تفعيل إرسال الإيميلات للمديرين' : 'تم إيقاف إرسال الإيميلات للمديرين')
          : (settings.stopSendingToManager ? 'Manager emails enabled' : 'Manager emails stopped')
        );
      }}
      className={`p-2 neu-button rounded-xl transition-all relative ${settings.stopSendingToManager ? 'text-red-500 shadow-[0_0_10px_rgba(239,68,68,0.3)]' : 'text-gray-400 hover:text-red-500'} ${className}`}
      title={isAr ? (settings.stopSendingToManager ? 'تفعيل الإرسال للمدير' : 'إيقاف الإرسال للمدير') : (settings.stopSendingToManager ? 'Enable sending to manager' : 'Stop sending to manager')}
    >
      {settings.stopSendingToManager ? <MailX size={size} /> : <Mail size={size} />}
    </button>
  );
};

export default ManagerEmailToggle;
