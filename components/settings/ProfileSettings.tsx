import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../AppContext';
import { 
  Fingerprint, 
  User as UserIcon, 
  Key, 
  ShieldCheck, 
  Save, 
  RefreshCw 
} from 'lucide-react';
import { dbService } from '../../dbService';
import { soundService } from '../../soundService';
import { toast } from 'sonner';

const ProfileSettings: React.FC = () => {
  const { t } = useTranslation(['common', 'settings']);
  const { settings, user, setUser } = useApp();

  const [profileUsername, setProfileUsername] = useState(user?.username || '');
  const [profilePassword, setProfilePassword] = useState('');
  const [confirmProfilePassword, setConfirmProfilePassword] = useState('');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!profileUsername) {
      toast.error(t('usernameRequired'));
      return;
    }
    if (profilePassword && profilePassword !== confirmProfilePassword) {
      toast.error(t('passwordsDoNotMatch'));
      return;
    }

    setIsUpdatingProfile(true);
    const success = await dbService.updateCurrentProfile(user.id, profileUsername, profilePassword || undefined);
    
    if (success) {
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
      toast.success(t('updateSuccess'));
      setProfilePassword('');
      setConfirmProfilePassword('');
      setUser({ ...user, username: profileUsername });
    } else {
      toast.error(t('updateFailed'));
    }
    setIsUpdatingProfile(false);
  };

  return (
    <section className="neu-flat p-6 rounded-[32px] space-y-6">
      <div className="flex items-center gap-3 text-emerald-600 border-b border-gray-100 pb-3">
        <Fingerprint size={24} />
        <h2 className="text-lg font-black text-gray-700">{t('personalAccount')}</h2>
      </div>

      <form onSubmit={handleUpdateProfile} className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('username')}</label>
          <div className="relative">
            <input 
              type="text"
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={profileUsername}
              onChange={(e) => setProfileUsername(e.target.value)}
              placeholder={`${t('username')}...`}
              required
            />
            <UserIcon className="absolute left-3 top-3 text-gray-300" size={14} />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('password')}</label>
          <div className="relative">
            <input 
              type="password"
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={profilePassword}
              onChange={(e) => setProfilePassword(e.target.value)}
              placeholder="••••••••"
            />
            <Key className="absolute left-3 top-3 text-gray-300" size={14} />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest px-1">{t('confirmPassword')}</label>
          <div className="relative">
            <input 
              type="password"
              className="w-full p-3 neu-inset rounded-xl outline-none border-none font-bold text-gray-700 text-xs"
              value={confirmProfilePassword}
              onChange={(e) => setConfirmProfilePassword(e.target.value)}
              placeholder="••••••••"
            />
            <ShieldCheck className="absolute left-3 top-3 text-gray-300" size={14} />
          </div>
        </div>
        <div className="md:col-span-3 flex justify-end">
           <button 
            type="submit"
            disabled={isUpdatingProfile}
            className="px-8 py-2.5 neu-button rounded-xl text-emerald-600 font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md"
           >
             {isUpdatingProfile ? <RefreshCw className="animate-spin" size={14} /> : <Save size={14} />}
             {t('updateProfile')}
           </button>
        </div>
      </form>
    </section>
  );
};

export default ProfileSettings;
