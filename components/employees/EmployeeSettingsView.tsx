
import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { 
  CalendarClock, 
  Plus, 
  Trash2,
  Save,
  Clock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Pencil,
  X
} from 'lucide-react';
import ShiftSettings from './ShiftSettings';
import SalarySettingsCard from '../settings/SalarySettingsCard';
import { toast } from 'sonner';
import { generateId } from '../../utils';
import { motion } from 'framer-motion';
import { FullPageModal } from '../common/FullPageModal';

const WEEK_DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

const HOLIDAY_COLORS = [
  { background: '#FCE7F3', foreground: '#9D174D', border: '#F9A8D4' },
  { background: '#DBEAFE', foreground: '#1D4ED8', border: '#93C5FD' },
  { background: '#DCFCE7', foreground: '#15803D', border: '#86EFAC' },
  { background: '#FEF3C7', foreground: '#B45309', border: '#FCD34D' },
  { background: '#EDE9FE', foreground: '#6D28D9', border: '#C4B5FD' },
  { background: '#CCFBF1', foreground: '#0F766E', border: '#5EEAD4' },
  { background: '#FFEDD5', foreground: '#C2410C', border: '#FDBA74' },
  { background: '#E0F2FE', foreground: '#0369A1', border: '#7DD3FC' }
];

const getHolidayColor = (name: string) => {
  let hash = 0;
  const normalizedName = name.trim().toLocaleLowerCase();
  for (let index = 0; index < normalizedName.length; index += 1) {
    hash = (hash * 31 + normalizedName.charCodeAt(index)) | 0;
  }
  return HOLIDAY_COLORS[(hash >>> 0) % HOLIDAY_COLORS.length];
};

const toDateKey = (date: Date) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

