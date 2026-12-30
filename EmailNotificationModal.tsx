
import React, { useState } from 'react';
import { useApp, useAppData } from './AppContext';
import { useTranslation } from 'react-i18next';
import { Mail, CheckCircle, XCircle, Clock, Trash2, Eye, ChevronLeft, Download, ExternalLink, FileText } from 'lucide-react';
import { EmailLog, UserPermissions } from './types';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { FullPageModal } from './components/common/FullPageModal';
import { sanitizeEmailHtml } from './src/utils/sanitizeEmailHtml';

interface EmailNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EmailNotificationModal: React.FC<EmailNotificationModalProps> = ({ isOpen, onClose }) => {
  const { clearEmailLogs, isAr, user, setActiveTab } = useApp();
  const { emailLogs } = useAppData();
  const { t } = useTranslation();
  const [selectedEmail, setSelectedEmail] = useState<EmailLog | null>(null);

  if (!isOpen) return null;

  const handleDownload = (attachment: any) => {
    try {
      const byteCharacters = atob(attachment.content);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: attachment.contentType || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download error:', error);
    }
  };

  const handleNavigate = (link: string) => {
    if (!user) return;
    
    // Check if the link is a valid tab and user has permission
    const permissions = user.permissions as any;
    if (permissions[link] && permissions[link] !== 'none') {
      setActiveTab(link);
      onClose();
    } else {
      // If it's not a direct tab name, maybe it's a sub-tab or special link
      // For now, assume it's a tab name as per common pattern in this app
      setActiveTab(link);
      onClose();
    }
  };

  const filteredLogs = emailLogs.filter(log => {
    const permissions = user?.permissions as UserPermissions;
    if (!permissions) return false;
    const category = log.category as keyof UserPermissions;
    if (category && permissions[category] === 'none') return false;
    return true;
  });

  const sortedLogs = [...filteredLogs].sort((a, b) => b.timestamp - a.timestamp);

  return (
    <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-h-[90vh] overflow-hidden">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="user-messages-modal bg-white rounded-2xl shadow-2xl w-full h-full flex flex-col overflow-hidden border"
      >
        {/* Header */}
        <div className="user-messages-modal__header p-4 border-b flex items-center justify-between">
          <div className="flex items-center gap-3">
            {selectedEmail ? (
              <button 
                onClick={() => setSelectedEmail(null)}
                className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"
              >
                <ChevronLeft className={`w-5 h-5 ${isAr ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              <div className="p-2 bg-white/15 rounded-lg">
                <Mail className="w-5 h-5 text-[var(--zanoun-gold)]" />
              </div>
            )}
            <h2 className="user-messages-modal__title text-xl font-bold">
              {selectedEmail ? t('emailDetails') : (isAr ? 'رسائل المستخدم' : 'User Messages')}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {!selectedEmail && filteredLogs.length > 0 && (
              <button
                onClick={() => {
                  if (window.confirm(t('confirmClearLogs'))) {
                    clearEmailLogs();
                  }
                }}
                className="p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors flex items-center gap-2"
                title={t('clearLogs')}
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
            <button 
              onClick={onClose}
              className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"
            >
              <XCircle className="w-6 h-6 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="user-messages-modal__content flex-1 overflow-y-auto p-4">
          <AnimatePresence mode="wait">
            {selectedEmail ? (
              <motion.div
                key="details"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">{t('recipient')}</p>
                    <p className="font-medium text-slate-900 dark:text-white">{selectedEmail.to}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">{t('date')}</p>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {format(selectedEmail.timestamp, 'yyyy-MM-dd HH:mm:ss')}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">{t('subject')}</p>
                  <p className="font-bold text-slate-900 dark:text-white">{selectedEmail.subject}</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-2">{t('content')}</p>
                  <div 
                    className="prose dark:prose-invert max-w-none text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-700 min-h-[200px]"
                    dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(selectedEmail.body) }}
                  />
                </div>

                {selectedEmail.attachments && selectedEmail.attachments.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-3">{isAr ? 'المرفقات' : 'Attachments'}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selectedEmail.attachments.map((att, idx) => (
                        <div key={`att-${att.name || idx}`} className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 group">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2 bg-[var(--zanoun-primary-soft)] rounded-lg text-[var(--zanoun-primary)]">
                              <FileText className="w-4 h-4" />
                            </div>
                            <span className="text-sm font-medium truncate text-slate-700 dark:text-slate-300">{att.name}</span>
                          </div>
                          <button 
                            onClick={() => handleDownload(att)}
                            className="p-2 text-slate-500 hover:text-[var(--zanoun-primary)] hover:bg-[var(--zanoun-primary-soft)] rounded-lg transition-all"
                            title={isAr ? 'تحميل' : 'Download'}
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedEmail.link && (
                  <div className="flex justify-center pt-4">
                    <button
                      onClick={() => handleNavigate(selectedEmail.link!)}
                      className="flex items-center gap-2 px-6 py-3 bg-[var(--zanoun-primary)] hover:bg-[var(--zanoun-primary-hover)] text-white rounded-xl font-bold shadow-lg transition-all active:scale-95"
                    >
                      <ExternalLink className="w-5 h-5" />
                      <span>{isAr ? 'الانتقال للصفحة المرتبطة' : 'Go to Linked Page'}</span>
                    </button>
                  </div>
                )}

                {selectedEmail.status === 'failure' && (
                  <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800">
                    <p className="text-xs text-rose-500 uppercase tracking-wider mb-1">{t('error')}</p>
                    <p className="text-rose-700 dark:text-rose-300 font-mono text-sm">{selectedEmail.errorMessage}</p>
                  </div>
                )}
              </motion.div>
            ) : sortedLogs.length > 0 ? (
              <motion.div
                key="list"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-3"
              >
                {sortedLogs.map((log) => (
                  <div 
                    key={log.id}
                    onClick={() => setSelectedEmail(log)}
                    className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[var(--zanoun-primary)] hover:bg-[var(--zanoun-primary-soft)] transition-all cursor-pointer flex items-center gap-4"
                  >
                    <div className={`p-2 rounded-full ${log.status === 'success' ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400'}`}>
                      {log.status === 'success' ? <CheckCircle className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className="font-bold text-slate-900 dark:text-white truncate">{log.subject}</h4>
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {format(log.timestamp, 'HH:mm')}
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 truncate">{log.to}</p>
                    </div>
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                      <Eye className="w-5 h-5 text-[var(--zanoun-primary)]" />
                    </div>
                  </div>
                ))}
              </motion.div>
            ) : (
              <div className="user-messages-modal__empty h-full min-h-[260px] flex flex-col items-center justify-center py-12 text-center">
                <div className="user-messages-modal__empty-icon mb-5 rounded-2xl p-5">
                  <Mail className="h-12 w-12" />
                </div>
                <p className="user-messages-modal__empty-title text-lg font-bold">{t('noEmailsSent')}</p>
                <p className="user-messages-modal__empty-description mt-1 text-sm">
                  {isAr ? 'ستظهر هنا الرسائل المرسلة إلى حسابك.' : 'Messages sent to your account will appear here.'}
                </p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </FullPageModal>
  );
};
