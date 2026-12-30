
import React, { useState } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Lock, ArrowRight, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';

interface SettingsPasswordGateProps {
  onAuthorized: () => void;
}

const SettingsPasswordGate: React.FC<SettingsPasswordGateProps> = ({ onAuthorized }) => {
  const { t } = useTranslation();
  const { settings, isAr } = useApp();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === settings.settingsPassword) {
      onAuthorized();
    } else {
      setError(true);
      setPassword('');
      // Reset error after a shake animation
      setTimeout(() => setError(false), 500);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full neu-flat rounded-3xl p-8 text-center"
      >
        <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-inner">
          <ShieldCheck size={40} />
        </div>
        
        <h2 className="text-2xl font-black text-gray-900 mb-2">{t('settings_protection')}</h2>
        <p className="text-gray-500 text-sm mb-8 font-bold uppercase tracking-widest px-4">
          {t('enter_password_to_access_settings')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <motion.div 
            animate={error ? { x: [-10, 10, -10, 10, 0] } : {}}
            className="relative"
          >
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-gray-400">
              <Lock size={18} />
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="•••••"
              className={`w-full pl-12 pr-4 py-4 neu-inset rounded-2xl text-center text-2xl tracking-[0.5em] font-black focus:outline-none transition-all ${
                error ? 'border-2 border-red-500 text-red-600' : 'text-blue-600'
              }`}
              autoFocus
            />
          </motion.div>

          <button
            type="submit"
            className="w-full py-4 neu-button rounded-2xl text-blue-600 font-black flex items-center justify-center gap-2 group active:scale-95 transition-all"
          >
            <span>{t('confirm')}</span>
            {isAr ? <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" /> : <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />}
          </button>
        </form>

        {error && (
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-red-500 text-xs font-black mt-4 uppercase tracking-widest"
          >
            {t('incorrect_password')}
          </motion.p>
        )}
      </motion.div>
    </div>
  );
};

export default SettingsPasswordGate;