const EmployeeSettingsView: React.FC = () => {
  const { t } = useTranslation();
  const { settings, updateSettings } = useApp();
  const isAr = settings.language === 'ar';

  const [globalShift, setGlobalShift] = useState({ 
    start: settings.globalShiftStart || '08:00', 
    end: settings.globalShiftEnd || '17:00',
    breakStart: settings.globalBreakStart || '12:00',
    breakEnd: settings.globalBreakEnd || '13:00'
  });

  const [showAnnualHolidayModal, setShowAnnualHolidayModal] = useState(false);
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [selectedAnnualHolidayId, setSelectedAnnualHolidayId] = useState<string | null>(null);
  const [selectedAnnualHolidayDate, setSelectedAnnualHolidayDate] = useState('');
  const [annualHolidayForm, setAnnualHolidayForm] = useState({ name: '', date: '' });

  useEffect(() => {
    setGlobalShift({
      start: settings.globalShiftStart,
      end: settings.globalShiftEnd,
      breakStart: settings.globalBreakStart,
      breakEnd: settings.globalBreakEnd
    });
  }, [settings.globalShiftStart, settings.globalShiftEnd, settings.globalBreakStart, settings.globalBreakEnd]);

  const handleSaveGlobalShift = () => {
    updateSettings({ 
      globalShiftStart: globalShift.start,
      globalShiftEnd: globalShift.end,
      globalBreakStart: globalShift.breakStart,
      globalBreakEnd: globalShift.breakEnd
    });
    toast.success(t('settingsSaved'));
  };

  const annualHolidays = settings.annualHolidays || [];
  const holidaysByDate = useMemo(() => annualHolidays.reduce<Record<string, typeof annualHolidays>>((grouped, holiday) => {
    (grouped[holiday.date] ||= []).push(holiday);
    return grouped;
  }, {}), [annualHolidays]);
  const calendarMonths = useMemo(() => Array.from({ length: 12 }, (_, month) => {
    const firstWeekday = (new Date(viewYear, month, 1).getDay() + 1) % 7;
    const daysInMonth = new Date(viewYear, month + 1, 0).getDate();
    return {
      month,
      days: Array.from({ length: Math.ceil((firstWeekday + daysInMonth) / 7) * 7 }, (_, index) => {
        const day = index - firstWeekday + 1;
        return day > 0 && day <= daysInMonth ? day : null;
      })
    };
  }), [viewYear]);
  const weekdayLabels = useMemo(() => WEEK_DAYS.map((_, index) => (
    new Date(2023, 0, 7 + index).toLocaleDateString(
      isAr ? 'ar-SA-u-ca-gregory' : 'en-US',
      { weekday: 'short' }
    )
  )), [isAr]);
  const holidayLegend = useMemo(() => {
    const seenNames = new Set<string>();
    return annualHolidays.filter(holiday => {
      if (!holiday.date.startsWith(`${viewYear}-`)) return false;
      const normalizedName = holiday.name.trim().toLocaleLowerCase();
      if (!normalizedName || seenNames.has(normalizedName)) return false;
      seenNames.add(normalizedName);
      return true;
    });
  }, [annualHolidays, viewYear]);
  const selectedDateHolidays = holidaysByDate[selectedAnnualHolidayDate] || [];
  const weeklyHolidayNames = WEEK_DAYS
    .filter(day => (settings.weeklyHolidays || []).includes(day))
    .map(day => t(`day_${day.toLowerCase()}`));
  const dateLocale = isAr ? 'ar-SA-u-ca-gregory' : 'en-US';

  const openAnnualHolidayModal = (date: string) => {
    setSelectedAnnualHolidayDate(date);
    setSelectedAnnualHolidayId(null);
    setAnnualHolidayForm({ name: '', date });
    setShowAnnualHolidayModal(true);
  };

  const handleSaveAnnualHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    const name = annualHolidayForm.name.trim();
    if (!name || !annualHolidayForm.date) {
      toast.error(isAr ? 'أدخل اسم الإجازة والتاريخ' : 'Enter a holiday name and date');
      return;
    }

    const updated = selectedAnnualHolidayId
      ? annualHolidays.map(holiday => holiday.id === selectedAnnualHolidayId
        ? { ...holiday, name, date: annualHolidayForm.date }
        : holiday)
      : [...annualHolidays, { id: generateId(), name, date: annualHolidayForm.date }];
    updateSettings({ annualHolidays: updated });
    setSelectedAnnualHolidayId(null);
    setAnnualHolidayForm({ name: '', date: '' });
    setShowAnnualHolidayModal(false);
    toast.success(selectedAnnualHolidayId
      ? (isAr ? 'تم تعديل الإجازة بنجاح' : 'Holiday updated successfully')
      : (isAr ? 'تم إضافة الإجازة بنجاح' : 'Holiday added successfully'));
  };

  const handleDeleteAnnualHoliday = (holidayId: string) => {
    updateSettings({ annualHolidays: annualHolidays.filter(holiday => holiday.id !== holidayId) });
    if (selectedAnnualHolidayId === holidayId) {
      setSelectedAnnualHolidayId(null);
      setAnnualHolidayForm({ name: '', date: selectedAnnualHolidayDate });
    }
    toast.success(isAr ? 'تم حذف الإجازة' : 'Holiday deleted');
  };

  return (
    <div className="w-full space-y-2.5 p-2.5 md:p-3">
      {/* Unified Working Hours */}
      <section className="neu-flat space-y-1.5 rounded-2xl border border-white/60 p-2.5 md:p-3">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-1.5">
          <div className="rounded-lg bg-[#702638]/[0.08] p-1.5 text-[#702638]">
            <CalendarClock size={16} />
          </div>
          <h2 className="text-sm font-black text-gray-800">{t('unifiedWorkingHours')}</h2>
        </div>
        <div className="rounded-xl bg-gray-50/80 p-1.5">
          <ShiftSettings 
            globalShift={globalShift}
            setGlobalShift={setGlobalShift}
            handleSaveGlobalShift={handleSaveGlobalShift}
          />
        </div>
      </section>

      <div className="grid items-start gap-2.5 xl:grid-cols-2">
        <section className="neu-flat space-y-1.5 rounded-2xl border border-white/60 p-2.5 md:p-3">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-1.5">
            <div className="rounded-lg bg-[#702638]/[0.08] p-1.5 text-[#702638]">
              <Clock size={16} />
            </div>
            <h2 className="text-sm font-black text-gray-800">{t('weeklyHolidays')}</h2>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-7">
            {WEEK_DAYS.map(day => (
              <button
                key={day}
                onClick={() => {
                  const current = settings.weeklyHolidays || [];
                  const updated = current.includes(day) 
                    ? current.filter(d => d !== day)
                    : [...current, day];
                  updateSettings({ weeklyHolidays: updated });
                }}
                aria-pressed={(settings.weeklyHolidays || []).includes(day)}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-black transition-all ${
                  (settings.weeklyHolidays || []).includes(day)
                    ? 'bg-[#702638] text-white shadow-sm'
                    : 'neu-button text-gray-500 hover:text-[#702638]'
                }`}
              >
                {t(`day_${day.toLowerCase()}`)}
              </button>
            ))}
          </div>
          <p className="text-[9px] font-medium text-gray-400">
            {isAr ? 'اختر يومًا أو أكثر لتحديد العطلة الأسبوعية.' : 'Select one or more weekly days off.'}
          </p>
        </section>

        <SalarySettingsCard className="h-full" compact />
      </div>

      {/* Annual Holidays */}
      <section className="neu-flat space-y-1.5 rounded-2xl border border-white/60 p-2.5 md:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-1.5">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700">
              <CalendarDays size={16} />
            </div>
            <h2 className="text-sm font-black text-gray-800">{t('annualHolidays')}</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex h-8 items-center rounded-lg border border-gray-200 bg-white">
              <button
                type="button"
                onClick={() => setViewYear(year => year - 1)}
                aria-label={isAr ? 'السنة السابقة' : 'Previous year'}
                className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-100 hover:text-[#702638]"
              >
                {isAr ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
              </button>
              <span className="min-w-12 text-center text-xs font-black text-[#702638]">{viewYear}</span>
              <button
                type="button"
                onClick={() => setViewYear(year => year + 1)}
                aria-label={isAr ? 'السنة التالية' : 'Next year'}
                className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-100 hover:text-[#702638]"
              >
                {isAr ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const today = new Date();
                openAnnualHolidayModal(today.getFullYear() === viewYear ? toDateKey(today) : `${viewYear}-01-01`);
              }}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-[#702638] px-3 text-[11px] font-black text-white shadow-sm transition hover:bg-[#5F1F30]"
            >
              <Plus size={14} /> {t('add')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-6">
          {calendarMonths.map(({ month, days }) => (
            <article key={month} className="rounded-lg border border-gray-200/70 bg-white/70 p-1.5">
              <h3 className="mb-0.5 text-center text-[10px] font-black text-gray-700">
                {new Date(viewYear, month, 1).toLocaleDateString(dateLocale, { month: 'long' })}
              </h3>
              <div dir={isAr ? 'rtl' : 'ltr'}>
                <div className="mb-0.5 grid grid-cols-7 gap-px">
                  {weekdayLabels.map((label, index) => (
                    <span key={WEEK_DAYS[index]} className="text-center text-[8px] font-bold text-gray-400">
                      {label}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-px">
                  {days.map((day, index) => {
                    if (day === null) {
                      return <span key={`empty-${index}`} aria-hidden="true" className="h-5" />;
                    }

                    const date = new Date(viewYear, month, day);
                    const dateKey = toDateKey(date);
                    const dateHolidays = holidaysByDate[dateKey] || [];
                    const primaryHoliday = dateHolidays[0];
                    const weekday = WEEK_DAYS[(date.getDay() + 1) % 7];
                    const isWeeklyHoliday = (settings.weeklyHolidays || []).includes(weekday);
                    const isToday = dateKey === toDateKey(new Date());
                    const holidayColor = primaryHoliday ? getHolidayColor(primaryHoliday.name) : null;
                    const eventNames = dateHolidays.map(holiday => holiday.name).join(isAr ? '، ' : ', ');
                    const title = eventNames || (isWeeklyHoliday
                      ? (isAr ? 'إجازة أسبوعية' : 'Weekly holiday')
                      : date.toLocaleDateString(dateLocale, { dateStyle: 'full' }));

                    return (
                      <button
                        key={dateKey}
                        type="button"
                        onClick={() => openAnnualHolidayModal(dateKey)}
                        title={title}
                        aria-label={`${date.toLocaleDateString(dateLocale, { dateStyle: 'full' })}${eventNames ? `: ${eventNames}` : ''}`}
                        className={`relative flex h-5 w-full max-w-6 justify-self-center items-center justify-center rounded border text-[9px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#702638]/30 ${
                          holidayColor
                            ? ''
                            : isWeeklyHoliday
                              ? 'border-[#702638]/20 bg-[#702638]/[0.07] text-[#702638]'
                              : 'border-transparent text-gray-600 hover:border-gray-200 hover:bg-gray-50'
                        } ${isToday ? 'ring-1 ring-amber-400' : ''}`}
                        style={holidayColor ? {
                          backgroundColor: holidayColor.background,
                          color: holidayColor.foreground,
                          borderColor: holidayColor.border,
                          boxShadow: isWeeklyHoliday ? 'inset 0 0 0 1px #702638' : undefined
                        } : undefined}
                      >
                        <span>{day}</span>
                        {dateHolidays.length > 1 && (
                          <span className="absolute bottom-0 flex gap-0.5">
                            {dateHolidays.slice(0, 3).map(holiday => (
                              <span
                                key={holiday.id}
                                className="h-1 w-1 rounded-full"
                                style={{ backgroundColor: getHolidayColor(holiday.name).foreground }}
                              />
                            ))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-gray-100 pt-2">
          {weeklyHolidayNames.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm border border-[#702638]/20 bg-[#702638]/[0.12]" />
              <span className="text-[9px] font-bold text-gray-600">
                {isAr ? `الإجازة الأسبوعية: ${weeklyHolidayNames.join('، ')}` : `Weekly holiday: ${weeklyHolidayNames.join(', ')}`}
              </span>
            </div>
          )}
          {holidayLegend.map(holiday => {
            const color = getHolidayColor(holiday.name);
            return (
              <div key={holiday.id} className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm border" style={{ backgroundColor: color.background, borderColor: color.border }} />
                <span className="text-[9px] font-bold text-gray-600">{holiday.name}</span>
              </div>
            );
          })}
          {weeklyHolidayNames.length === 0 && holidayLegend.length === 0 && (
            <span className="text-[9px] font-medium text-gray-400">
              {isAr ? 'لا توجد مناسبات مسجلة لهذه السنة' : 'No holidays recorded for this year'}
            </span>
          )}
        </div>
      </section>

      {showAnnualHolidayModal && (
        <FullPageModal
          isOpen={showAnnualHolidayModal}
          onClose={() => setShowAnnualHolidayModal(false)}
          contentClassName="max-w-md overflow-hidden min-h-auto"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="neu-flat w-full space-y-4 rounded-2xl p-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-black text-gray-800">
                  {selectedAnnualHolidayId
                    ? (isAr ? 'تعديل الإجازة السنوية' : 'Edit annual holiday')
                    : (isAr ? 'إدارة إجازات اليوم' : 'Manage day holidays')}
                </h3>
                <p className="mt-1 text-[11px] font-semibold text-gray-500">
                  {selectedAnnualHolidayDate
                    ? new Date(`${selectedAnnualHolidayDate}T00:00:00`).toLocaleDateString(dateLocale, { dateStyle: 'full' })
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAnnualHolidayModal(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={16} />
              </button>
            </div>

            {selectedDateHolidays.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-black text-gray-500">
                  {isAr ? 'المناسبات المسجلة في هذا اليوم' : 'Holidays on this date'}
                </p>
                {selectedDateHolidays.map(holiday => {
                  const color = getHolidayColor(holiday.name);
                  return (
                    <div
                      key={holiday.id}
                      className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
                      style={{ backgroundColor: color.background, borderColor: color.border }}
                    >
                      <span className="min-w-0 truncate text-xs font-black" style={{ color: color.foreground }}>
                        {holiday.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAnnualHolidayId(holiday.id);
                            setAnnualHolidayForm({ name: holiday.name, date: holiday.date });
                          }}
                          aria-label={isAr ? `تعديل ${holiday.name}` : `Edit ${holiday.name}`}
                          className="rounded-md p-1.5 text-[#702638] transition hover:bg-white/70"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnualHoliday(holiday.id)}
                          aria-label={isAr ? `حذف ${holiday.name}` : `Delete ${holiday.name}`}
                          className="rounded-md p-1.5 text-red-600 transition hover:bg-white/70"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleSaveAnnualHoliday} className="space-y-3">
              <div className="space-y-1">
                <label className="px-1 text-[10px] font-bold text-gray-500">
                  {isAr ? 'اسم المناسبة' : 'Holiday name'}
                </label>
                <input
                  type="text"
                  required
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 outline-none focus:border-[#702638]/40 focus:ring-2 focus:ring-[#702638]/10"
                  value={annualHolidayForm.name}
                  onChange={event => setAnnualHolidayForm(current => ({ ...current, name: event.target.value }))}
                  placeholder={isAr ? 'مثال: عيد الفطر' : 'e.g. Eid Al-Fitr'}
                />
              </div>
              <div className="space-y-1">
                <label className="px-1 text-[10px] font-bold text-gray-500">
                  {isAr ? 'التاريخ' : 'Date'}
                </label>
                <input
                  type="date"
                  required
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-700 outline-none focus:border-[#702638]/40 focus:ring-2 focus:ring-[#702638]/10"
                  value={annualHolidayForm.date}
                  onChange={event => setAnnualHolidayForm(current => ({ ...current, date: event.target.value }))}
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnnualHolidayId(null);
                    setAnnualHolidayForm({ name: '', date: selectedAnnualHolidayDate });
                  }}
                  className="flex-1 rounded-lg border border-gray-200 py-2 text-xs font-black text-gray-500 transition hover:bg-gray-50"
                >
                  {isAr ? 'إضافة مناسبة أخرى' : 'Add another'}
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-[#702638] py-2 text-xs font-black text-white transition hover:bg-[#5F1F30]"
                >
                  <Save size={14} className="me-1 inline-block" />
                  {selectedAnnualHolidayId ? (isAr ? 'حفظ التعديل' : 'Save changes') : t('save')}
                </button>
              </div>
            </form>
          </motion.div>
        </FullPageModal>
      )}
    </div>
  );
};

export default EmployeeSettingsView;
