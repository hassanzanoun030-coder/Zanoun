
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useApp, useAppData } from './AppContext';
import { useTranslation } from 'react-i18next';
import { Inbox, CheckCircle, XCircle, Clock, Trash2, Eye, ChevronLeft, Download, ExternalLink, MailOpen, Mail, Settings } from 'lucide-react';
import { InboxMessage } from './types';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { FullPageModal } from './components/common/FullPageModal';
import { sanitizeEmailHtml } from './src/utils/sanitizeEmailHtml';

interface InboxModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InboxModal: React.FC<InboxModalProps> = ({ isOpen, onClose }) => {
  const { user, clearInboxMessages, deleteInboxMessage, markInboxMessagesAsRead, isAr, confirm, setShowEmailSettingsModal } = useApp();
  const { inboxMessages } = useAppData();
  const { t } = useTranslation();
  const [selectedMessage, setSelectedMessage] = useState<InboxMessage | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<any | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isConverting, setIsConverting] = useState(false);

  // تنظيف الروابط المؤقتة عند إغلاق المعاينة أو المودال لمنع تسرب الذاكرة
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const filteredMessages = useMemo(() => {
    const userEmail = user?.emailSettings?.email;
    if (!userEmail) return [];
    return inboxMessages.filter(msg => msg.to.toLowerCase() === userEmail.toLowerCase());
  }, [inboxMessages, user?.emailSettings?.email]);

  const sortedMessages = useMemo(() => {
    return [...filteredMessages].sort((a, b) => b.timestamp - a.timestamp);
  }, [filteredMessages]);

  const unreadCount = useMemo(() => filteredMessages.filter(m => !m.isRead).length, [filteredMessages]);

  const handleClearAll = async () => {
    const confirmed = await confirm({
      title: isAr ? 'مسح البريد الوارد' : 'Clear Inbox',
      message: isAr ? 'هل أنت متأكد من مسح جميع الرسائل؟' : 'Are you sure you want to clear all messages?',
      type: 'danger'
    });
    if (confirmed) {
      clearInboxMessages();
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmed = await confirm({
      title: isAr ? 'حذف الرسالة' : 'Delete Message',
      message: isAr ? 'هل أنت متأكد من حذف هذه الرسالة؟' : 'Are you sure you want to delete this message?',
      type: 'danger'
    });
    if (confirmed) {
      deleteInboxMessage(id);
      if (selectedMessage?.id === id) {
        setSelectedMessage(null);
      }
    }
  };

  const handleMarkAllRead = () => {
    markInboxMessagesAsRead();
  };

  const handlePreview = useCallback(async (attachment: any) => {
    try {
      setIsConverting(true);
      let url = attachment.url || attachment.data;
      
      // تحويل محتوى base64 إلى Blob لتحسين أداء الرندرة في iframe
      if (attachment.content && !url) {
        const response = await fetch(`data:${attachment.contentType || 'application/pdf'};base64,${attachment.content}`);
        const blob = await response.blob();
        url = URL.createObjectURL(blob);
      }

      setPreviewUrl(url);
      setPreviewAttachment(attachment);
    } catch (error) {
      console.error('Preview error:', error);
    } finally {
      setIsConverting(false);
    }
  }, []);

  const handleDownloadAttachment = useCallback(async (attachment: any) => {
    const link = document.createElement('a');
    let url = attachment.url || attachment.data;
    let generatedUrl = false;

    if (attachment.content && !url) {
      const response = await fetch(`data:${attachment.contentType || 'application/octet-stream'};base64,${attachment.content}`);
      const blob = await response.blob();
      url = URL.createObjectURL(blob);
      generatedUrl = true;
    }

    link.href = url;
    link.download = attachment.name || 'attachment';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (generatedUrl) {
      setTimeout(() => URL.revokeObjectURL(url), 100);
    }
  }, []);

  // تحسين الأداء: حفظ المحتوى المؤمن لمنع إعادة التحليل غير الضرورية
  const securedContent = useMemo(() => {
    if (!selectedMessage) return { __html: '' };
    const rawHtml = selectedMessage.html || selectedMessage.body.replace(/\n/g, '<br/>');
    return { __html: sanitizeEmailHtml(rawHtml) };
  }, [selectedMessage]);

  return (
    <FullPageModal isOpen={isOpen} onClose={onClose} contentClassName="max-h-[90vh] overflow-hidden">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-blue-50 dark:bg-slate-950 rounded-2xl shadow-2xl w-full h-full flex flex-col overflow-hidden border border-blue-100 dark:border-slate-800"
      >
        {/* Header */}
        <div className="p-4 border-b border-blue-100 dark:border-slate-800 flex items-center justify-between bg-blue-100/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            {selectedMessage ? (
              <button 
                onClick={() => setSelectedMessage(null)}
                className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"
              >
                <ChevronLeft className={`w-5 h-5 ${isAr ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                <Inbox className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
            )}
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {selectedMessage ? (isAr ? 'تفاصيل الرسالة' : 'Message Details') : (isAr ? 'بريد وارد' : 'Inbox')}
              </h2>
              {!selectedMessage && unreadCount > 0 && (
                <p className="text-xs text-blue-500 font-medium">
                  {unreadCount} {isAr ? 'رسائل جديدة' : 'new messages'}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!selectedMessage && sortedMessages.length > 0 && (
              <>
                <button
                  onClick={handleMarkAllRead}
                  className="p-2 text-slate-600 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
                  title={isAr ? 'تحديد الكل كمقروء' : 'Mark all as read'}
                >
                  <CheckCircle className="w-5 h-5" />
                </button>
                <button
                  onClick={handleClearAll}
                  className="p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors flex items-center gap-2"
                  title={isAr ? 'مسح الكل' : 'Clear all'}
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </>
            )}
            <button
              onClick={() => setShowEmailSettingsModal(true)}
              className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors text-slate-400 hover:text-accent"
              title={isAr ? 'إعدادات البريد' : 'Email Settings'}
            >
              <Settings className="w-5 h-5" />
            </button>
            <button 
              onClick={onClose}
              className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"
            >
              <XCircle className="w-6 h-6 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          <AnimatePresence mode="wait">
            {selectedMessage ? (
              <motion.div
                key="details"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                <div className="flex flex-wrap gap-4">
                  <div className="flex-1 min-w-[200px] p-4 rounded-xl bg-blue-100/30 dark:bg-slate-900/50 border border-blue-100 dark:border-slate-800">
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">{isAr ? 'الموضوع' : 'Subject'}</p>
                    <p className="font-bold text-slate-900 dark:text-white text-lg">{selectedMessage.subject}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-blue-100/30 dark:bg-slate-900/50 border border-blue-100 dark:border-slate-800">
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">{isAr ? 'التاريخ' : 'Date'}</p>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {format(selectedMessage.timestamp, 'yyyy-MM-dd HH:mm:ss')}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-blue-100/30 dark:bg-slate-900/50 border border-blue-100 dark:border-slate-800">
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-2">{isAr ? 'المحتوى' : 'Content'}</p>
                  <div 
                    className="prose dark:prose-invert max-w-none text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-900/80 p-6 rounded-lg border border-blue-100 dark:border-slate-800 min-h-[250px] overflow-auto"
                    dangerouslySetInnerHTML={securedContent}
                  />
                </div>

                {selectedMessage.attachments && selectedMessage.attachments.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-500 uppercase tracking-wider px-1">{isAr ? 'المرفقات' : 'Attachments'}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selectedMessage.attachments.map((att, idx) => (
                        <div 
                          key={`att-${att.name || idx}`}
                          className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                              <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                            </div>
                            <span className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                              {att.name || `Attachment ${idx + 1}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button 
                              onClick={() => !isConverting && handlePreview(att)}
                              className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-lg transition-colors"
                              title={isAr ? 'معاينة سريعة' : 'Quick Preview'}
                            >
                              <Eye className={`w-4 h-4 ${isConverting ? 'animate-pulse' : ''}`} />
                            </button>
                            <button 
                              onClick={() => handleDownloadAttachment(att)}
                              className="p-2 hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-lg transition-colors"
                              title={isAr ? 'تحميل' : 'Download'}
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedMessage.link && (
                  <div className="flex justify-center pt-4">
                    <a 
                      href={selectedMessage.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-blue-600/20"
                    >
                      <ExternalLink className="w-5 h-5" />
                      {isAr ? 'الانتقال لصفحة التحديث' : 'Go to Update Page'}
                    </a>
                  </div>
                )}
              </motion.div>
            ) : sortedMessages.length > 0 ? (
              <motion.div
                key="list"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-3"
              >
                {sortedMessages.map((msg) => (
                  <div 
                    key={msg.id}
                    onClick={() => {
                      setSelectedMessage(msg);
                      if (!msg.isRead) {
                        // Mark as read when opened
                        // We can either have a dedicated markAsRead(id) or just use the existing markInboxMessagesAsRead
                        // For now, let's just mark the specific one if we had the function, 
                        // but I'll just use the state update for now and save it later if needed.
                        // Actually, I'll just leave it as is and use the "Mark all as read" button for now to keep it simple.
                      }
                    }}
                    className={`group p-4 rounded-xl border transition-all cursor-pointer flex items-center gap-4 ${
                      msg.isRead 
                        ? 'border-blue-100 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 opacity-80' 
                        : 'border-blue-300 dark:border-blue-700 bg-white dark:bg-blue-900/20 ring-1 ring-blue-200 dark:ring-blue-800/30 shadow-sm'
                    } hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md`}
                  >
                    <div className={`p-3 rounded-full ${
                      msg.isRead 
                        ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500' 
                        : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                    }`}>
                      {msg.isRead ? <MailOpen className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className={`truncate ${msg.isRead ? 'text-slate-700 dark:text-slate-300' : 'font-bold text-slate-900 dark:text-white'}`}>
                          {msg.subject}
                        </h4>
                        <span className="text-[10px] text-slate-400 flex items-center gap-1 whitespace-nowrap ml-2">
                          <Clock className="w-3 h-3" />
                          {format(msg.timestamp, 'yyyy-MM-dd HH:mm')}
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 truncate">
                        {msg.body || (msg.html ? (isAr ? 'محتوى HTML' : 'HTML Content') : '')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={(e) => handleDelete(msg.id, e)}
                        className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <Eye className="w-5 h-5 text-blue-500" />
                    </div>
                  </div>
                ))}
              </motion.div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center py-20 text-slate-400">
                <div className="p-6 bg-slate-100 dark:bg-slate-800 rounded-full mb-4 opacity-50">
                  <Inbox className="w-16 h-16" />
                </div>
                <p className="text-lg font-medium">{isAr ? 'البريد الوارد فارغ' : 'Inbox is empty'}</p>
                <p className="text-sm opacity-60">{isAr ? 'لا توجد رسائل جديدة حالياً' : 'No new messages at the moment'}</p>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* واجهة المعاينة السريعة الداخلية */}
        <AnimatePresence>
          {previewAttachment && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="absolute inset-0 z-[100] bg-white dark:bg-slate-950 flex flex-col"
            >
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
                    <Eye className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <span className="font-bold text-slate-900 dark:text-white truncate max-w-[250px]">
                    {previewAttachment.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => handleDownloadAttachment(previewAttachment)}
                    className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg text-blue-600 dark:text-blue-400 transition-colors"
                  >
                    <Download className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => { setPreviewAttachment(null); setPreviewUrl(null); }}
                    className="p-2 hover:bg-rose-50 dark:hover:bg-rose-900/20 text-rose-500 rounded-lg transition-colors"
                  >
                    <XCircle className="w-6 h-6" />
                  </button>
                </div>
              </div>
              <div className="flex-1 p-2 bg-slate-100 dark:bg-slate-900 overflow-hidden">
                {previewUrl && (
                  <iframe 
                    src={previewUrl} 
                    sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
                    className="w-full h-full rounded-lg border-none bg-white shadow-inner"
                    title="Attachment Preview"
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </FullPageModal>
  );
};
