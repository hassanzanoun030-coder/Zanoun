import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useApp, useAppData, useAppFilters, useAppChrome } from '../AppContext';
import { useTranslation } from 'react-i18next';
import { getLocalStorageItem, setLocalStorageItem } from '../src/utils/localStorage';
import { 
  Clock, 
  RefreshCw, 
  Calendar, 
  Bell, 
  CheckCircle, 
  Info, 
  AlertCircle, 
  X, 
  Minus,
  Square,
  Languages,
  Share2, 
  Activity,
  LogOut,
  BellRing,
  Package,
  User as UserIcon,
  Users,
  ShoppingCart,
  Play,
  Pause,
  FileDown,
  AlarmClock,
  ArrowUpDown,
  Timer,
  Plus,
  PlayCircle,
  StopCircle,
  LayoutGrid,
  Shield,
  Mail,
  Send,
  MailX,
  Settings,
  Download,
  MessageSquare,
  Menu
} from 'lucide-react';
import TimePicker from './TimePicker';
import { EmailNotificationModal } from '../EmailNotificationModal';
import Portal from './common/Portal';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { FullPageModal } from './common/FullPageModal';
import { soundService } from '@services/soundService';
import { uniqueByKey } from '../src/utils/arrayUtils';
import { QRCodeCanvas } from 'qrcode.react';
import { licenseService } from '../services/LicenseService';
import { deviceService } from '../src/services/deviceService';
import { getEmployeeWorkPeriodState } from '../src/utils/employeeUtils';
import { getTrustedTime } from '../src/services/trustedClock';

const html2canvasWithFix = async (element: HTMLElement | Document | null, options?: any) => {
  const { default: html2canvas } = await import('html2canvas');
  return html2canvas(element as any, options);
};

