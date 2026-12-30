
import React, { useState, useMemo, useEffect } from 'react';
import { useApp, useAppData } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  Mail, 
  UserPlus, 
  Package, 
  ShoppingCart, 
  Users, 
  Search, 
  Trash2, 
  Eye, 
  CheckCircle, 
  XCircle, 
  Clock,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCcw,
  Send,
  ChevronRight as ChevronRightIcon,
  Settings,
  Trash
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { ar, enUS } from 'date-fns/locale';
import { EmailLog, UserPermissions } from '../types';
import { toast } from 'sonner';
import { soundService } from '../soundService';
import { sanitizeEmailHtml } from '../src/utils/sanitizeEmailHtml';

const Messages: React.FC = () => {
  const { t } = useTranslation();
  const { clearEmailLogs, deleteEmailLog, isAr, settings, updateSettings, confirm, prompt, sendAutomatedEmail, user, setUser, saveUser, refreshEmailLogs, saveSettingsAsDefault, messagesActiveTab, setMessagesActiveTab, setPageTitleContent, showEmailSettingsModal, setShowEmailSettingsModal } = useApp();
  const { emailLogs } = useAppData();
  
  const activeMainTab = messagesActiveTab;
  const setActiveMainTab = setMessagesActiveTab;
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEmail, setSelectedEmail] = useState<EmailLog | null>(null);

  useEffect(() => {
    setPageTitleContent(
      <div className="flex items-center gap-2 mx-auto print-hidden">
        <div
          className="flex items-center gap-2 px-4 py-1.5 rounded-xl font-black transition-all text-xs bg-accent text-white shadow-md"
        >
          <Send size={14} />
          <span>{isAr ? 'البريد الصادر' : 'Outgoing Mail'}</span>
        </div>
      </div>
    );
    return () => setPageTitleContent(null);
  }, [setPageTitleContent, isAr]);

  useEffect(() => {
    refreshEmailLogs();
  }, [refreshEmailLogs]);

  const dateLocale = isAr ? ar : enUS;

  const filteredLogs = useMemo(() => {
    return emailLogs
      .filter(log => {
        // Filter by category based on user permissions
        const category = log.category || 'general';
        const permissionMap: Record<string, keyof UserPermissions> = {
          'sales_reps': 'salesReps',
          'warehouse': 'inventory',
          'purchasing': 'purchasing',
          'clients': 'clients',
          'maintenance': 'maintenance',
          'general': 'messages',
          'costs': 'costs',
          'purchase_request': 'purchases',
          'operation_order': 'orders'
        };

        const permissionKey = permissionMap[category];
        // If user has 'none' permission for the page associated with this category, hide it
        if (permissionKey && user?.permissions[permissionKey] === 'none') {
          return false;
        }
        
        return true;
      })
      .filter(log => 
        log.to.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.body.toLowerCase().includes(searchTerm.toLowerCase())
      )
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [emailLogs, searchTerm, user]);

  const handleClearLogs = async () => {
    const confirmed = await confirm({
      title: isAr ? 'مسح السجلات' : 'Clear Logs',
      message: isAr ? 'هل أنت متأكد من مسح جميع السجلات؟' : 'Are you sure you want to clear all logs?',
      confirmText: isAr ? 'مسح الكل' : 'Clear All',
      type: 'danger'
    });
    if (confirmed) {
      await clearEmailLogs();
      toast.success(isAr ? 'تم مسح السجلات بنجاح' : 'Logs cleared successfully');
      soundService.playSuccess();
    }
  };

  const handleDeleteLog = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmed = await confirm({
      title: isAr ? 'حذف الرسالة' : 'Delete Message',
      message: isAr ? 'هل أنت متأكد من حذف هذه الرسالة؟' : 'Are you sure you want to delete this message?',
      confirmText: isAr ? 'حذف' : 'Delete',
      type: 'danger'
    });
    if (confirmed) {
      await deleteEmailLog(id);
      if (selectedEmail?.id === id) setSelectedEmail(null);
      toast.success(isAr ? 'تم حذف الرسالة بنجاح' : 'Message deleted successfully');
      soundService.playSuccess();
    }
  };

  const handleSetRetention = async () => {
    const days = await prompt({
      title: isAr ? 'تحديد مدة حفظ الرسائل' : 'Set Message Retention',
      message: isAr ? 'أدخل عدد الأيام لحفظ الرسائل (0 لعدم الحذف التلقائي):' : 'Enter number of days to keep messages (0 for no auto-delete):',
      placeholder: settings.autoDeleteMessagesDays?.toString() || '0'
    });

    if (days !== null) {
      const daysNum = parseInt(days);
      if (!isNaN(daysNum)) {
        updateSettings({ autoDeleteMessagesDays: daysNum });
        toast.success(isAr ? 'تم تحديث مدة الحفظ بنجاح' : 'Retention period updated successfully');
        soundService.playSuccess();
      }
    }
  };
  
  const handleResend = async (log: EmailLog) => {
    const useSameEmail = await confirm({
      title: isAr ? 'إعادة إرسال الرسالة' : 'Resend Message',
      message: isAr ? 'هل تريد الإرسال لنفس البريد الإلكتروني؟' : 'Do you want to send to the same email?',
      confirmText: isAr ? 'نفس البريد' : 'Same Email',
    });

    let targetEmail = log.to;
    if (!useSameEmail) {
      const newEmail = await prompt({
        title: isAr ? 'إرسال لبريد آخر' : 'Send to another email',
        message: isAr ? 'أدخل البريد الإلكتروني الجديد:' : 'Enter the new email address:',
        placeholder: 'example@mail.com',
        required: true
      });
      if (!newEmail) return;
      targetEmail = newEmail;
    }

    toast.info(isAr ? 'جاري إعادة الإرسال...' : 'Resending...');
    const result = await sendAutomatedEmail({
      to: targetEmail,
      subject: log.subject,
      html: log.body,
      category: log.category
    });

    if (result && (result as any).success) {
      toast.success(isAr ? 'تمت إعادة الإرسال بنجاح' : 'Resent successfully');
      soundService.playSuccess();
    }
  };

  return (
    <div className="flex-1 flex flex-col space-y-6 overflow-hidden">
      {/* Logs List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4 pr-2">
        {filteredLogs.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-text-dim neu-inset rounded-[32px]">
            <Mail size={48} className="mb-4 opacity-20" />
            <p className="font-black text-lg">{isAr ? 'لا توجد رسائل مرسلة بعد' : 'No messages sent yet'}</p>
          </div>
        ) : (
          filteredLogs.map((log) => (
            <motion.div
              layout
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              key={log.id}
              onClick={() => setSelectedEmail(log)}
              className="neu-flat p-5 rounded-[24px] cursor-pointer hover:scale-[1.01] transition-all border border-white/40 group"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className={`p-3 rounded-2xl ${log.status === 'success' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                    {log.status === 'success' ? <CheckCircle size={24} /> : <XCircle size={24} />}
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-gray-800 mb-1 group-hover:text-accent transition-colors">
                      {log.subject}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500 font-bold">
                      <div className="flex items-center gap-1">
                        <Users size={14} />
                        <span>{log.to}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock size={14} />
                        <span>{format(log.timestamp, 'PPpp', { locale: dateLocale })}</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      handleResend(log);
                    }}
                    className="p-2 rounded-xl neu-button text-blue-500 hover:scale-110 transition-all"
                    title={isAr ? 'إعادة إرسال' : 'Resend'}
                  >
                    <RotateCcw size={18} />
                  </button>
                  <button 
                    onClick={(e) => handleDeleteLog(log.id, e)}
                    className="p-2 rounded-xl neu-button text-red-500 hover:scale-110 transition-all"
                    title={isAr ? 'حذف' : 'Delete'}
                  >
                    <Trash2 size={18} />
                  </button>
                  <div className="p-2 rounded-xl neu-button text-accent">
                    <Eye size={18} />
                  </div>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
      
      {/* Outgoing Email Detail Modal */}
      <AnimatePresence>
        {selectedEmail && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[32px] w-full max-w-3xl max-h-[90vh] overflow-hidden shadow-2xl border border-white/20 flex flex-col"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-4">
                  <div className={`p-3 rounded-2xl ${selectedEmail.status === 'success' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                    {selectedEmail.status === 'success' ? <CheckCircle size={24} /> : <XCircle size={24} />}
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-gray-800">{isAr ? 'تفاصيل الرسالة المرسلة' : 'Sent Email Details'}</h2>
                    <p className="text-sm text-gray-500 font-bold">{format(selectedEmail.timestamp, 'PPpp', { locale: dateLocale })}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedEmail(null)}
                  className="p-3 hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-2xl transition-all"
                >
                  <XCircle size={24} />
                </button>
              </div>

              <div className="p-8 overflow-y-auto custom-scrollbar space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400 font-black uppercase tracking-widest">{isAr ? 'المستلم' : 'Recipient'}</p>
                    <p className="text-lg font-black text-gray-800">{selectedEmail.to}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-400 font-black uppercase tracking-widest">{isAr ? 'الحالة' : 'Status'}</p>
                    <p className={`text-lg font-black ${selectedEmail.status === 'success' ? 'text-emerald-600' : 'text-red-600'}`}>
                      {selectedEmail.status === 'success' ? (isAr ? 'تم الإرسال بنجاح' : 'Sent Successfully') : (isAr ? 'فشل الإرسال' : 'Failed to Send')}
                    </p>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-xs text-gray-400 font-black uppercase tracking-widest">{isAr ? 'الموضوع' : 'Subject'}</p>
                  <p className="text-lg font-black text-gray-800">{selectedEmail.subject}</p>
                </div>

                {selectedEmail.errorMessage && (
                  <div className="p-4 bg-red-50 border border-red-100 rounded-2xl">
                    <p className="text-xs text-red-400 font-black uppercase tracking-widest mb-1">{isAr ? 'خطأ' : 'Error'}</p>
                    <p className="text-sm text-red-600 font-bold">{selectedEmail.errorMessage}</p>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs text-gray-400 font-black uppercase tracking-widest">{isAr ? 'المحتوى' : 'Content'}</p>
                  <div 
                    className="p-6 bg-gray-50 rounded-[24px] border border-gray-100 text-gray-700 leading-relaxed font-medium overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(selectedEmail.body) }}
                  />
                </div>
              </div>

              <div className="p-6 bg-gray-50/50 border-t border-gray-100 flex justify-end gap-3">
                <button 
                  onClick={(e) => handleDeleteLog(selectedEmail.id, e)}
                  className="px-8 py-3 bg-red-500 hover:bg-red-600 text-white rounded-2xl font-black shadow-lg shadow-red-200 transition-all active:scale-95 flex items-center gap-2"
                >
                  <Trash2 size={18} />
                  {isAr ? 'حذف' : 'Delete'}
                </button>
                <button 
                  onClick={() => handleResend(selectedEmail)}
                  className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black shadow-lg shadow-blue-200 transition-all active:scale-95 flex items-center gap-2"
                >
                  <RotateCcw size={18} />
                  {isAr ? 'إعادة إرسال' : 'Resend'}
                </button>
                <button 
                  onClick={() => setSelectedEmail(null)}
                  className="px-8 py-3 bg-white hover:bg-gray-100 text-gray-600 rounded-2xl font-black shadow-sm transition-all active:scale-95 border border-gray-200"
                >
                  {isAr ? 'إغلاق' : 'Close'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Messages;
