import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useAppData } from '../../AppContext';
import { useTranslation } from 'react-i18next';
import { Calculator, Users, Clock3, DollarSign, ListChecks, Layers, Filter, ChevronDown } from 'lucide-react';
import { getEmployeeWorkPeriodState } from '../../src/utils/employeeUtils';

const OperatingCostCard: React.FC = () => {
  const { settings } = useApp();
  const { employees, sections } = useAppData();
  const { t } = useTranslation();
  const isAr = settings.language === 'ar';
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);
  const [isSectionFilterOpen, setIsSectionFilterOpen] = useState(false);
  const sectionFilterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSectionFilterOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!sectionFilterRef.current?.contains(event.target as Node)) {
        setIsSectionFilterOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSectionFilterOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSectionFilterOpen]);

  const toggleSection = (sectionId: string) => {
    setSelectedSectionIds(current => {
      const next = current.includes(sectionId)
        ? current.filter(id => id !== sectionId)
        : [...current, sectionId];
      return next.length === sections.length ? [] : next;
    });
  };

  const selectedSectionsLabel = selectedSectionIds.length === 0
    ? (isAr ? 'كل الأقسام' : 'All departments')
    : isAr
      ? `أقسام محددة (${selectedSectionIds.length})`
      : `${selectedSectionIds.length} selected`;

  const {
    totalEmployees,
    totalBasicSalaries,
    totalAllowances,
    totalMonthlyExpenses,
    totalRenewalCosts,
    totalMonthlyCost,
    totalMonthlyHours,
    costPerHour,
    costPerDay,
    costPerEmployeePerHour,
    hoursPerDay
  } = useMemo(() => {
    const eligibleEmployees = (employees || []).filter((emp) =>
      getEmployeeWorkPeriodState(emp).isActive &&
      (selectedSectionIds.length === 0 || selectedSectionIds.includes(emp.sectionId))
    );
    const totalEmployees = eligibleEmployees.length;
    const totalBasicSalaries = eligibleEmployees.reduce((sum, emp) => sum + (Number(emp.salary) || 0), 0);
    const totalAllowances = eligibleEmployees.reduce((sum, emp) => sum + (emp.allowances?.reduce((inner, item) => inner + (Number(item.amount) || 0), 0) || 0), 0);
    const totalMonthlyExpenses = eligibleEmployees.reduce((sum, emp) => sum + (Number(emp.monthlyExpenses) || 0), 0);
    const totalRenewalCosts = eligibleEmployees.reduce((sum, emp) => sum + (Number(emp.iqamaCost) || 0), 0);

    const totalMonthlyCost = totalBasicSalaries + totalAllowances + totalMonthlyExpenses + totalRenewalCosts;
    const daysInMonth = 30;
    const hoursPerDay = Number(settings.workingHoursPerDay || 8);
    const totalMonthlyHours = daysInMonth * hoursPerDay;
    const costPerDay = totalMonthlyCost / daysInMonth;
    const costPerHour = totalMonthlyHours ? totalMonthlyCost / totalMonthlyHours : 0;
    const costPerEmployeePerHour = totalEmployees && totalMonthlyHours ? totalMonthlyCost / (totalEmployees * totalMonthlyHours) : 0;

    return {
      totalEmployees,
      totalBasicSalaries,
      totalAllowances,
      totalMonthlyExpenses,
      totalRenewalCosts,
      totalMonthlyCost,
      totalMonthlyHours,
      costPerHour,
      costPerDay,
      costPerEmployeePerHour,
      hoursPerDay
    };
  }, [employees, selectedSectionIds, settings.workingHoursPerDay]);

  const formatValue = (value: number) => value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const currency = settings.currency || '';

  return (
    <section className="neu-flat w-full space-y-2 rounded-2xl border border-white/60 p-3">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <div className="rounded-lg bg-[#702638]/[0.08] p-2 text-[#702638]">
            <Calculator size={17} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-black text-gray-800">{isAr ? 'تكلفة تشغيل المصنع' : 'Factory Operating Cost'}</h2>
            <p className="mt-0.5 text-[10px] leading-4 text-gray-500">
              {isAr
                ? 'ملخص شهري للرواتب والبدلات والمصاريف وتكلفة الإقامة.'
                : 'Monthly overview of salaries, allowances, expenses and residency costs.'}
            </p>
          </div>
        </div>

        <div className="relative shrink-0" ref={sectionFilterRef}>
          <button
            type="button"
            aria-expanded={isSectionFilterOpen}
            aria-controls="factory-cost-section-filter"
            onClick={() => setIsSectionFilterOpen(open => !open)}
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 text-[11px] font-bold text-gray-700 shadow-sm transition hover:border-[#702638]/40 hover:text-[#702638] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#702638]/20"
          >
            <Filter size={14} className="text-[#702638]" />
            <span>{selectedSectionsLabel}</span>
            <ChevronDown size={14} className={`transition-transform ${isSectionFilterOpen ? 'rotate-180' : ''}`} />
          </button>

          {isSectionFilterOpen && (
            <div
              id="factory-cost-section-filter"
              dir={isAr ? 'rtl' : 'ltr'}
              className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-gray-200 bg-white p-3 shadow-xl sm:left-auto sm:right-0"
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-gray-100 pb-2">
                <span className="text-xs font-black text-gray-700">
                  {isAr ? 'عرض التكلفة حسب القسم' : 'Filter cost by department'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSectionIds([])}
                  className="text-[10px] font-bold text-[#702638] hover:underline"
                >
                  {isAr ? 'مسح التحديد' : 'Clear'}
                </button>
              </div>

              <div className="max-h-60 space-y-1 overflow-y-auto">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={selectedSectionIds.length === 0}
                    onChange={() => setSelectedSectionIds([])}
                    className="h-4 w-4 accent-[#702638]"
                  />
                  <span>{isAr ? 'كل الأقسام' : 'All departments'}</span>
                </label>
                {sections.map(section => (
                  <label
                    key={section.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSectionIds.includes(section.id)}
                      onChange={() => toggleSection(section.id)}
                      className="h-4 w-4 accent-[#702638]"
                    />
                    <span className="truncate">
                      {isAr ? section.nameAr || section.name : section.nameEn || section.name}
                    </span>
                  </label>
                ))}
                {sections.length === 0 && (
                  <p className="px-2 py-3 text-center text-xs text-gray-400">
                    {isAr ? 'لا توجد أقسام متاحة' : 'No departments available'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <div className="rounded-lg border border-gray-200/70 bg-white/70 px-2.5 py-1.5">
          <p className="text-[9px] font-bold text-gray-400">{isAr ? 'عدد الموظفين' : 'Employees'}</p>
          <p className="mt-0.5 text-lg font-black text-gray-800 tabular-nums">{totalEmployees}</p>
        </div>
        <div className="rounded-lg border border-gray-200/70 bg-white/70 px-2.5 py-1.5">
          <p className="text-[9px] font-bold text-gray-400">{isAr ? 'ساعات اليوم' : 'Hours / Day'}</p>
          <p className="mt-0.5 text-lg font-black text-gray-800 tabular-nums">{hoursPerDay}</p>
        </div>
        <div className="rounded-lg border border-gray-200/70 bg-white/70 px-2.5 py-1.5">
          <p className="text-[9px] font-bold text-gray-400">{isAr ? 'أيام الشهر' : 'Days / Month'}</p>
          <p className="mt-0.5 text-lg font-black text-gray-800 tabular-nums">30</p>
        </div>
        <div className="rounded-lg border border-gray-200/70 bg-white/70 px-2.5 py-1.5">
          <p className="text-[9px] font-bold text-gray-400">{isAr ? 'ساعات الشهر' : 'Monthly Hours'}</p>
          <p className="mt-0.5 text-lg font-black text-gray-800 tabular-nums">{totalMonthlyHours}</p>
        </div>
      </div>

      <div className="grid gap-2 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-2">
          <div className="rounded-xl border border-[#702638]/10 bg-gradient-to-r from-[#702638]/[0.06] to-[#D5B58C]/[0.15] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#702638]">
                <Users size={16} />
                <span className="text-xs font-black">{isAr ? 'تكلفة الموظفين الشهرية' : 'Monthly Employee Cost'}</span>
              </div>
              <p className="text-xl font-black text-gray-800 tabular-nums">{formatValue(totalMonthlyCost)} {currency}</p>
            </div>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2">
            <div className="rounded-lg border border-gray-200/70 bg-white/70 p-2.5">
              <div className="flex items-center gap-2 text-gray-500">
                <DollarSign size={15} />
                <span className="text-[10px] font-bold">{isAr ? 'الرواتب الأساسية' : 'Basic Salaries'}</span>
              </div>
              <p className="mt-1 text-sm font-black text-gray-800 tabular-nums">{formatValue(totalBasicSalaries)} {currency}</p>
            </div>
            <div className="rounded-lg border border-gray-200/70 bg-white/70 p-2.5">
              <div className="flex items-center gap-2 text-gray-500">
                <ListChecks size={15} />
                <span className="text-[10px] font-bold">{isAr ? 'إجمالي البدلات' : 'Total Allowances'}</span>
              </div>
              <p className="mt-1 text-sm font-black text-gray-800 tabular-nums">{formatValue(totalAllowances)} {currency}</p>
            </div>
            <div className="rounded-lg border border-gray-200/70 bg-white/70 p-2.5">
              <div className="flex items-center gap-2 text-gray-500">
                <Layers size={15} />
                <span className="text-[10px] font-bold">{isAr ? 'مصاريف شهرية' : 'Monthly Expenses'}</span>
              </div>
              <p className="mt-1 text-sm font-black text-gray-800 tabular-nums">{formatValue(totalMonthlyExpenses)} {currency}</p>
            </div>
            <div className="rounded-lg border border-gray-200/70 bg-white/70 p-2.5">
              <div className="flex items-center gap-2 text-gray-500">
                <Clock3 size={15} />
                <span className="text-[10px] font-bold">{isAr ? 'تكلفة الإقامة' : 'Renewal Cost'}</span>
              </div>
              <p className="mt-1 text-sm font-black text-gray-800 tabular-nums">{formatValue(totalRenewalCosts)} {currency}</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200/70 bg-white/60 p-3">
          <div className="mb-2 flex items-center gap-2 text-[#702638]">
            <Clock3 size={16} />
            <span className="text-xs font-black">{isAr ? 'تفاصيل التكلفة لكل ساعة' : 'Hourly Cost Details'}</span>
          </div>
          <div className="space-y-1 text-[11px] text-gray-600">
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1">
              <span>{isAr ? 'التكلفة لكل ساعة مصنع' : 'Factory cost per hour'}</span>
              <span className="shrink-0 font-black tabular-nums text-gray-800">{formatValue(costPerHour)} {currency}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1">
              <span>{isAr ? 'التكلفة الفعلية لليوم الواحد داخل المصنع' : 'Actual factory cost per day'}</span>
              <span className="shrink-0 font-black tabular-nums text-gray-800">{formatValue(costPerDay)} {currency}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1">
              <span>{isAr ? 'التكلفة لكل موظف لكل ساعة' : 'Cost / employee / hour'}</span>
              <span className="shrink-0 font-black tabular-nums text-gray-800">{formatValue(costPerEmployeePerHour)} {currency}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1">
              <span>{isAr ? 'عدد ساعات العمل اليومية' : 'Daily working hours'}</span>
              <span className="font-black tabular-nums text-gray-800">{hoursPerDay}</span>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1">
              <span>{isAr ? 'أيام الشهر الثابتة' : 'Fixed days per month'}</span>
              <span className="font-black tabular-nums text-gray-800">30</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span>{isAr ? 'إجمالي ساعات الشهر' : 'Total monthly hours'}</span>
              <span className="font-black tabular-nums text-gray-800">{totalMonthlyHours}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default OperatingCostCard;