const TopBar: React.FC<{
  onOpenChat?: () => void;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}> = React.memo(({ onOpenChat, isMobileMenuOpen = false, onToggleMobileMenu }) => {
  const { t } = useTranslation();
  const { settings, updateSettings, user, markNotificationAsRead, removeNotification, clearAllNotifications, activeTab, setActiveTab, sectionFilter, showWorkersModal, setShowWorkersModal, logout, stopGlobalAlarm, isAnyItemRunning, handleGlobalStop, handleGlobalStart, setDateRange, setSortBy, setSortOrder, setShowDateFilter, setShowSortMenu, startOvertime, endOvertime, performGlobalStop, employeesSubTab, setEmployeesSubTab, setAttendanceReturnDestination, licenseStatus, setLicenseStatus, setIsWaitingForOvertimeSelection, confirm, showManagersModal, setShowManagersModal, markEmailLogsAsRead, messagesActiveTab, setMessagesActiveTab, isHeaderHidden, showOvertimeModal, setShowOvertimeModal, setShowModuleHub, setDashboardSoloMode, setHubFocusMode, pendingOvertimeStartTime, setPendingOvertimeStartTime, pendingOvertimeEndTime, setPendingOvertimeEndTime } = useApp();
  const { products, clients, operationOrders, attendance, employees, emailLogs } = useAppData();
  const { dateRange, sortBy, sortOrder, showDateFilter, showSortMenu } = useAppFilters();
  const { notifications, isAlarmActive, socketConnected, onlineUsersCount } = useAppChrome();
  const hasHubAccess = user && (user.role === 'hassan' || user.role === 'manager');
  
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [showEmailLogsModal, setShowEmailLogsModal] = useState(false);
  const [showInboxModal, setShowInboxModal] = useState(false);
  const [showExtensionReminder, setShowExtensionReminder] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const [notificationStyle, setNotificationStyle] = useState<React.CSSProperties | null>(null);
  const overtimeRef = useRef<HTMLDivElement>(null);
  const overtimePopupRef = useRef<HTMLDivElement>(null);
  const [overtimePopupStyle, setOvertimePopupStyle] = useState<React.CSSProperties>({});
  const [overtimeStartTime, setOvertimeStartTime] = useState('');
  const [overtimeEndTime, setOvertimeEndTime] = useState('');
  const [currentTime, setCurrentTime] = useState(() => new Date(getTrustedTime() ?? Date.now()));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isWindowMaximized, setIsWindowMaximized] = useState(false);
  const [showReminderCountdown, setShowReminderCountdown] = useState(false);
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const reminderRef = useRef<HTMLDivElement>(null);
  const reminderPopupRef = useRef<HTMLDivElement>(null);
  const [reminderStyle, setReminderStyle] = useState<React.CSSProperties | null>(null);

  const handleWindowControl = useCallback(async (action: 'minimize' | 'maximize' | 'close') => {
    const result = await window.electronAPI?.windowControl?.(action);
    if (action === 'maximize' && result?.maximized !== undefined) {
      setIsWindowMaximized(result.maximized);
    }
  }, []);

  const todayIsHoliday = useMemo(() => {
    const today = currentTime.toISOString().split('T')[0];
    const d = new Date(today);
    const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
    const isWeekly = settings.weeklyHolidays?.includes(dayName);
    const isAnnual = settings.annualHolidays?.some(h => h.date === today);
    return !!(isWeekly || isAnnual);
  }, [currentTime, settings.weeklyHolidays, settings.annualHolidays]);

  const remainingShiftTime = useMemo(() => {
    if (todayIsHoliday) return null;
    if (!settings.globalShiftEnd || !settings.globalShiftStart) return null;
    
    const [startH, startM] = settings.globalShiftStart.split(':').map(Number);
    const [endH, endM] = settings.globalShiftEnd.split(':').map(Number);
    
    const now = currentTime;
    const start = new Date(now);
    start.setHours(startH, startM, 0, 0);
    
    const end = new Date(now);
    end.setHours(endH, endM, 0, 0);

    // Handle night shifts (end time on next day)
    if (end < start) {
      end.setDate(end.getDate() + 1);
    }

    // If current time is before shift start, show total shift duration (countdown hasn't started)
    if (now < start) {
      const diff = end.getTime() - start.getTime();
      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    // If current time is after shift end
    if (now > end) return "00:00:00";

    // During shift: countdown from now to end
    const diff = end.getTime() - now.getTime();
    const h = Math.floor(diff / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);

    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, [currentTime, settings.globalShiftEnd, settings.globalShiftStart]);

  const isShiftEnded = useMemo(() => {
    if (!settings.globalShiftEnd || !settings.globalShiftStart) return true;
    
    const [startH, startM] = settings.globalShiftStart.split(':').map(Number);
    const [endH, endM] = settings.globalShiftEnd.split(':').map(Number);
    
    const now = currentTime;
    const start = new Date(now);
    start.setHours(startH, startM, 0, 0);
    
    const end = new Date(now);
    end.setHours(endH, endM, 0, 0);

    if (end < start) {
      end.setDate(end.getDate() + 1);
    }

    return now >= end;
  }, [currentTime, settings.globalShiftEnd, settings.globalShiftStart]);

  const isShiftStarted = useMemo(() => {
    if (!settings.globalShiftStart) return false;
    const [startH, startM] = settings.globalShiftStart.split(':').map(Number);
    const now = currentTime;
    const start = new Date(now);
    start.setHours(startH, startM, 0, 0);
    return now >= start;
  }, [currentTime, settings.globalShiftStart]);

  const isWithinRegularShift = useMemo(() => {
    if (!settings.globalShiftStart || !settings.globalShiftEnd) return false;
    const [startH, startM] = settings.globalShiftStart.split(':').map(Number);
    const [endH, endM] = settings.globalShiftEnd.split(':').map(Number);
    const now = currentTime;
    const start = new Date(now);
    start.setHours(startH, startM, 0, 0);
    const end = new Date(now);
    end.setHours(endH, endM, 0, 0);
    if (end < start) end.setDate(end.getDate() + 1);
    return now >= start && now < end;
  }, [currentTime, settings.globalShiftStart, settings.globalShiftEnd]);

  const remainingTimeUntilReminder = useMemo(() => {
    if (!settings.globalShiftStart) return null;
    
    const [startH, startM] = settings.globalShiftStart.split(':').map(Number);
    const now = currentTime;
    const start = new Date(now);
    start.setHours(startH, startM, 0, 0);

    if (now >= start) {
      start.setDate(start.getDate() + 1);
    }

    const diff = start.getTime() - now.getTime();
    const h = Math.floor(diff / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);

    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, [currentTime, settings.globalShiftStart]);

  const isAttendanceMissing = useMemo(() => {
    if (!isShiftStarted || isShiftEnded || todayIsHoliday) return false;
    const today = new Date().toISOString().split('T')[0];
    return !attendance.some(a => a.date === today);
  }, [isShiftStarted, isShiftEnded, attendance, todayIsHoliday]);

  const presentEmployeesCount = useMemo(() => {
    const today = currentTime.toISOString().split('T')[0];
    const activeEmployeeIds = new Set(
      employees
        .filter(employee => getEmployeeWorkPeriodState(employee).isActive)
        .map(employee => employee.id)
    );

    return new Set(
      attendance
        .filter(record => record.date === today && record.status === 'present' && activeEmployeeIds.has(record.employeeId))
        .map(record => record.employeeId)
    ).size;
  }, [attendance, employees, currentTime]);

  const isShiftAttendanceMissing = isWithinRegularShift && !todayIsHoliday && presentEmployeesCount === 0;
  const isShiftAttendanceRecorded = isWithinRegularShift && !todayIsHoliday && presentEmployeesCount > 0;

  const overtimeElapsed = useMemo(() => {
    if (!settings.overtimeSession?.isActive || !settings.overtimeSession.startTime) return null;
    
    const now = currentTime.getTime();
    const start = settings.overtimeSession.startTime;
    const end = settings.overtimeSession.endTime;
    
    // If we have an end time and we've passed it, show the total duration
    if (end && now >= end) {
      const diff = end - start;
      const h = Math.floor(diff / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    
    // Otherwise show elapsed time from start to now
    const diff = now - start;
    if (diff < 0) return "00:00:00"; // Start time is in the future
    
    const h = Math.floor(diff / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, [currentTime, settings.overtimeSession]);

  const overtimeWorkersCount = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return attendance.filter(a => a.date === today && !!a.overtimeStartTime).length;
  }, [attendance]);
  
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const remainingDays = useMemo(() => {
    if (typeof licenseStatus?.trialDaysLeft === 'number') {
      return Math.max(0, licenseStatus.trialDaysLeft);
    }
    if (!licenseStatus?.expiryDate) return 0;
    const now = currentTime.getTime();
    const diff = licenseStatus.expiryDate - now;
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [licenseStatus?.expiryDate, currentTime]);

  const licenseStartDate = licenseStatus?.status === 'active'
    ? licenseStatus.activationDate
    : (licenseStatus?.trialStartDate || licenseStatus?.activationDate);
  const licenseEndDate = licenseStatus?.expiryDate || licenseStatus?.trialEndDate;

  const isAr = settings.language === 'ar';
  const [deviceFingerprint, setDeviceFingerprint] = useState('');
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [isLicenseLoading, setIsLicenseLoading] = useState(false);
  const [licenseActionMessage, setLicenseActionMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    if (!showLicenseModal) return;

    let cancelled = false;
    setLicenseActionMessage(null);
    setIsLicenseLoading(true);
    deviceService.getFingerprint()
      .then((fingerprint) => {
        if (!cancelled) setDeviceFingerprint(fingerprint);
      })
      .catch(() => {
        if (!cancelled) {
          setLicenseActionMessage({
            type: 'error',
            text: isAr ? 'تعذر قراءة بصمة الجهاز' : 'Unable to read the device fingerprint'
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLicenseLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showLicenseModal, isAr]);

  const handleLicenseActivation = useCallback(async () => {
    const normalizedKey = licenseKeyInput.trim();
    if (!normalizedKey) {
      setLicenseActionMessage({
        type: 'error',
        text: isAr ? 'يرجى إدخال مفتاح الترخيص' : 'Please enter a license key'
      });
      return;
    }

    setIsLicenseLoading(true);
    setLicenseActionMessage(null);
    try {
      const result = await licenseService.activate(normalizedKey);
      if (result.status !== 'success') {
        setLicenseActionMessage({
          type: 'error',
          text: isAr ? 'مفتاح الترخيص غير صالح لهذا الجهاز' : 'This license key is not valid for this device'
        });
        return;
      }

      const updatedStatus = await licenseService.checkLicense();
      setLicenseStatus(updatedStatus);
      setLicenseKeyInput('');
      setLicenseActionMessage({
        type: 'success',
        text: isAr ? 'تم تجديد الترخيص بنجاح' : 'License renewed successfully'
      });
    } catch (error) {
      console.error('License activation failed:', error);
      setLicenseActionMessage({
        type: 'error',
        text: isAr ? 'حدث خطأ أثناء تفعيل الترخيص' : 'An error occurred while activating the license'
      });
    } finally {
      setIsLicenseLoading(false);
    }
  }, [isAr, licenseKeyInput, setLicenseStatus]);
  const prevNotificationsCountRef = useRef<number>(notifications.length);
  const hasNotificationsMountedRef = useRef(false);

  useEffect(() => {
    if (hasNotificationsMountedRef.current && notifications.length > prevNotificationsCountRef.current) {
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    }
    prevNotificationsCountRef.current = notifications.length;
    hasNotificationsMountedRef.current = true;
  }, [notifications.length, settings.notificationSound, settings.customNotificationSound]);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isServerConnected, setIsServerConnected] = useState(true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const checkServer = async () => {
      try {
        // Simple ping to check server connectivity
        await fetch(window.location.origin, { method: 'HEAD', cache: 'no-store' });
        setIsServerConnected(true);
      } catch (e) {
        setIsServerConnected(false);
      }
    };

    const interval = setInterval(checkServer, 10000);
    checkServer();

    const timer = setInterval(() => setCurrentTime(new Date(getTrustedTime() ?? Date.now())), 1000);

    const handleClickOutside = (event: MouseEvent) => {
      const clickedInsideReminderButton = reminderRef.current && reminderRef.current.contains(event.target as Node);
      const clickedInsideReminderPopup = reminderPopupRef.current && reminderPopupRef.current.contains(event.target as Node);
      if (!clickedInsideReminderButton && !clickedInsideReminderPopup) {
        setShowReminderCountdown(false);
      }
      if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) {
        setShowNotificationPanel(false);
      }
      const clickedInsideOvertimeButton = overtimeRef.current && overtimeRef.current.contains(event.target as Node);
      const clickedInsideOvertimePopup = overtimePopupRef.current && overtimePopupRef.current.contains(event.target as Node);
      if (!clickedInsideOvertimeButton && !clickedInsideOvertimePopup) {
        setShowOvertimeModal(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      clearInterval(timer);
      clearInterval(interval);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleReminderClick = useCallback(() => {
    setShowReminderCountdown(prev => {
      const next = !prev;
      if (next) {
        try {
          const rect = reminderRef.current?.getBoundingClientRect();
          if (rect) {
            // w-32 == 128px, center on button
            const width = 128;
            const left = rect.left + rect.width / 2 - width / 2;
            setReminderStyle({ position: 'fixed', top: rect.bottom + 8, left: Math.max(8, left), zIndex: 9999 });
          } else {
            setReminderStyle({ position: 'fixed', top: 56, right: 8, zIndex: 9999 });
          }
        } catch (e) {
          setReminderStyle({ position: 'fixed', top: 56, right: 8, zIndex: 9999 });
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const session = settings.overtimeSession;
    if (!session?.isActive || !session.endTime) {
      setShowExtensionReminder(false);
      return;
    }

    const checkInterval = setInterval(() => {
      const now = Date.now();
      const endTime = session.endTime!;
      const fiveMinutesBefore = endTime - (5 * 60 * 1000);

      if (now >= fiveMinutesBefore && now < endTime) {
        const notifiedKey = `ot_modal_reminder_${endTime}`;
        if (!getLocalStorageItem(notifiedKey)) {
          setShowExtensionReminder(true);
          setLocalStorageItem(notifiedKey, 'true');
        }
      } else if (now >= endTime) {
        setShowExtensionReminder(false);
      }
    }, 5000);

    return () => clearInterval(checkInterval);
  }, [settings.overtimeSession]);

  const handleRestartApplication = useCallback(async () => {
    try {
      if (window.electronAPI?.requestRestart) {
        const result = await window.electronAPI.requestRestart();
        if (!result.success) toast.error(result.error || (isAr ? 'تعذر إعادة تشغيل التطبيق' : 'Could not restart the application'));
        return;
      }
      window.location.reload();
    } catch (error) {
      console.error('Application restart request failed:', error);
      toast.error(isAr ? 'تعذر إعادة تشغيل التطبيق' : 'Could not restart the application');
    }
  }, [isAr]);

  const handleOpenModuleHub = useCallback(() => {
    if (!hasHubAccess) {
      toast.error(t('no_permission') || 'No permission');
      return;
    }
    setDashboardSoloMode(false);
    setHubFocusMode(null);
    setShowModuleHub(true);
  }, [hasHubAccess, setDashboardSoloMode, setHubFocusMode, setShowModuleHub, t]);

  const handleBellClick = useCallback(() => {
    if (isAlarmActive) {
      stopGlobalAlarm();
    }
    setShowNotificationPanel(prev => {
      const next = !prev;
      if (next) {
        const rect = bellRef.current?.getBoundingClientRect();
        setNotificationStyle({
          position: 'fixed',
          top: Math.max(56, (rect?.bottom ?? 48) + 8),
          bottom: 8,
          width: 'min(24rem, calc(100vw - 16px))',
          ...(settings.language === 'ar' ? { left: 8 } : { right: 8 }),
          zIndex: 9999,
        });
      }
      return next;
    });
  }, [isAlarmActive, settings.language, stopGlobalAlarm]);

  const navigateTo = useCallback((tab: string) => {
    setActiveTab(tab);
  }, [setActiveTab]);

  const handlePrint = useCallback(() => {
    soundService.playActive();
    window.print();
  }, []);

  const handleSavePDF = useCallback(async () => {
    const element = document.getElementById('print-content');
    if (!element) return;
    
    setIsRefreshing(true);
    soundService.playActive();
    
    // Add a temporary class to hide elements during capture
    element.classList.add('pdf-capture');
    
    try {
      const canvas = await html2canvasWithFix(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: settings.themeColors?.[settings.theme]?.primary || '#f4f1ec',
        ignoreElements: (el) => el.classList.contains('print-hidden')
      });
      
      const imgData = canvas.toDataURL('image/png');
      
      let pdfFormat: any = 'a4';
      if (settings.printType === 'Thermal') {
        pdfFormat = [80, 297]; // Default thermal width 80mm
      } else if (settings.printType === 'Custom' && settings.customPrintWidth && settings.customPrintHeight) {
        pdfFormat = [settings.customPrintWidth, settings.customPrintHeight];
      }

      const orientation = settings.printOrientation === 'landscape' ? 'l' : 'p';
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF(orientation, 'mm', pdfFormat);
      const imgProps = pdf.getImageProperties(imgData);
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      let heightLeft = pdfHeight;
      let position = 0;
      const pageHeight = pdf.internal.pageSize.getHeight();

      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - pdfHeight;
        pdf.addPage(pdfFormat, orientation);
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`FC-Manager-${activeTab}-${new Date().toLocaleDateString()}.pdf`);
      soundService.playSuccess(settings.notificationSound, settings.customNotificationSound);
    } catch (error) {
      console.error('PDF generation error:', error);
      soundService.playError();
    } finally {
      element.classList.remove('pdf-capture');
      setIsRefreshing(false);
    }
  }, [activeTab, settings]);

  if (isHeaderHidden) return null;

  return (
    <header 
      className={`neu-flat fc-topbar topbar-flat-controls w-full px-0 flex items-center justify-between relative z-[70] border-b border-white/10 gap-4 flex-nowrap`}
      style={{ height: settings.topBarSize, width: '100%', boxSizing: 'border-box', WebkitAppRegion: 'drag' as any }}
    >
      {/* Overtime Extension Reminder Modal */}
      <AnimatePresence>
        {showExtensionReminder && (
          <FullPageModal isOpen={showExtensionReminder} onClose={() => setShowExtensionReminder(false)} contentClassName="max-w-md overflow-hidden min-h-auto">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[32px] p-8 w-full shadow-2xl border border-white/20 text-center"
            >
              <div className="w-20 h-20 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-6 animate-bounce">
                <Timer size={40} />
              </div>
              <h2 className="text-2xl font-black text-gray-800 mb-4">
                {isAr ? 'تنبيه انتهاء الإضافي' : 'Overtime Ending Soon'}
              </h2>
              <p className="text-gray-500 font-bold mb-8">
                {isAr 
                  ? 'سيتم انتهاء الوقت الإضافي خلال أقل من 5 دقائق. هل ترغب في تمديد الوقت أو سيتم إيقاف جميع العمليات تلقائياً؟' 
                  : 'Overtime will end in less than 5 minutes. Would you like to extend it, or all operations will stop automatically?'}
              </p>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => {
                    setShowExtensionReminder(false);
                    setShowOvertimeModal(true);
                    stopGlobalAlarm();
                    soundService.playActive();
                  }}
                  className="w-full py-4 bg-orange-500 hover:bg-orange-600 text-white rounded-2xl font-black shadow-lg shadow-orange-500/30 transition-all active:scale-95"
                >
                  {isAr ? 'تمديد الوقت الآن' : 'Extend Now'}
                </button>
                <button 
                  onClick={() => {
                    setShowExtensionReminder(false);
                    stopGlobalAlarm();
                    soundService.playActive();
                  }}
                  className="w-full py-4 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl font-black transition-all"
                >
                  {isAr ? 'تجاهل (سيتم الإيقاف تلقائياً)' : 'Ignore (Will stop automatically)'}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>

      {/* License Information Modal */}
      <AnimatePresence>
        {showLicenseModal && (
          <Portal>
            <FullPageModal
              isOpen={showLicenseModal}
              onClose={() => setShowLicenseModal(false)}
              wrapperClassName="px-3 py-3"
              contentClassName="license-modal-shell max-w-md max-h-none"
              backdropClassName="bg-slate-950/70"
            >
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="w-full overflow-hidden rounded-[28px] border border-[#D5B58C]/60 bg-[#702638] p-3 text-white shadow-[0_24px_70px_rgba(0,0,0,0.35)] sm:p-4"
                dir={isAr ? 'rtl' : 'ltr'}
              >
              <div className="flex justify-between items-center mb-2.5">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-[#D5B58C] p-2 text-[#702638]">
                    <Shield size={20} />
                  </div>
                  <h2 className="text-lg font-black" style={{ color: '#D5B58C' }}>
                    {isAr ? 'معلومات الترخيص' : 'License Information'}
                  </h2>
                </div>
                <button 
                  onClick={() => setShowLicenseModal(false)}
                  className="rounded-xl bg-[#D5B58C] p-2 text-[#702638] transition-colors hover:bg-[#C3A279]"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2">
                <div className="rounded-xl border border-white/15 bg-[#5F1F30] p-2.5">
                  <p className="mb-0.5 text-[11px] font-bold uppercase text-white/70">
                    {isAr ? 'حالة الترخيص' : 'License Status'}
                  </p>
                  <p className={`text-sm font-black ${licenseStatus?.status === 'active' ? 'text-emerald-300' : 'text-[#F3C969]'}`}>
                    {licenseStatus?.status === 'active' ? (isAr ? 'نشط / مرخص' : 'Active / Licensed') : (isAr ? 'غير مرخص' : 'Unlicensed')}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white/15 bg-[#5F1F30] p-2.5">
                    <p className="mb-0.5 text-[11px] font-bold uppercase text-white/70">
                      {isAr ? 'تاريخ البداية' : 'Start Date'}
                    </p>
                    <p className="text-xs font-black text-white">
                      {licenseStartDate
                        ? new Date(licenseStartDate).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')
                        : (isAr ? 'غير متوفر' : 'N/A')}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/15 bg-[#5F1F30] p-2.5">
                    <p className="mb-0.5 text-[11px] font-bold uppercase text-white/70">
                      {isAr ? 'تاريخ النهاية' : 'End Date'}
                    </p>
                    <p className="text-xs font-black text-white">
                      {licenseEndDate
                        ? new Date(licenseEndDate).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')
                        : (isAr ? 'غير متوفر' : 'N/A')}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#D5B58C] p-2.5 text-center">
                  <p className="mb-1 text-[11px] font-bold uppercase text-[#5F1F30]">
                    {isAr ? 'عدد الأيام المتبقية' : 'Remaining Days'}
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <Clock size={17} className="text-[#702638]" />
                    <span className="text-xl font-black text-[#702638]">
                      {remainingDays}
                    </span>
                    <span className="text-xs font-bold text-[#5F1F30]">
                      {isAr ? 'يوم' : 'Days'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/15 bg-[#5F1F30] p-2.5">
                  <div className="flex items-center justify-end gap-3 mb-2">
                    {deviceFingerprint && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(deviceFingerprint);
                          toast.success(isAr ? 'تم النسخ' : 'Copied');
                        }}
                        className="shrink-0 rounded-lg bg-[#D5B58C] px-3 py-1.5 text-xs font-black text-[#702638] transition-colors hover:bg-[#C3A279]"
                      >
                        {isAr ? 'نسخ' : 'Copy'}
                      </button>
                    )}
                  </div>
                  {deviceFingerprint && (
                    <div className="flex justify-center overflow-hidden rounded-lg border border-[#D5B58C]/50 bg-white p-1.5">
                      <QRCodeCanvas
                        value={deviceFingerprint}
                        size={128}
                        level="H"
                        bgColor="#FFFFFF"
                        fgColor="#5F1F30"
                      />
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-white/15 bg-[#5F1F30] p-2.5">
                  <p className="mb-1.5 text-[11px] font-bold uppercase text-[#D5B58C]">
                    {isAr ? 'تجديد الترخيص' : 'Renew License'}
                  </p>
                  <input
                    type="text"
                    value={licenseKeyInput}
                    onChange={(event) => setLicenseKeyInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handleLicenseActivation();
                    }}
                    placeholder={isAr ? 'أدخل مفتاح الترخيص' : 'Enter license key'}
                    dir="ltr"
                    className="w-full rounded-lg border border-[#D5B58C]/70 bg-white px-3 py-2 text-xs font-mono text-[#5F1F30] outline-none placeholder:text-gray-400 focus:ring-2 focus:ring-[#D5B58C]/50"
                    disabled={isLicenseLoading}
                  />
                  <button
                    type="button"
                    onClick={() => void handleLicenseActivation()}
                    disabled={isLicenseLoading}
                    className="mt-2 w-full rounded-lg bg-[#D5B58C] py-2 text-xs font-black text-[#702638] transition-colors hover:bg-[#C3A279] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLicenseLoading
                      ? (isAr ? 'جاري التحقق...' : 'Verifying...')
                      : (isAr ? 'تفعيل / تجديد الترخيص' : 'Activate / Renew License')}
                  </button>
                  {licenseActionMessage && (
                    <p className={`mt-2 text-xs font-bold ${licenseActionMessage.type === 'success' ? 'text-emerald-300' : 'text-red-200'}`}>
                      {licenseActionMessage.text}
                    </p>
                  )}
                </div>
              </div>

                <button 
                  onClick={() => setShowLicenseModal(false)}
                  className="mt-3 w-full rounded-xl bg-[#D5B58C] py-2.5 text-sm font-black text-[#702638] transition-colors hover:bg-[#C3A279]"
                >
                  {isAr ? 'إغلاق' : 'Close'}
                </button>
              </motion.div>
            </FullPageModal>
          </Portal>
        )}
      </AnimatePresence>

      <div className="bar-inner w-full flex items-center justify-between">
        <div className="topbar-mobile-row topbar-mobile-row--context">
        {onToggleMobileMenu && (
          <button
            type="button"
            className="mobile-nav-toggle topbar-icon"
            onClick={onToggleMobileMenu}
            aria-label={isMobileMenuOpen
              ? (settings.language === 'ar' ? 'إغلاق القائمة' : 'Close navigation menu')
              : (settings.language === 'ar' ? 'فتح القائمة' : 'Open navigation menu')}
            aria-expanded={isMobileMenuOpen}
            aria-controls="app-sidebar-nav"
            style={{ WebkitAppRegion: 'no-drag' as any }}
          >
            {isMobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        )}
        <div className="topbar-time-work-panels flex items-center gap-1">
        <div className="topbar-date-time-group flex items-center gap-3 bg-white/10 px-3 py-1 rounded-[15px] border border-white/20 shadow-sm">
          <div className="topbar-item-chip flex items-center gap-2">
            <span className="text-[12px] font-black text-text-main tabular-nums py-0.5">
              {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
            </span>
          </div>
          <div className="w-px h-3 bg-text-dim/30" />
          <div className="topbar-item-chip flex items-center gap-2">
            <span className="text-[12px] font-black text-text-muted py-0.5">
              {currentTime.toLocaleDateString(t('dateLocale', { defaultValue: isAr ? 'ar-EG-u-nu-latn' : 'en-US' }), { day: 'numeric', month: 'numeric', year: 'numeric' })}
            </span>
          </div>
        </div>
        <div className="topbar-shift-overtime-group flex items-center gap-1">
          {remainingShiftTime && (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (isAttendanceMissing) {
                      setAttendanceReturnDestination({
                        tab: activeTab,
                        employeesSubTab,
                      });
                    }
                    setEmployeesSubTab('attendance');
                    setActiveTab('employees');
                    soundService.playActive();
                  }}
                  className={`flex items-center gap-2 px-3 py-1 rounded-xl shadow-sm cursor-pointer transition-colors hover:bg-blue-500/20 ${
                    isAttendanceMissing 
                      ? 'bg-red-500/10 border border-red-500/40 cursor-pointer hover:bg-red-500/20' 
                      : 'bg-blue-500/10 border border-blue-500/20'
                  } ${
                    isShiftAttendanceMissing
                      ? 'topbar-shift-attendance--missing'
                      : isShiftAttendanceRecorded
                        ? 'topbar-shift-attendance--present'
                        : ''
                  }`}
                  title={t('shiftTimeRemaining')}
                  aria-label={t('shiftTimeRemaining')}
                >
                    <AlarmClock
                      size={16}
                      className={isShiftAttendanceMissing || isShiftAttendanceRecorded ? 'text-white' : isAttendanceMissing ? 'text-red-600' : 'text-blue-600'}
                    />
                    <span className={`text-[13px] font-black tabular-nums ${isShiftAttendanceMissing || isShiftAttendanceRecorded ? 'text-white' : isAttendanceMissing ? 'text-red-700' : 'text-blue-700'}`}>
                    {remainingShiftTime}
                  </span>
                    <span className="topbar-shift-present-divider w-px h-4 bg-text-dim/30" aria-hidden="true" />
                    <span className="topbar-shift-present-count min-w-6 h-6 px-1.5 rounded-full bg-white/70 text-sm font-black tabular-nums text-text-main inline-flex items-center justify-center">
                    {presentEmployeesCount}
                  </span>
                </button>
              </div>
            </>
          )}

          {/* Overtime Timer */}
          {remainingShiftTime && <div className="w-px h-3 bg-text-dim/30" />}
          <div className="relative" ref={overtimeRef}>
            <div className="flex items-center gap-1">
              <button 
                onClick={() => {
                  const isOTActive = settings.overtimeSession?.isActive;
                  if (!todayIsHoliday && isWithinRegularShift && !isOTActive) {
                    toast.error(t('shiftNotEndedError'));
                    soundService.playError();
                    return;
                  }
                  const overtimeButton = overtimeRef.current?.querySelector('button') as HTMLElement | null;
                  if (overtimeButton) {
                    const rect = overtimeButton.getBoundingClientRect();
                    const popupWidth = 288;
                    const left = Math.min(
                      Math.max(8, rect.left),
                      Math.max(8, window.innerWidth - popupWidth - 8)
                    );
                    setOvertimePopupStyle({
                      position: 'fixed',
                      top: rect.bottom + 8,
                      left,
                      width: popupWidth,
                      maxHeight: Math.max(240, window.innerHeight - rect.bottom - 16),
                      overflowY: 'auto'
                    });
                  }
                  setShowOvertimeModal(!showOvertimeModal);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-sm transition-all ${
                  settings.overtimeSession?.isActive 
                    ? 'bg-blue-500/10 border-blue-500/20 hover:bg-blue-500/20' 
                    : 'bg-white/10 border-white/20 hover:bg-white/20'
                }`}
                title={t('overtime')}
                aria-label={t('overtime')}
              >
                <Timer size={16} className={settings.overtimeSession?.isActive ? 'text-blue-600 animate-pulse' : 'text-text-dim'} />
                {settings.overtimeSession?.isActive && (
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-black tabular-nums text-blue-700">
                      {overtimeElapsed}
                    </span>
                    <div className="w-px h-3 bg-blue-500/30" />
                    <span className="topbar-overtime-worker-count text-[12px] font-black uppercase bg-blue-500/10 px-1.5 py-0.5 rounded text-blue-600">
                      {overtimeWorkersCount} {isAr ? 'موظف' : 'Workers'}
                    </span>
                  </div>
                )}
                {!settings.overtimeSession?.isActive && (
                  <span className="text-[12px] font-black text-text-muted inline">
                    {t('overtime')}
                  </span>
                )}
              </button>

              {settings.overtimeSession?.isActive && (
                <button
                  onClick={async () => {
                    const confirmed = await confirm({
                      title: isAr ? 'إنهاء الوقت الإضافي' : 'End Overtime',
                      message: isAr 
                        ? 'هل أنت متأكد من إنهاء الوقت الإضافي؟ سيتم تسجيل الساعات لجميع الموظفين المسجلين.' 
                        : 'Are you sure you want to end overtime? Hours will be recorded for all registered employees.',
                      type: 'warning'
                    });

                    if (confirmed) {
                      await endOvertime();
                      await performGlobalStop(isAr ? 'إيقاف يدوي (إنهاء الإضافي)' : 'Manual Stop (End Overtime)');
                      toast.success(isAr ? 'تم إنهاء الاضافي وتسجيل الساعات' : 'Overtime ended and hours recorded');
                    }
                  }}
                  className="p-1.5 bg-red-500 text-white rounded-xl shadow-lg hover:bg-red-600 transition-all active:scale-95 flex items-center justify-center"
                  title={t('endOvertime')}
                >
                  <StopCircle size={16} className="text-white" />
                </button>
              )}
            </div>

            {showOvertimeModal && (
              <Portal>
                <div
                  ref={overtimePopupRef}
                  style={overtimePopupStyle}
                  className="neu-flat bg-white/95 backdrop-blur-lg rounded-2xl p-5 shadow-2xl border border-white/40 z-[10000]"
                >
                <div className="flex justify-between items-center mb-5">
                  <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-lg ${settings.overtimeSession?.isActive ? 'bg-orange-100 text-orange-600' : 'bg-gray-100 text-gray-500'}`}>
                      <Timer size={16} />
                    </div>
                    <h3 className="text-sm font-black text-gray-700">
                      {t('overtime')}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => {
                        setEmployeesSubTab('attendance');
                        setActiveTab('employees');
                        setShowOvertimeModal(false);
                        soundService.playActive();
                      }}
                      className="topbar-icon p-2 rounded-xl text-blue-500 hover:text-blue-600"
                      title={t('selectWorkers')}
                      aria-label={t('selectWorkers')}
                    >
                      <UserIcon size={16} />
                    </button>
                    <button onClick={() => setShowOvertimeModal(false)} className="p-2 text-gray-400 hover:text-red-500">
                      <X size={16} />
                    </button>
                  </div>
                </div>

                  {!settings.overtimeSession?.isActive ? (
                    <div className="space-y-5">
                      <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100/50 text-center">
                        <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-3">{t('quickStart')}</p>
                        <button 
                          onClick={async () => {
                            const today = new Date().toISOString().split('T')[0];
                            const todayAttendance = attendance.filter(a => a.date === today);
                            const hasWorkers = todayAttendance.some(a => a.overtimeStartTime && a.overtimeStartTime.trim() !== '');
                            
                            if (!hasWorkers) {
                              toast.error(t('noWorkersSelectedError'));
                              // store pending overtime times so attendance page can apply them
                              setPendingOvertimeStartTime(overtimeStartTime || null);
                              setPendingOvertimeEndTime(overtimeEndTime || null);
                              setIsWaitingForOvertimeSelection(true);
                              setEmployeesSubTab('attendance');
                              setActiveTab('employees');
                              setShowOvertimeModal(false);
                              soundService.playError();
                              return;
                            }

                            if (isWithinRegularShift) {
                              toast.error(t('shiftNotEndedError'));
                              soundService.playError();
                              return;
                            }
                            if (!overtimeEndTime) {
                              toast.error(isAr ? 'يجب تحديد وقت انتهاء' : 'End time must be specified');
                              soundService.playError();
                              return;
                            }

                            const start = new Date();
                            const end = new Date();
                            const [eh, em] = overtimeEndTime.split(':').map(Number);
                            end.setHours(eh, em, 0, 0);
                            if (end < start) end.setDate(end.getDate() + 1);

                            await startOvertime(start.getTime(), end.getTime());
                            setActiveTab('sales');
                            setShowOvertimeModal(false);
                            toast.success(isAr ? 'تم بدء الاضافي بنجاح' : 'Overtime started successfully');
                          }}
                          className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 text-xs font-black"
                        >
                          <PlayCircle size={18} />
                          {t('startNow')}
                        </button>
                      </div>

                      <div className="space-y-2">
                        <div className="rounded-xl overflow-hidden border">
                          <div style={{ backgroundColor: 'var(--zanoun-primary)' }} className="px-3 py-2 flex items-center gap-2">
                            <Timer size={12} className="text-white" />
                            <span className="text-white text-[10px] font-black uppercase tracking-widest">{t('setEndTime')}</span>
                          </div>
                          <div className="p-3 bg-white">
                            <TimePicker value={overtimeEndTime} onChange={(v) => setOvertimeEndTime(v)} placeholder={t('setEndTime')} />
                          </div>
                        </div>
                      </div>

                      <div className="relative py-2">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-gray-100"></div>
                        </div>
                        <div className="relative flex justify-center">
                          <span className="bg-white px-2 text-[9px] font-black text-gray-300 uppercase tracking-widest">{t('or')}</span>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-xl overflow-hidden border">
                            <div style={{ backgroundColor: 'var(--zanoun-primary)' }} className="px-3 py-2 flex items-center gap-2">
                              <Clock size={12} className="text-white" />
                              <span className="text-white text-[10px] font-black uppercase tracking-widest">{t('setStartTime')}</span>
                            </div>
                            <div className="p-3 bg-white">
                              <TimePicker value={overtimeStartTime} onChange={(v) => setOvertimeStartTime(v)} placeholder={t('setStartTime')} />
                            </div>
                          </div>

                          <div className="rounded-xl overflow-hidden border">
                            <div style={{ backgroundColor: 'var(--zanoun-primary)' }} className="px-3 py-2 flex items-center gap-2">
                              <Timer size={12} className="text-white" />
                              <span className="text-white text-[10px] font-black uppercase tracking-widest">{t('setEndTime')}</span>
                            </div>
                            <div className="p-3 bg-white">
                              <TimePicker value={overtimeEndTime} onChange={(v) => setOvertimeEndTime(v)} placeholder={t('setEndTime')} />
                            </div>
                          </div>
                        </div>

                        <button 
                          disabled={!overtimeStartTime}
                          onClick={async () => {
                            const today = new Date().toISOString().split('T')[0];
                            const todayAttendance = attendance.filter(a => a.date === today);
                            const hasWorkers = todayAttendance.some(a => a.overtimeStartTime && a.overtimeStartTime.trim() !== '');
                            
                            if (!hasWorkers) {
                              toast.error(t('noWorkersSelectedError'));
                              setEmployeesSubTab('attendance');
                              setActiveTab('employees');
                              setShowOvertimeModal(false);
                              soundService.playError();
                              return;
                            }

                            const start = new Date();
                            const [h, m] = overtimeStartTime.split(':').map(Number);
                            start.setHours(h, m, 0, 0);
                            
                            if (!overtimeEndTime) {
                              toast.error(isAr ? 'يجب تحديد وقت انتهاء' : 'End time must be specified');
                              soundService.playError();
                              return;
                            }
                            
                            const endDate = new Date();
                            const [eh, em] = overtimeEndTime.split(':').map(Number);
                            endDate.setHours(eh, em, 0, 0);
                            if (endDate < start) endDate.setDate(endDate.getDate() + 1);
                            const end = endDate.getTime();
                            
                            if (!settings.globalShiftEnd || !settings.globalShiftStart) {
                              await startOvertime(start.getTime(), end);
                              setShowOvertimeModal(false);
                              return;
                            }

                            const [sh, sm] = settings.globalShiftStart.split(':').map(Number);
                            const [seh, sem] = settings.globalShiftEnd.split(':').map(Number);
                            const shiftStart = new Date(start);
                            shiftStart.setHours(sh, sm, 0, 0);
                            const shiftEnd = new Date(start);
                            shiftEnd.setHours(seh, sem, 0, 0);
                            if (shiftEnd < shiftStart) shiftEnd.setDate(shiftEnd.getDate() + 1);

                            if (start < shiftEnd) {
                              toast.error(t('shiftNotEndedError'));
                              soundService.playError();
                              return;
                            }

                            await startOvertime(start.getTime(), end);
                            setShowOvertimeModal(false);
                            toast.success(isAr ? 'تم جدولة الاضافي بنجاح' : 'Overtime scheduled successfully');
                          }}
                          className="w-full py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2 text-xs font-black disabled:opacity-50 disabled:shadow-none transition-all active:scale-95"
                        >
                          <Plus size={16} />
                          {t('add')}
                        </button>

                        <button 
                          onClick={async () => {
                            const confirmed = await confirm({
                              title: isAr ? 'إيقاف العمليات والخروج' : 'Stop Operations & Exit',
                              message: isAr 
                                ? 'هل أنت متأكد من إيقاف جميع العمليات وتسجيل الخروج؟' 
                                : 'Are you sure you want to stop all operations and logout?',
                              type: 'danger'
                            });

                            if (confirmed) {
                              await performGlobalStop(isAr ? 'إيقاف يدوي (خروج اضطراري)' : 'Manual Stop (Emergency Exit)');
                              await logout();
                              setShowOvertimeModal(false);
                            }
                          }}
                          className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl flex items-center justify-center gap-2 text-xs font-black transition-all active:scale-95"
                        >
                          <LogOut size={16} />
                          {isAr ? 'إيقاف العمليات والخروج' : 'Stop & Exit'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="text-center p-6 bg-orange-50 rounded-3xl border border-orange-100 shadow-inner">
                        <p className="text-[10px] font-black text-orange-400 uppercase tracking-widest mb-2">{t('overtimeStarted')}</p>
                        <p className="text-3xl font-black text-orange-600 tabular-nums tracking-tight">{overtimeElapsed}</p>
                        <div className="mt-4 flex flex-col gap-2">
                          <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-orange-400">
                            <Clock size={10} />
                            <span>{new Date(settings.overtimeSession.startTime!).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          {settings.overtimeSession.endTime && (
                            <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-red-400">
                              <Timer size={10} />
                              <span>{isAr ? 'ينتهي في: ' : 'Ends at: '}{new Date(settings.overtimeSession.endTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                          <Timer size={12} />
                          {isAr ? 'تغيير/تمديد وقت الانتهاء' : 'Change/Extend End Time'}
                        </label>
                        <div className="flex gap-2">
                          <input 
                            type="time" 
                            className="flex-1 neu-inset bg-gray-50/50 rounded-xl px-4 py-2.5 text-xs font-bold outline-none focus:ring-2 ring-blue-500/20 transition-all"
                            value={overtimeEndTime}
                            onChange={(e) => setOvertimeEndTime(e.target.value)}
                          />
                          <button 
                            onClick={async () => {
                              if (!overtimeEndTime) return;
                              const [h, m] = overtimeEndTime.split(':').map(Number);
                              const newEnd = new Date(settings.overtimeSession!.startTime!);
                              newEnd.setHours(h, m, 0, 0);
                              if (newEnd.getTime() <= settings.overtimeSession!.startTime!) {
                                newEnd.setDate(newEnd.getDate() + 1);
                              }
                              
                              updateSettings({
                                overtimeSession: {
                                  ...settings.overtimeSession!,
                                  endTime: newEnd.getTime()
                                }
                              });
                              stopGlobalAlarm();
                              toast.success(isAr ? 'تم تحديث وقت الانتهاء' : 'End time updated');
                              soundService.playSuccess();
                            }}
                            className="px-4 bg-blue-500 text-white rounded-xl font-black text-xs hover:bg-blue-600 transition-all"
                          >
                            {isAr ? 'تحديث' : 'Update'}
                          </button>
                        </div>
                      </div>

                      <button 
                        onClick={async () => {
                          const confirmed = await confirm({
                            title: isAr ? 'إنهاء الوقت الإضافي' : 'End Overtime',
                            message: isAr 
                              ? 'هل أنت متأكد من إنهاء الوقت الإضافي؟ سيتم تسجيل الساعات لجميع الموظفين المسجلين.' 
                              : 'Are you sure you want to end overtime? Hours will be recorded for all registered employees.',
                            type: 'warning'
                          });

                          if (confirmed) {
                            await endOvertime();
                            await performGlobalStop(isAr ? 'إيقاف يدوي (إنهاء الإضافي)' : 'Manual Stop (End Overtime)');
                            setShowOvertimeModal(false);
                            toast.success(isAr ? 'تم إنهاء الاضافي وتسجيل الساعات' : 'Overtime ended and hours recorded');
                          }
                        }}
                        className="w-full py-4 bg-red-500 hover:bg-red-600 text-white rounded-2xl shadow-xl shadow-red-500/20 flex items-center justify-center gap-3 text-sm font-black"
                      >
                        <StopCircle size={20} />
                        {t('endOvertime')}
                      </button>

                      <button 
                        onClick={async () => {
                          const confirmed = await confirm({
                            title: isAr ? 'إيقاف العمليات والخروج' : 'Stop Operations & Exit',
                            message: isAr 
                              ? 'هل أنت متأكد من إيقاف جميع العمليات وتسجيل الخروج؟' 
                              : 'Are you sure you want to stop all operations and logout?',
                            type: 'danger'
                          });

                          if (confirmed) {
                            await performGlobalStop(isAr ? 'إيقاف يدوي (خروج اضطراري)' : 'Manual Stop (Emergency Exit)');
                            await logout();
                            setShowOvertimeModal(false);
                          }
                        }}
                        className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl flex items-center justify-center gap-2 text-xs font-black transition-all active:scale-95"
                      >
                        <LogOut size={16} />
                        {isAr ? 'إيقاف العمليات والخروج' : 'Stop & Exit'}
                      </button>
                    </div>
                  )}
                </div>
              </Portal>
            )}
          </div>

          <div className="w-px h-3 bg-gray-300/50" />

          {/* Global Stop/Run Toggle */}
          <button
            type="button"
            dir="ltr"
            onClick={isAnyItemRunning ? handleGlobalStop : handleGlobalStart}
            className={`topbar-transport-toggle w-14 h-7 rounded-full p-1 cursor-pointer flex items-center relative print-hidden neu-inset ${
              isAnyItemRunning ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]' : 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
            } ${isAnyItemRunning ? 'justify-end' : 'justify-start'}`}
            title={isAnyItemRunning ? t('stopAllOperations') : t('resumeAllOperations')}
            aria-label={isAnyItemRunning ? t('stopAllOperations') : t('resumeAllOperations')}
            aria-pressed={isAnyItemRunning}
          >
            <div className="w-5 h-5 bg-white rounded-full shadow-md z-10 flex items-center justify-center">
              {isAnyItemRunning ? (
                <Pause size={10} className="text-emerald-600 fill-emerald-600" />
              ) : (
                <Play size={10} className="text-red-600 fill-red-600" />
              )}
            </div>
            <div className="absolute inset-0 flex justify-between items-center px-2 pointer-events-none">
              <Pause size={12} className="text-white" />
              <Play size={12} className="text-white" />
            </div>
          </button>
        </div>
        </div>
        </div>

        <div className="topbar-mobile-row topbar-mobile-row--actions">
      <div className="topbar-control-group flex items-center gap-1 print-hidden flex-shrink-0">
      <div className="topbar-control-group flex items-center gap-1 mx-1 border-x border-white/20 px-1 print-hidden">
          {/* Time Reminder Icon */}
          <div className="relative" ref={reminderRef}>
            <button 
              onClick={handleReminderClick}
              className={`topbar-icon p-2 rounded-lg ${
                isShiftStarted && !isShiftEnded
                  ? 'text-emerald-600 shadow-[0_0_10px_rgba(16,185,129,0.3)]' 
                  : 'text-gray-400'
              }`}
              title={t('dataUpdateReminder')}
              aria-label={t('dataUpdateReminder')}
            >
              <Timer size={16} className={isShiftStarted && !isShiftEnded ? 'animate-pulse-slow' : ''} />
            </button>
            {showReminderCountdown && (
              <Portal>
                <div ref={reminderPopupRef} style={reminderStyle as any} className="w-32 neu-flat bg-white/95 backdrop-blur-lg rounded-xl p-2 shadow-2xl border border-white/40 z-[9999] text-center">
                  <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1">{t('dataUpdateReminder')}</p>
                  <p className="text-sm font-black text-emerald-600 tabular-nums">{remainingTimeUntilReminder}</p>
                </div>
              </Portal>
            )}
          </div>

          {/* PWA Install Button */}
          {deferredPrompt && !isInstalled && (
            <button 
              onClick={handleInstallClick}
              className="topbar-icon p-2 rounded-lg text-blue-600 animate-pulse"
              title={isAr ? 'تثبيت التطبيق' : 'Install App'}
            >
              <Download size={16} />
            </button>
          )}

          {/* Advanced Filters */}
          <button 
            onClick={() => updateSettings({ language: settings.language === 'ar' ? 'en' : 'ar' })}
            className="topbar-icon p-2 rounded-lg flex items-center text-gray-400 hover:text-blue-600"
            title={isAr ? 'التغيير إلى الإنجليزية' : 'Switch to Arabic'}
            aria-label={isAr ? 'التغيير إلى الإنجليزية' : 'Switch to Arabic'}
          >
            <Languages size={16} />
          </button>

          <div className="topbar-emergency-actions flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleOpenModuleHub}
              className={`topbar-icon p-1.5 rounded-lg text-blue-600 ${hasHubAccess ? 'hover:bg-white' : 'opacity-60 cursor-not-allowed'}`}
              title={hasHubAccess ? t('hub_title') : t('no_permission')}
              aria-label={t('hub_title')}
              aria-disabled={!hasHubAccess}
            >
              <LayoutGrid size={16} />
            </button>
            <button
              type="button"
              onClick={logout}
              className="topbar-icon p-1.5 rounded-lg text-red-500 hover:bg-white"
              title={t('logout')}
              aria-label={t('logout')}
            >
              <LogOut size={16} />
            </button>
            <button
              type="button"
              onClick={handleRestartApplication}
              className="topbar-icon p-1.5 rounded-lg text-emerald-600 hover:bg-white"
              title={isAr ? 'إعادة تشغيل التطبيق' : 'Restart application'}
              aria-label={isAr ? 'إعادة تشغيل التطبيق' : 'Restart application'}
            >
              <RefreshCw size={16} />
            </button>
          </div>

        </div>

        <div className="topbar-control-group relative ml-1 print-hidden flex items-center gap-1.5">
          {/* Connection Status LED & Digital Display */}
          <div className="topbar-status-panel flex items-center gap-0.5 px-2 py-1 rounded-lg bg-white/5 border border-white/10 shadow-inner">
            {/* License Status */}
            <button 
              onClick={() => setShowLicenseModal(true)}
              className={`topbar-icon flex items-center gap-1 px-1 py-0.5 rounded-md cursor-pointer transition-all active:scale-95 ${
              licenseStatus?.status === 'active' 
                ? 'text-emerald-600 hover:bg-emerald-500/10' 
                : 'text-red-600 hover:bg-red-500/10'
            }`}>
              <Shield
                size={10}
                className="topbar-license-status-icon"
                fill="currentColor"
                style={{ color: licenseStatus?.status === 'active' ? 'var(--zanoun-success)' : 'var(--zanoun-danger)' }}
              />
              <span className="text-[12px] font-black whitespace-nowrap">
                {licenseStatus?.status === 'active' ? (isAr ? 'مرخص' : 'Licensed') : (isAr ? 'غير مرخص' : 'Unlicensed')}
              </span>
            </button>

            <div className="w-px h-3 bg-white/20 mx-0.25" />

            {/* Internet Connection Status */}
            <div className="topbar-status-indicator flex items-center gap-1" title={isOnline ? (isAr ? 'متصل بالإنترنت' : 'Internet Connected') : (isAr ? 'غير متصل بالإنترنت' : 'Internet Offline')}>
              <div 
                className={`w-2 h-2 rounded-full shadow-[0_0_8px] ${
                  isOnline 
                    ? 'bg-emerald-500 shadow-emerald-500/50' 
                    : 'bg-red-500 shadow-red-500/50 animate-pulse'
                }`}
              />
            </div>

            <div className="w-px h-3 bg-white/20 mx-0.25" />

            {/* Server Connection Status */}
            <div className="topbar-status-indicator flex items-center gap-1" title={isServerConnected ? (isAr ? 'متصل بالسيرفر' : 'Server Connected') : (isAr ? 'غير متصل بالسيرفر' : 'Server Disconnected')}>
              <div 
                className={`w-2 h-2 rounded-full shadow-[0_0_8px] ${
                  isServerConnected 
                    ? 'bg-emerald-500 shadow-emerald-500/50' 
                    : 'bg-yellow-500 shadow-yellow-500/50 animate-pulse'
                }`}
              />
            </div>
            
            <div className="w-px h-3 bg-white/20 mx-0.25" />
            
            {/* Digital Screen Display for Connected Users */}
            <div 
              className="topbar-online-user-count flex items-center gap-1 bg-white px-1 py-1 rounded border border-gray-300 shadow-inner min-w-[36px] justify-center"
              title={isAr ? 'عدد مستخدمين البرنامج المتصلين بالسيرفر' : 'Program users connected to server'}
            >
              <Users size={14} className="text-red-500" />
              <span className="text-[12px] font-mono font-bold text-red-600 tabular-nums leading-none tracking-tighter">
                {onlineUsersCount.toString().padStart(2, '0')}
              </span>
            </div>
          </div>

          {user?.username && (
            <div className="topbar-flat-info flex items-center gap-2 px-3 py-1">
              <UserIcon size={16} className="text-gray-400" />
              <span className="text-[12px] font-black text-text-main truncate max-w-[100px]">
                {user.username}
              </span>
            </div>
          )}

          <button 
            onClick={() => {
              setShowEmailLogsModal(true);
              markEmailLogsAsRead();
              soundService.playActive();
            }}
            className="topbar-icon p-2 rounded-lg text-gray-400 hover:text-indigo-500 transition-colors relative"
            title={isAr ? 'رسائل البريد التلقائية' : 'Automated Emails'}
          >
            <Mail size={16} />
            {emailLogs.filter(log => !log.isRead).length > 0 && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-indigo-500 text-white text-[8px] font-black rounded-full flex items-center justify-center border border-[#f4f1ec]">
                {emailLogs.filter(log => !log.isRead).length}
              </span>
            )}
          </button>

          <button 
            ref={bellRef}
            onClick={handleBellClick}
            className={`topbar-icon p-2 rounded-lg relative ${unreadCount > 0 || isAlarmActive ? 'text-blue-500' : 'text-gray-400'}`}
            style={{ WebkitAppRegion: 'no-drag' as any }}
          >
            {isAlarmActive ? (
              <BellRing size={16} className="animate-tada text-red-500" />
            ) : (
              <Bell size={16} className={unreadCount > 0 ? 'animate-tada' : ''} />
            )}
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] font-black rounded-full flex items-center justify-center border border-[#f4f1ec]">
                {unreadCount}
              </span>
            )}
          </button>

          <div className="topbar-window-controls flex items-center gap-0.5 ml-1" style={{ WebkitAppRegion: 'no-drag' as any }}>
            <button onClick={() => handleWindowControl('minimize')} className="topbar-icon p-2 rounded-lg text-gray-400 hover:text-blue-500 hover:bg-blue-50 transition-colors" title={isAr ? 'تصغير النافذة' : 'Minimize'} aria-label={isAr ? 'تصغير النافذة' : 'Minimize'}>
              <Minus size={15} />
            </button>
            <button onClick={() => handleWindowControl('maximize')} className="topbar-icon p-2 rounded-lg text-gray-400 hover:text-emerald-500 hover:bg-emerald-50 transition-colors" title={isWindowMaximized ? (isAr ? 'استعادة النافذة' : 'Restore') : (isAr ? 'تكبير النافذة' : 'Maximize')} aria-label={isWindowMaximized ? (isAr ? 'استعادة النافذة' : 'Restore') : (isAr ? 'تكبير النافذة' : 'Maximize')}>
              <Square size={13} />
            </button>
            <button onClick={() => handleWindowControl('close')} className="topbar-icon topbar-close-app-button p-2 rounded-lg transition-colors" title={isAr ? 'إغلاق التطبيق' : 'Close'} aria-label={isAr ? 'إغلاق التطبيق' : 'Close'}>
              <X size={15} />
            </button>
          </div>

          {showNotificationPanel && (
            <Portal>
              <div 
                ref={notificationRef}
                style={notificationStyle || undefined}
                className="flex flex-col neu-flat rounded-2xl p-4 shadow-2xl bg-white/90 backdrop-blur-md border border-white/40 overflow-hidden"
              >
              <div className="flex justify-between items-center mb-3 border-b border-gray-100 pb-1.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-black text-gray-700">{t('notifications')}</h3>
                  {notifications.length > 0 && (
                    <button 
                      onClick={() => {
                        clearAllNotifications();
                        soundService.playActive();
                      }}
                      className="p-1 text-red-500 hover:bg-red-50 rounded-lg"
                      title={isAr ? 'حذف الكل' : 'Delete All'}
                    >
                      <X size={12} className="inline mr-0.5" />
                      <span className="text-[9px] font-black">{isAr ? 'حذف الكل' : 'Clear All'}</span>
                    </button>
                  )}
                </div>
                <button onClick={() => setShowNotificationPanel(false)} className="text-gray-400 hover:text-red-500"><X size={14} /></button>
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto custom-scrollbar scrollbar-right">
                {notifications.length === 0 ? (
                  <div className="text-center py-6 opacity-30">
                    <Bell size={32} className="mx-auto mb-2 text-gray-400" />
                    <p className="text-[10px] font-bold">{t('noNotifications')}</p>
                  </div>
                ) : (
                  notifications.map(n => (
                    <div 
                      key={n.id} 
                      className={`p-2.5 rounded-xl cursor-pointer group/notif relative ${n.isRead ? 'bg-gray-50/50' : 'neu-inset bg-blue-50/30'}`}
                    >
                      <div 
                        className="flex items-start gap-2 pr-6"
                        onClick={() => {
                          markNotificationAsRead(n.id);
                          stopGlobalAlarm();
                          if (n.link) {
                            setActiveTab(n.link);
                            setShowNotificationPanel(false);
                            soundService.playActive();
                          }
                        }}
                      >
                        <div className={`mt-0.5 ${n.type === 'error' ? 'text-red-500' : n.type === 'warning' ? 'text-orange-500' : 'text-blue-500'}`}>
                          {n.type === 'error' ? <AlertCircle size={14} /> : n.type === 'warning' ? <Info size={14} /> : <CheckCircle size={14} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-start">
                            <p className="text-[10px] font-black text-gray-700 leading-tight">{settings.language === 'ar' ? n.title.ar : n.title.en}</p>
                            <span className="text-[8px] font-bold text-gray-400 tabular-nums ml-2">
                              {new Date(n.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                            </span>
                          </div>
                          <p className="text-[9px] text-gray-500 mt-0.5 line-clamp-2">{settings.language === 'ar' ? n.message.ar : n.message.en}</p>
                        </div>
                      </div>
                      
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeNotification(n.id);
                          soundService.playActive();
                        }}
                        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-500 opacity-0 group-hover/notif:opacity-100"
                        title={t('delete')}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            </Portal>
          )}
        </div>
      </div>
        </div>
      </div>
      <EmailNotificationModal 
        isOpen={showEmailLogsModal} 
        onClose={() => setShowEmailLogsModal(false)} 
      />
    </header>
  );
});

export default TopBar;
