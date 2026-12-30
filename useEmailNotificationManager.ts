import { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { dbService } from './dbService';
import { 
  EmailLog, InboxMessage, AppNotification, User, AppSettings, 
  OperationOrder, Product, AttendanceRecord, Section, Client, 
  SalesRep, Employee, SectionItemStatus, PurchaseRequest, PurchaseOrder
} from './types';
import { generateId } from './utils';
import { soundService } from './soundService';
import { reportService } from './services/reportService';
import { toast } from 'sonner';

export const useEmailNotificationManager = (
  user: User | null,
  settings: AppSettings,
  isAr: boolean,
  fetchApi: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
  operationOrders: OperationOrder[],
  sections: Section[],
  clients: Client[],
  salesReps: SalesRep[],
  products: Product[],
  addError: (msgAr: string, msgEn: string) => void,
  calculateOrderCosts: (order: OperationOrder) => any,
  refreshPurchaseRequests: () => Promise<void>,
  refreshPurchaseOrders: () => Promise<void>,
  refreshOperationOrders: () => Promise<void>,
  refreshQuotations: () => Promise<void>,
  isAlarmActive: boolean
) => {
  const { i18n } = useTranslation();
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [messagesActiveTab, setMessagesActiveTab] = useState<'outgoing' | 'incoming'>('outgoing');
  const [showEmailSettingsModal, setShowEmailSettingsModal] = useState(false);

  const [hasUnseenPurchases, setHasUnseenPurchases] = useState(false);
  const [hasUnseenPurchasing, setHasUnseenPurchasing] = useState(false);
  const [hasUnseenMaintenance, setHasUnseenMaintenance] = useState(false);
  const [hasUnseenCosts, setHasUnseenCosts] = useState(false);
  const [hasUnseenInventory, setHasUnseenInventory] = useState(false);
  const [hasUnseenOrders, setHasUnseenOrders] = useState(false);

  const versionsRef = useRef<Record<string, number>>({});

  const refreshEmailLogs = useCallback(async () => {
    const v = dbService.getCollectionVersion('emailLogs');
    if (versionsRef.current['emailLogs'] === v && emailLogs.length > 0) return;
    const data = await dbService.getEmailLogs();
    setEmailLogs(data);
    versionsRef.current['emailLogs'] = v;
  }, [emailLogs.length]);

  const refreshInboxMessages = useCallback(async () => {
    const v = dbService.getCollectionVersion('inboxMessages');
    if (versionsRef.current['inboxMessages'] === v && inboxMessages.length > 0) return;
    const data = await dbService.getInboxMessages();
    setInboxMessages(data);
    versionsRef.current['inboxMessages'] = v;
  }, [inboxMessages.length]);

  const sendInboxMessage = useCallback(async (options: { to: string; subject: string; body: string; html?: string; attachments?: any[]; category?: string }) => {
    const newMessage: InboxMessage = {
      id: generateId(),
      to: options.to,
      subject: options.subject,
      body: options.body,
      html: options.html,
      timestamp: Date.now(),
      isRead: false,
      attachments: options.attachments,
      category: options.category
    };
    await dbService.saveInboxMessage(newMessage);
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const clearInboxMessages = useCallback(async () => {
    await dbService.clearInboxMessages();
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const deleteInboxMessage = useCallback(async (id: string) => {
    await dbService.deleteInboxMessage(id);
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const markInboxMessagesAsRead = useCallback(async (ids?: string[]) => {
    await dbService.markInboxMessagesAsRead(ids);
    await refreshInboxMessages();
  }, [refreshInboxMessages]);

  const clearEmailLogs = useCallback(async () => {
    await dbService.clearEmailLogs();
    setEmailLogs([]);
  }, []);

  const deleteEmailLog = useCallback(async (id: string) => {
    try {
      await dbService.deleteEmailLog(id);
      setEmailLogs(prev => prev.filter(log => log.id !== id));
    } catch (error: any) {
      addError(`فشل حذف سجل البريد`, `Failed to delete email log`);
    }
  }, [addError]);

  const markEmailLogsAsRead = useCallback(async () => {
    await dbService.markEmailLogsAsRead();
    await refreshEmailLogs();
  }, [refreshEmailLogs]);

  const addNotification = useCallback((notif: Omit<AppNotification, 'id' | 'timestamp' | 'isRead'>) => {
    const newNotif: AppNotification = {
      ...notif,
      id: generateId(),
      timestamp: new Date(),
      isRead: false
    };
    setNotifications(prev => [newNotif, ...prev]);
    
    if (!isAlarmActive) {
      const commandSetting = settings.commandSounds?.find(s => s.id === notif.commandId);
      soundService.playSuccess(
        commandSetting?.sound || settings.notificationSound,
        commandSetting?.customSound || settings.customNotificationSound,
        commandSetting?.volume
      );
    }
  }, [settings, isAlarmActive]);

  const markNotificationAsRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
  }, []);

  const removeNotification = useCallback((id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const sendAutomatedEmail = useCallback(async (options: { to: string; subject: string; text?: string; html?: string; body?: string; attachments?: any[]; category?: EmailLog['category'] }) => {
    const systemEmail = settings.systemEmail || settings.developerEmail;
    const systemEmailPassword = settings.systemEmailPassword || settings.developerAppPassword;

    if (!settings.emailAutomationEnabled || !systemEmail || !systemEmailPassword || settings.stopSendingToManager) {
      return { success: false, error: 'Email disabled' };
    }

    let finalHtml = options.html;
    let finalText = options.text || options.body;

    await sendInboxMessage({ to: options.to, subject: options.subject, body: finalText || '', html: finalHtml, attachments: options.attachments, category: options.category });

    let status: 'success' | 'failure' = 'success';
    let errorMessage: string | undefined;

    try {
      const payload = {
        smtpHost: settings.smtpHost || 'smtp.gmail.com',
        smtpPort: settings.smtpPort || 465,
        systemEmail,
        systemEmailPassword,
        companyName: settings.companyName,
        ...options,
        html: finalHtml,
        text: finalText,
      };
      const response = await fetchApi('/api/email/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!response.ok) {
        status = 'failure';
        errorMessage = `API error: ${response.status}`;
      }
    } catch (error: any) {
      status = 'failure';
      errorMessage = error.message;
    }

    await dbService.saveEmailLog({ id: generateId(), to: options.to, subject: options.subject, body: finalHtml || finalText || '', timestamp: Date.now(), status, errorMessage, category: options.category || 'general' });
    refreshEmailLogs();

    return { success: status === 'success', error: errorMessage };
  }, [settings, sendInboxMessage, refreshEmailLogs, fetchApi]);

  const generateOrderUpdateEmailContent = useCallback((order: OperationOrder, customMessage?: string) => {
    const subject = isAr ? `تحديث حالة أمر التشغيل رقم ${order.orderNumber}` : `Order Update #${order.orderNumber}`;
    const html = `<div dir="${isAr ? 'rtl' : 'ltr'}"><h3>${subject}</h3><p>${customMessage || ''}</p></div>`;
    return { subject, text: customMessage || '', html };
  }, [isAr]);

  const sendManualOrderUpdateEmail = useCallback(async (order: OperationOrder, recipientEmail: string, customMessage?: string) => {
    const { subject, text, html } = generateOrderUpdateEmailContent(order, customMessage);
    return await sendAutomatedEmail({ to: recipientEmail, subject, text, html, category: 'sales_reps' });
  }, [generateOrderUpdateEmailContent, sendAutomatedEmail]);

  const checkAndSendOperationOrderEmail = useCallback(async (oldOrder: OperationOrder | null, newOrder: OperationOrder) => {
    if (!settings.emailAutomationEnabled) return;

    if (!oldOrder && settings.notifyManagersOnNewOrder) {
      const linkedEmails = settings.linkedEmails?.['orders'] || [];
      try {
        const pdfBlob = await reportService.generateOrderReport(newOrder, settings, isAr, user);
        const base64Content = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
          reader.readAsDataURL(pdfBlob);
        });

        if (linkedEmails.length > 0) {
          const subject = isAr ? `أمر تشغيل جديد: ${newOrder.orderNumber}` : `New Order: ${newOrder.orderNumber}`;
          await Promise.all(linkedEmails.map(email => sendAutomatedEmail({
            to: email, subject, html: `<div>${subject}</div>`, category: 'general',
            attachments: [{ filename: `Order_${newOrder.orderNumber}.pdf`, content: base64Content, contentType: 'application/pdf', encoding: 'base64' }]
          })));
        }
      } catch (e) { console.error(e); }
    }

    if (oldOrder && (oldOrder.status !== newOrder.status)) {
      if (settings.notifySalesRepOnStatusChange) {
        const salesRep = salesReps.find(r => r.name === newOrder.representative);
        if (salesRep?.email) {
          await sendManualOrderUpdateEmail(newOrder, salesRep.email, `Status changed to ${newOrder.status}`);
        }
      }
    }
  }, [settings, isAr, user, salesReps, sendAutomatedEmail, sendManualOrderUpdateEmail]);

  const sendLowStockEmail = useCallback(async (product: Product) => {
    if (!settings.emailAutomationEnabled || !settings.notifyWarehouseOnLowStock) return { success: false };
    const recipients = [settings.warehouseManagerEmail, ...(settings.linkedEmails['inventory'] || [])].filter(Boolean).join(',');
    if (!recipients) return { success: false };
    const subject = isAr ? `تنبيه: انخفاض المخزون - ${product.name}` : `Alert: Low Stock - ${product.name}`;
    return await sendAutomatedEmail({ to: recipients, subject, text: product.name, category: 'warehouse' });
  }, [settings, isAr, sendAutomatedEmail]);

  const sendAttendanceEmail = useCallback(async (records: AttendanceRecord[]) => {
    if (!settings.emailAutomationEnabled || !settings.notifyHROnAttendance) return { success: false };
    const recipients = [settings.hrManagerEmail, ...(settings.linkedEmails['employees'] || [])].filter(Boolean).join(',');
    if (!recipients) return { success: false };
    const date = records[0]?.date || '';
    const subject = isAr ? `تقرير الحضور اليومي - ${date}` : `Daily Attendance Report - ${date}`;
    return await sendAutomatedEmail({ to: recipients, subject, text: date, category: 'general' });
  }, [settings, isAr, sendAutomatedEmail]);

  useEffect(() => {
    if (user?.emailSettings?.isActivated && user.emailSettings.email && user.emailSettings.password) {
      const startImap = async () => {
        try {
          await fetchApi('/api/email/start-listening', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imapHost: user.emailSettings!.imapHost || 'imap.gmail.com',
              imapPort: user.emailSettings!.imapPort || 993,
              email: user.emailSettings!.email,
              password: user.emailSettings!.password
            })
          });
        } catch (err) { console.error('IMAP listener failed:', err); }
      };
      startImap();
    }
  }, [user?.emailSettings, fetchApi]);

  return {
    emailLogs, refreshEmailLogs, clearEmailLogs, deleteEmailLog, markEmailLogsAsRead,
    inboxMessages, refreshInboxMessages, sendInboxMessage, clearInboxMessages, deleteInboxMessage, markInboxMessagesAsRead,
    notifications, addNotification, markNotificationAsRead, removeNotification, clearAllNotifications,
    messagesActiveTab, setMessagesActiveTab,
    showEmailSettingsModal, setShowEmailSettingsModal,
    hasUnseenPurchases, setHasUnseenPurchases,
    hasUnseenPurchasing, setHasUnseenPurchasing,
    hasUnseenMaintenance, setHasUnseenMaintenance,
    hasUnseenCosts, setHasUnseenCosts,
    hasUnseenInventory, setHasUnseenInventory,
    hasUnseenOrders, setHasUnseenOrders,
    sendAutomatedEmail, sendLowStockEmail, sendAttendanceEmail, sendManualOrderUpdateEmail,
    checkAndSendOperationOrderEmail
  };
};