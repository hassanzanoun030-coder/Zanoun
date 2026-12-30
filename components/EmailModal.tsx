
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { X, Send, Mail, Paperclip, User, FileText, Eye } from 'lucide-react';
import { useApp } from '../AppContext';
import { FullPageModal } from './common/FullPageModal';
import { sanitizeEmailHtml } from '../src/utils/sanitizeEmailHtml';

interface EmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (recipient: string, subject: string, body: string) => Promise<void>;
  initialRecipient: string;
  initialBody?: string;
  subject: string;
  attachmentName: string;
  previewUrl?: string;
}

const LoadingSpinner = ({ className, size }: { className?: string, size?: number }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    width={size || 24} 
    height={size || 24} 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    className={className}
  >
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </svg>
);

const EmailModal: React.FC<EmailModalProps> = ({ 
  isOpen, 
  onClose, 
  onSend, 
  initialRecipient, 
  initialBody,
  subject, 
  attachmentName,
  previewUrl
}) => {
  const { settings, isAr } = useApp();
  const { t } = useTranslation();
  const [recipient, setRecipient] = useState(initialRecipient);
  const [emailSubject, setEmailSubject] = useState(subject);
  const [body, setBody] = useState(initialBody || t('emailDefaultBody'));
  const [isSending, setIsSending] = useState(false);

  const handleSend = () => {
    if (!recipient) return;
    // We don't await here to close the modal immediately
    // The parent onSend should handle its own loading/error states if needed via toasts
    onSend(recipient, emailSubject, body).catch(error => {
      console.error('Failed to send email in background:', error);
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="h-[90vh] p-0 overflow-hidden">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0, y: -20 }} 
            animate={{ scale: 1, opacity: 1, y: 0 }} 
            exit={{ scale: 0.9, opacity: 0, y: -20 }}
            className="neu-flat w-full h-full rounded-[40px] p-10 relative overflow-hidden flex flex-col bg-white mb-10"
          >
            <div className="flex justify-between items-center mb-8 border-b border-gray-100 pb-4 shrink-0">
              <h3 className="text-2xl font-black text-gray-700 flex items-center gap-3">
                <Mail className="text-blue-500" />
                {t('sendEmail')}
              </h3>
              <button onClick={onClose} className="neu-button p-3 rounded-xl text-gray-400 hover:text-red-500 transition-colors">
                <X size={24} />
              </button>
            </div>

            <div className="flex-1 flex gap-8 min-h-0">
              {/* Left Side: Form */}
              <div className="w-1/3 space-y-6 flex flex-col">
                {/* From */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                    <User size={12} /> {t('fromSender')}
                  </label>
                  <div className="w-full p-4 neu-inset rounded-2xl bg-gray-50/50 text-gray-500 font-bold text-sm">
                    {settings.systemEmail || 'zanounsystems@gmail.com'}
                  </div>
                  {(settings.systemEmail || '').toLowerCase().includes('gmail.com') && (
                    <div className="px-2 py-1 bg-amber-50 border border-amber-100 rounded-lg">
                      <p className="text-[8px] font-bold text-amber-600 leading-tight">
                        {isAr 
                          ? '⚠️ إذا فشل الإرسال، يرجى التأكد من صحة كلمة المرور أو استخدام "كلمة سر تطبيقات" وفك حظر الحساب من إعدادات المطور.' 
                          : '⚠️ If sending fails, ensure your password is correct or use an "App Password" and unlock the account in Developer Settings.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* To */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                    <Mail size={12} /> {t('toRecipient')}
                  </label>
                  <input 
                    type="email"
                    className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-blue-600 border-none focus:ring-2 focus:ring-blue-400/20 transition-all"
                    value={recipient}
                    onChange={e => setRecipient(e.target.value)}
                    placeholder="zanounsystems@gmail.com"
                  />
                </div>

                {/* Subject */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                    <FileText size={12} /> {isAr ? 'الموضوع' : 'Subject'}
                  </label>
                  <input 
                    className="w-full p-4 neu-inset rounded-2xl outline-none font-bold text-gray-700 border-none focus:ring-2 focus:ring-blue-400/20 transition-all"
                    value={emailSubject} 
                    onChange={e => setEmailSubject(e.target.value)} 
                  />
                </div>

                {/* Body */}
                <div className="space-y-2 flex-1 flex flex-col min-h-0">
                  <label className="text-[10px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
                    <Mail size={12} /> {isAr ? 'محتوى الرسالة' : 'Message Body'}
                  </label>
                  <textarea 
                    className="w-full flex-1 p-4 neu-inset rounded-2xl outline-none font-medium text-gray-600 border-none focus:ring-2 focus:ring-blue-400/20 transition-all resize-none custom-scrollbar"
                    value={body} 
                    onChange={e => setBody(e.target.value)} 
                  />
                </div>

                <div className="flex-1" />

                <div className="space-y-4">
                  <button 
                    onClick={handleSend}
                    disabled={isSending || !recipient}
                    className={`w-full p-5 rounded-[25px] font-black text-xl flex items-center justify-center gap-3 transition-all ${
                      isSending ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'neu-button text-blue-600 hover:scale-[1.02] active:scale-95'
                    }`}
                  >
                    {isSending ? (
                      <LoadingSpinner className="animate-spin" size={24} />
                    ) : (
                      <>
                        <Send size={24} />
                        {t('sendNow')}
                      </>
                    )}
                  </button>
                  <button 
                    onClick={onClose} 
                    className="w-full p-5 neu-button rounded-[25px] text-gray-400 font-black text-xl hover:text-red-500 transition-colors"
                  >
                    {t('cancel')}
                  </button>
                </div>
              </div>

              {/* Right Side: Preview */}
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between mb-2 px-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase flex items-center gap-2">
                    <Eye size={12} /> {t('filePreview')}
                  </label>
                  <span className="text-[10px] font-bold text-blue-500 bg-blue-50 px-2 py-1 rounded-md">
                    {attachmentName}
                  </span>
                </div>
                <div className="flex-1 neu-inset rounded-3xl overflow-hidden bg-gray-100 relative">
                  {previewUrl ? (
                    <iframe 
                      src={previewUrl} 
                      className="w-full h-full border-none"
                      title="PDF Preview"
                    />
                  ) : body ? (
                    <div className="w-full h-full bg-white p-8 overflow-y-auto custom-scrollbar">
                      <div dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(body) }} />
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 gap-4">
                      <div className="animate-pulse bg-gray-200 p-8 rounded-full">
                        <FileText size={48} />
                      </div>
                      <p className="font-bold">{t('preparingPreview')}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </FullPageModal>
      )}
    </AnimatePresence>
  );
};

export default EmailModal;
