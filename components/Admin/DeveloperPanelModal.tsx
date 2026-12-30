import React, { useState } from 'react';
import { useApp } from '../../AppContext';
import { motion } from 'framer-motion';
import DeveloperSettingsTab from '../settings/DeveloperSettingsTab';
import { X } from 'lucide-react';
import { FullPageModal } from '../common/FullPageModal';
import { fetchApi } from '../../src/services/api';

const DeveloperPanelModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const { settings, prompt } = useApp();
  const [authorized, setAuthorized] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  const checkPassword = async () => {
    const isAr = settings.language === 'ar';
    const password = await prompt({
      title: isAr ? 'دخول المطور' : 'Developer Login',
      message: isAr ? 'يرجى إدخال كلمة سر المطور' : 'Please enter developer password',
      placeholder: '********',
        inputType: 'password',
      required: true
    });

    if (password === null) return false;

    setIsVerifying(true);
    try {
      const response = await fetchApi('/api/developer/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok && result.success === true) {
        setAuthorized(true);
        return true;
      }

      if (response.status === 503 || result.code === 'DEVELOPER_PASSWORD_NOT_CONFIGURED') {
        alert(isAr
          ? 'لم يتم إعداد كلمة مرور المطور على الخادم. اضبط DEVELOPER_PANEL_PASSWORD ثم أعد تشغيل الخادم.'
          : 'The developer password is not configured on the server. Set DEVELOPER_PANEL_PASSWORD and restart the server.');
      } else if (response.status === 429) {
        alert(isAr
          ? 'محاولات كثيرة. يرجى الانتظار 15 دقيقة قبل المحاولة مرة أخرى.'
          : 'Too many attempts. Please wait 15 minutes before trying again.');
      } else if (response.status === 401) {
        alert(isAr ? 'كلمة السر غير صحيحة' : 'Incorrect password');
      } else {
        alert(isAr
          ? 'تعذر التحقق من كلمة المرور بسبب خطأ في الخادم.'
          : 'The server could not verify the password.');
      }

      return false;
    } catch (error) {
      console.error('Developer password verification failed:', error);
      alert(isAr
        ? 'تعذر الاتصال بالخادم للتحقق من كلمة المرور.'
        : 'Could not connect to the server to verify the password.');
      return false;
    } finally {
      setIsVerifying(false);
    }
  };

  const handleOpen = async () => {
    if (!authorized) {
      const ok = await checkPassword();
      if (!ok) return;
    }
  };

  if (!isOpen) return null;

  return (
    <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-w-3xl overflow-hidden">
      <motion.div
        initial={{ scale: 0.98, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full h-full bg-white rounded-[32px] shadow-lg overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold">Developer Panel</h3>
          <button onClick={onClose} className="p-2">
            <X />
          </button>
        </div>

        {!authorized ? (
          <div className="p-6">
            <p className="mb-4 text-sm text-gray-600">This area is protected. Click continue to enter developer password.</p>
            <div className="flex gap-2">
              <button
                onClick={handleOpen}
                disabled={isVerifying}
                className="px-4 py-2 bg-blue-600 text-white rounded"
              >
                {isVerifying
                  ? (settings.language === 'ar' ? 'جارٍ التحقق...' : 'Verifying...')
                  : (settings.language === 'ar' ? 'متابعة' : 'Continue')}
              </button>
              <button onClick={onClose} className="px-4 py-2 bg-gray-200 rounded">Cancel</button>
            </div>
          </div>
        ) : (
          <div>
            <DeveloperSettingsTab />
          </div>
        )}
      </motion.div>
    </FullPageModal>
  );
};

export default DeveloperPanelModal;
