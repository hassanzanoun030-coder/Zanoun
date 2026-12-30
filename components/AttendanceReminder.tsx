
import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BellRing, AlertCircle, Play, Timer, RefreshCw } from 'lucide-react';
import { useApp, useAppData } from '../AppContext';
import { FullPageModal } from './common/FullPageModal';
import Portal from './common/Portal';
import FCLogo from './FCLogo';
import { format, parse, isAfter, isBefore } from 'date-fns';
import { toast } from 'sonner';
import { soundService } from '@services/soundService';
import { getLocalStorageItem, setLocalStorageItem } from '../src/utils/localStorage';
import { isTimeInRange } from '../utils';
import { getEmployeeWorkPeriodState } from '../src/utils/employeeUtils';

export const AttendanceReminder: React.FC = () => {
  const { settings, user, isAr, t, performGlobalStop, handleGlobalStart } = useApp();
  const { attendance, employees, operationOrders, sections } = useAppData();
  const [isVisible, setIsVisible] = useState(false);
  const [shouldShow, setShouldShow] = useState(false);
  const [isIdleEmployeesVisible, setIsIdleEmployeesVisible] = useState(false);

  const [showShiftEndModal, setShowShiftEndModal] = useState(false);
  const [showShiftStartModal, setShowShiftStartModal] = useState(false);
  const [showBreakStartModal, setShowBreakStartModal] = useState(false);
  const [showBreakEndModal, setShowBreakEndModal] = useState(false);

  const showOnlyTimeEvent = (event: 'shift-end' | 'shift-start' | 'break-start' | 'break-end') => {
    setShowShiftEndModal(false);
    setShowShiftStartModal(false);
    setShowBreakStartModal(false);
    setShowBreakEndModal(false);

    if (event === 'shift-end') setShowShiftEndModal(true);
    if (event === 'shift-start') setShowShiftStartModal(true);
    if (event === 'break-start') setShowBreakStartModal(true);
    if (event === 'break-end') setShowBreakEndModal(true);
  };
  
  const todayIsHoliday = useMemo(() => {
    const now = new Date();
    const today = format(now, 'yyyy-MM-dd');
    const dayName = format(now, 'EEEE'); // 'Friday', etc.
    const isWeekly = settings.weeklyHolidays?.includes(dayName);
    const isAnnual = settings.annualHolidays?.some((h: any) => h.date === today);
    return !!(isWeekly || isAnnual);
  }, [settings.weeklyHolidays, settings.annualHolidays]);

  const idleEmployeesCount = useMemo(() => {
    const now = new Date();
    const today = format(now, 'yyyy-MM-dd');
    const currentTime = format(now, 'HH:mm');
    const shiftStart = settings.globalShiftStart || '08:00';
    const shiftEnd = settings.globalShiftEnd || '17:00';
    const breakStart = settings.globalBreakStart || '12:00';
    const breakEnd = settings.globalBreakEnd || '13:00';
    const isCurrentTimeInShift = isTimeInRange(currentTime, shiftStart, shiftEnd)
      && !(settings.globalBreakStart && settings.globalBreakEnd && isTimeInRange(currentTime, breakStart, breakEnd));

    const activeSections = new Set<string>();
    operationOrders.forEach(order => {
      order.items.forEach(item => {
        Object.entries(item.statusPerSection || {}).forEach(([sectionId, status]) => {
          if (status === 'running') activeSections.add(sectionId);
        });
      });
    });

    const idleEmployeeIds = new Set<string>();
    attendance
      .filter(record => record.date === today && record.status === 'present')
      .forEach(record => {
        const employee = employees.find(candidate => candidate.id === record.employeeId);
        if (!employee || !getEmployeeWorkPeriodState(employee).isActive) return;

        const visibleSection = !isCurrentTimeInShift && record.overtimeStartTime && record.overtimeSectionId
          ? record.overtimeSectionId
          : record.assignedSectionId;
        const isAssignedToRunningSection = !!visibleSection
          && activeSections.has(visibleSection)
          && sections.some(section => section.name === visibleSection);
        if (!isAssignedToRunningSection) {
          idleEmployeeIds.add(record.employeeId);
        }
      });

    return idleEmployeeIds.size;
  }, [attendance, employees, operationOrders, sections, settings.globalBreakEnd, settings.globalBreakStart, settings.globalShiftEnd, settings.globalShiftStart]);

  useEffect(() => {
    if (idleEmployeesCount === 0) {
      setIsIdleEmployeesVisible(false);
      return;
    }

    let hideTimeout: number | undefined;
    const showReminder = () => {
      setIsIdleEmployeesVisible(true);
      window.clearTimeout(hideTimeout);
      hideTimeout = window.setTimeout(() => setIsIdleEmployeesVisible(false), 3000);
    };

    showReminder();
    const interval = window.setInterval(showReminder, 5 * 60 * 1000);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(hideTimeout);
    };
  }, [idleEmployeesCount]);

  // Check for shift end and other time-based notifications
  useEffect(() => {
    const checkTimeEvents = async () => {
      // Ensure todayIsHoliday is initialized before use
      if (typeof todayIsHoliday === 'undefined') return;
      if (todayIsHoliday) return;
      const now = new Date();
      const today = format(now, 'yyyy-MM-dd');
      const currentTimeStr = format(now, 'HH:mm');

      const checkEvent = async (timeStr: string | undefined, id: string, titleKey: string) => {
        if (!timeStr) return;

        // Exact time notification
        if (currentTimeStr === timeStr) {
          const key = `last_${id}_notified_${today}`;
          if (!getLocalStorageItem(key)) {
            if (id === 'shift_end') {
              showOnlyTimeEvent('shift-end');
            } else if (id === 'shift_start') {
              showOnlyTimeEvent('shift-start');
            } else if (id === 'break_start') {
              showOnlyTimeEvent('break-start');
              await performGlobalStop(isAr ? 'استراحة موحدة' : 'Unified Break');
            } else if (id === 'break_end') {
              showOnlyTimeEvent('break-end');
              await handleGlobalStart();
            }

            const soundSetting = settings.commandSounds.find(s => s.id === id);
            if (soundSetting) {
              soundService.playSuccess(soundSetting.sound, soundSetting.customSound, soundSetting.volume);
            }
            setLocalStorageItem(key, 'true');
          }
        }

        // Pre-notification
        const soundSetting = settings.commandSounds.find(s => s.id === id);
        if (soundSetting?.preNotification?.enabled) {
          try {
            const eventTime = parse(timeStr, 'HH:mm', now);
            const preTime = new Date(eventTime.getTime() - soundSetting.preNotification.timeBefore * 60000);
            const preTimeStr = format(preTime, 'HH:mm');

            if (currentTimeStr === preTimeStr) {
              const preKey = `last_${id}_pre_notified_${today}`;
              if (!getLocalStorageItem(preKey)) {
                const title = t(titleKey);
                toast.warning(isAr ? `تنبيه: ${title}` : `Alert: ${title}`, {
                  description: isAr
                    ? `يتبقى ${soundSetting.preNotification.timeBefore} دقائق على ${title}`
                    : `${title} in ${soundSetting.preNotification.timeBefore} minutes`,
                  duration: 10000,
                });

                soundService.playSuccess(
                  soundSetting.preNotification.sound,
                  soundSetting.preNotification.customSound,
                  soundSetting.volume
                );
                setLocalStorageItem(preKey, 'true');
              }
            }
          } catch (e) {
            console.error(`Error calculating pre-notification for ${id}:`, e);
          }
        }
      };

      // Check Shift End
      await checkEvent(settings.globalShiftEnd, 'shift_end', 'shiftEndTitle');
      
      // Check Shift Start
      await checkEvent(settings.globalShiftStart, 'shift_start', 'shiftStartTitle');

      // Check Break Start
      await checkEvent(settings.globalBreakStart, 'break_start', 'breakStartTitle');

      // Check Break End
      await checkEvent(settings.globalBreakEnd, 'break_end', 'breakEndTitle');
    };

    const interval = setInterval(checkTimeEvents, 30000); // Check every 30 seconds
    checkTimeEvents(); // Initial check

    return () => clearInterval(interval);
  }, [settings.globalShiftStart, settings.globalShiftEnd, settings.globalBreakStart, settings.globalBreakEnd, settings.commandSounds, isAr, t, todayIsHoliday]);

  // Check if attendance needs to be recorded
  useEffect(() => {
    const checkAttendance = () => {
      if (todayIsHoliday) {
        setShouldShow(false);
        setIsVisible(false);
        return;
      }
      const now = new Date();
      const today = format(now, 'yyyy-MM-dd');
      const todayAttendance = attendance.filter(record => record.date === today);
      
      // If attendance is already recorded for today, don't show anything
      if (todayAttendance.length > 0) {
        setShouldShow(false);
        setIsVisible(false);
        return;
      }

      // Check if within shift hours
      try {
        const shiftStart = parse(settings.globalShiftStart, 'HH:mm', now);
        const shiftEnd = parse(settings.globalShiftEnd, 'HH:mm', now);
        
        // Handle overnight shifts if necessary (though usually same day)
        // If shiftEnd is before shiftStart, it means it ends the next day
        let isDuringShift = false;
        if (isAfter(shiftEnd, shiftStart)) {
          // Normal shift: 08:00 to 17:00
          isDuringShift = isAfter(now, shiftStart) && isBefore(now, shiftEnd);
        } else {
          // Overnight shift: 22:00 to 06:00
          isDuringShift = isAfter(now, shiftStart) || isBefore(now, shiftEnd);
        }

        if (isDuringShift) {
          setShouldShow(true);
        } else {
          setShouldShow(false);
          setIsVisible(false);
        }
      } catch (e) {
        console.error('Error parsing shift times:', e);
        setShouldShow(false);
      }
    };

    // Check every minute
    checkAttendance();
    const interval = setInterval(checkAttendance, 60000);
    return () => clearInterval(interval);
  }, [attendance, settings.globalShiftStart, settings.globalShiftEnd, todayIsHoliday]);

  // Handle the 3s on, 30s off cycle
  useEffect(() => {
    if (!shouldShow) return;

    let timeout: NodeJS.Timeout;
    
    const cycle = () => {
      setIsVisible(true);
      timeout = setTimeout(() => {
        setIsVisible(false);
      }, 2000); // Show for 2 seconds
    };

    // Initial show
    cycle();
    
    // Repeat every 62 seconds (2s visible + 60s hidden)
    const interval = setInterval(cycle, 62000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [shouldShow]);

  return (
    <>
      <Portal>
        <AnimatePresence>
        {((isIdleEmployeesVisible && idleEmployeesCount > 0) || (isVisible && shouldShow && idleEmployeesCount === 0)) && (
          <motion.div
            initial={{ opacity: 0, y: -50, x: '-50%' }}
            animate={{ opacity: 1, y: 20, x: '-50%' }}
            exit={{ opacity: 0, y: -50, x: '-50%' }}
            className="fixed top-0 left-1/2 z-[2147483647] w-full max-w-md px-4"
          >
            <div className="bg-red-600 text-white py-2 px-4 rounded-xl shadow-2xl flex items-center gap-3 border-2 border-white/20 backdrop-blur-md">
              <div className="bg-white/20 p-1.5 rounded-full animate-pulse shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-sm leading-tight truncate !text-white">
                  {idleEmployeesCount > 0
                    ? (isAr ? 'يوجد موظفون بدون مهام' : 'Employees Without Tasks')
                    : (isAr ? 'تنبيه الحضور' : 'Attendance Alert')}
                </h3>
                {idleEmployeesCount > 0 ? (
                  <p className="text-3xl font-black leading-none tabular-nums !text-white">
                    {idleEmployeesCount}
                  </p>
                ) : (
                  <p className="text-[11px] opacity-90 truncate">
                    {isAr ? 'الرجاء تسجيل حضور الموظفين' : 'Please record employee attendance'}
                  </p>
                )}
              </div>
              <AlertCircle className="w-4 h-4 opacity-50 shrink-0" />
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </Portal>
      <AnimatePresence>
        {showShiftEndModal && (
          <FullPageModal isOpen={showShiftEndModal} onClose={() => setShowShiftEndModal(false)} contentClassName="attendance-reminder-modal-shell max-w-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-[#702638] rounded-3xl shadow-2xl w-full overflow-hidden border border-[#D5B58C]/60"
            >
              <div className="bg-[#702638] p-8 text-white text-center space-y-4">
                <div className="flex items-center justify-center gap-3">
                  <FCLogo size={54} />
                  <div className="inline-flex p-3 bg-[#D5B58C] text-[#702638] rounded-full animate-bounce">
                    <BellRing size={32} />
                  </div>
                </div>
                <div>
                  <h2 className="text-2xl font-black text-[#D5B58C]">{isAr ? 'انتهاء الدوام' : 'Shift Ended'}</h2>
                  <p className="text-sm font-bold text-[#F3E8D0] uppercase tracking-widest mt-1">
                    {isAr ? 'موعد انتهاء الدوام الموحد' : 'Unified Shift End Time'}
                  </p>
                </div>
              </div>
              <div className="p-8 text-center space-y-6">
                <p className="text-white/90 font-bold">
                  {isAr 
                    ? 'لقد انتهى موعد الدوام الرسمي. يرجى التأكد من إنهاء جميع المهام وتسجيل الخروج.' 
                    : 'The official shift has ended. Please ensure all tasks are completed and log out.'}
                </p>
                <button
                  onClick={() => setShowShiftEndModal(false)}
                  className="w-full py-4 bg-[#D5B58C] text-[#702638] rounded-2xl font-black uppercase tracking-widest hover:bg-[#C3A279] transition-all shadow-lg active:scale-95"
                >
                  {isAr ? 'حسناً' : 'Got it'}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}

        {showShiftStartModal && (
          <FullPageModal isOpen={showShiftStartModal} onClose={() => setShowShiftStartModal(false)} contentClassName="attendance-reminder-modal-shell max-w-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-[#702638] rounded-3xl shadow-2xl w-full overflow-hidden border border-[#D5B58C]/60"
            >
              <div className="bg-[#702638] p-8 text-white text-center space-y-4">
                <div className="flex items-center justify-center gap-3">
                  <FCLogo size={54} />
                  <div className="inline-flex p-3 bg-[#D5B58C] text-[#702638] rounded-full animate-bounce">
                    <Play size={32} />
                  </div>
                </div>
                <div>
                  <h2 className="text-2xl font-black text-[#D5B58C]">{isAr ? 'بداية الدوام' : 'Shift Started'}</h2>
                  <p className="text-sm font-bold text-[#F3E8D0] uppercase tracking-widest mt-1">
                    {isAr ? 'موعد بدء الدوام الموحد' : 'Unified Shift Start Time'}
                  </p>
                </div>
              </div>
              <div className="p-8 text-center space-y-6">
                <p className="text-white/90 font-bold">
                  {isAr 
                    ? 'لقد بدأ موعد الدوام الرسمي. نتمنى لكم يوماً سعيداً ومليئاً بالإنجازات.' 
                    : 'The official shift has started. We wish you a happy and productive day.'}
                </p>
                <button
                  onClick={() => setShowShiftStartModal(false)}
                  className="w-full py-4 bg-[#D5B58C] text-[#702638] rounded-2xl font-black uppercase tracking-widest hover:bg-[#C3A279] transition-all shadow-lg active:scale-95"
                >
                  {isAr ? 'حسناً' : 'Got it'}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}

        {showBreakStartModal && (
          <FullPageModal isOpen={showBreakStartModal} onClose={() => setShowBreakStartModal(false)} contentClassName="attendance-reminder-modal-shell max-w-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-[#702638] p-8 text-white rounded-3xl shadow-2xl w-full overflow-hidden border border-[#D5B58C]/60"
            >
              <div className="text-center space-y-4">
                <div className="flex items-center justify-center gap-3">
                  <FCLogo size={54} />
                  <div className="inline-flex p-3 bg-[#D5B58C] text-[#702638] rounded-full animate-pulse">
                    <Timer size={32} />
                  </div>
                </div>
                <div>
                  <h2 className="text-2xl font-black text-[#D5B58C]">{isAr ? 'وقت الراحة' : 'Break Time'}</h2>
                  <p className="text-sm font-bold text-[#F3E8D0] uppercase tracking-widest mt-1">
                    {isAr ? 'بدأ وقت الراحة الآن' : 'Break has started now'}
                  </p>
                </div>
                <div className="py-4 px-6 bg-white/10 rounded-2xl border border-[#D5B58C]/30">
                  <p className="text-sm font-bold text-white">
                    {isAr 
                      ? 'تم إيقاف جميع مراحل الإنتاج تلقائياً مؤقتاً.' 
                      : 'All production stages have been automatically paused.'}
                  </p>
                </div>
                <button
                  onClick={() => setShowBreakStartModal(false)}
                  className="w-full py-4 bg-[#D5B58C] text-[#702638] rounded-2xl font-black uppercase tracking-widest hover:bg-[#C3A279] transition-all shadow-lg active:scale-95"
                >
                  {isAr ? 'حسناً' : 'Got it'}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}

        {showBreakEndModal && (
          <FullPageModal isOpen={showBreakEndModal} onClose={() => setShowBreakEndModal(false)} contentClassName="attendance-reminder-modal-shell max-w-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-[#702638] p-8 text-white rounded-3xl shadow-2xl w-full overflow-hidden border border-[#D5B58C]/60"
            >
              <div className="text-center space-y-4">
                <div className="flex items-center justify-center gap-3">
                  <FCLogo size={54} />
                  <div className="inline-flex p-3 bg-[#D5B58C] text-[#702638] rounded-full animate-bounce">
                    <RefreshCw size={32} />
                  </div>
                </div>
                <div>
                  <h2 className="text-2xl font-black text-[#D5B58C]">{isAr ? 'انتهاء الراحة' : 'Break Ended'}</h2>
                  <p className="text-sm font-bold text-[#F3E8D0] uppercase tracking-widest mt-1">
                    {isAr ? 'انتهى وقت الراحة الآن' : 'Break has ended now'}
                  </p>
                </div>
                <div className="py-4 px-6 bg-white/10 rounded-2xl border border-[#D5B58C]/30">
                  <p className="text-sm font-bold text-white">
                    {isAr 
                      ? 'تم استئناف جميع مراحل الإنتاج تلقائياً.' 
                      : 'All production stages have been automatically resumed.'}
                  </p>
                </div>
                <button
                  onClick={() => setShowBreakEndModal(false)}
                  className="w-full py-4 bg-[#D5B58C] text-[#702638] rounded-2xl font-black uppercase tracking-widest hover:bg-[#C3A279] transition-all shadow-lg active:scale-95"
                >
                  {isAr ? 'حسناً' : 'Got it'}
                </button>
              </div>
            </motion.div>
          </FullPageModal>
        )}
      </AnimatePresence>
    </>
  );
};
