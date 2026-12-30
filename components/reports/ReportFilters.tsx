import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Filter, Calendar, Grid3X3, List, Mail, CalendarRange, ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import { useClickOutside } from '../../hooks/useClickOutside';

interface ReportFiltersProps {
  isAr: boolean;
  filterType: 'day' | 'month' | 'year' | 'range';
  setFilterType: (type: 'day' | 'month' | 'year' | 'range') => void;
  startDate: string;
  setStartDate: (date: string) => void;
  endDate: string;
  setEndDate: (date: string) => void;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  selectedYear: string;
  setSelectedYear: (year: string) => void;
  sortBy: 'date' | 'name' | 'status';
  setSortBy: (sort: 'date' | 'name' | 'status') => void;
  compact?: boolean;
}

const ReportFilters: React.FC<ReportFiltersProps> = ({
  isAr,
  filterType,
  setFilterType,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  selectedMonth,
  setSelectedMonth,
  selectedYear,
  setSelectedYear,
  sortBy,
  setSortBy,
  compact
}) => {
  const { t } = useTranslation();
  const [showDropdown, setShowDropdown] = useState(false);
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const sortDropdownRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (showDropdown && filterButtonRef.current) {
      const rect = filterButtonRef.current.getBoundingClientRect();
      setDropdownPos({ top: rect.bottom + 8, left: rect.left });
      
      const handleScroll = () => {
        const newRect = filterButtonRef.current?.getBoundingClientRect();
        if (newRect) {
          setDropdownPos({ top: newRect.bottom + 8, left: newRect.left });
        }
      };
      
      window.addEventListener('scroll', handleScroll);
      return () => window.removeEventListener('scroll', handleScroll);
    }
  }, [showDropdown]);

  useClickOutside(dropdownRef, () => {
    if (showDropdown) setShowDropdown(false);
  });

  useClickOutside(sortDropdownRef, () => {
    if (showSortDropdown) setShowSortDropdown(false);
  });

  return (
    <div className={`flex items-center gap-2 ${compact ? "w-full" : "mb-6"}`} dir={isAr ? "rtl" : "ltr"}>
      <div className="flex items-center gap-1 bg-white/40 p-1 rounded-xl neu-inset overflow-visible">
        {[
          { id: 'day', label: isAr ? 'يوم' : 'Day', icon: Calendar },
          { id: 'month', label: isAr ? 'شهر' : 'Month', icon: Calendar },
          { id: 'year', label: isAr ? 'سنة' : 'Year', icon: Calendar },
          { id: 'range', label: isAr ? 'تاريخ' : 'Date', icon: CalendarRange }
        ].map((type) => (
          <button
            key={type.id}
            ref={type.id === filterType ? filterButtonRef : null}
            onClick={() => {
              if (filterType === type.id) {
                setShowDropdown(!showDropdown);
              } else {
                setFilterType(type.id as any);
                setShowDropdown(true);
              }
            }}
            className={`px-3 py-1.5 rounded-lg text-[9px] font-black transition-all flex items-center gap-2 ${filterType === type.id ? "bg-white shadow-sm text-blue-600" : "text-gray-400 hover:text-gray-600"}`}
          >
            <type.icon size={12} />
            <span className="hidden md:inline">{type.label}</span>
          </button>
        ))}
      </div>

      {showDropdown && createPortal(
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setShowDropdown(false)} />
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            style={{ top: dropdownPos.top, left: dropdownPos.left }}
            className={`fixed z-[9999] bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/40 p-4 w-64 flex flex-col gap-4`}
          >
            <div className="space-y-3">
              <div className="space-y-3 pt-2">
                {filterType === 'day' && (
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-gray-400 uppercase px-1">{isAr ? 'التاريخ' : 'Date'}</label>
                    <div className="relative group overflow-hidden">
                      <div className={`absolute inset-y-0 ${isAr ? 'right-3' : 'left-3'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                        <Calendar size={12} />
                      </div>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className={`neu-inset ${isAr ? 'pr-10' : 'pl-10'} w-full py-2 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400/20 transition-all bg-white/50`}
                      />
                    </div>
                  </div>
                )}

                {filterType === 'month' && (
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-gray-400 uppercase px-1">{isAr ? 'الشهر' : 'Month'}</label>
                    <div className="relative group overflow-hidden">
                      <div className={`absolute inset-y-0 ${isAr ? 'right-3' : 'left-3'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                        <Calendar size={12} />
                      </div>
                      <input
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className={`neu-inset ${isAr ? 'pr-10' : 'pl-10'} w-full py-2 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400/20 transition-all bg-white/50`}
                      />
                    </div>
                  </div>
                )}

                {filterType === 'year' && (
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-gray-400 uppercase px-1">{isAr ? 'السنة' : 'Year'}</label>
                    <div className="relative group overflow-hidden">
                      <div className={`absolute inset-y-0 ${isAr ? 'right-3' : 'left-3'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                        <Calendar size={12} />
                      </div>
                      <select
                        value={selectedYear}
                        onChange={(e) => setSelectedYear(e.target.value)}
                        className={`neu-inset ${isAr ? 'pr-10' : 'pl-10'} w-full py-2 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400/20 transition-all bg-white/50 appearance-none`}
                      >
                        {Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i).map(year => (
                          <option key={`year-${year}`} value={year.toString()}>{year}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {filterType === 'range' && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-gray-400 uppercase px-1">{isAr ? 'من' : 'From'}</label>
                      <div className="relative group overflow-hidden">
                        <div className={`absolute inset-y-0 ${isAr ? 'right-3' : 'left-3'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                          <Calendar size={12} />
                        </div>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className={`neu-inset ${isAr ? 'pr-10' : 'pl-10'} w-full py-2 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400/20 transition-all bg-white/50`}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-gray-400 uppercase px-1">{isAr ? 'إلى' : 'To'}</label>
                      <div className="relative group overflow-hidden">
                        <div className={`absolute inset-y-0 ${isAr ? 'right-3' : 'left-3'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-blue-500 transition-colors`}>
                          <Calendar size={12} />
                        </div>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className={`neu-inset ${isAr ? 'pr-10' : 'pl-10'} w-full py-2 rounded-xl text-xs font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-400/20 transition-all bg-white/50`}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            <div className="flex gap-2 pt-2 border-t border-gray-100">
              <button 
                onClick={() => {
                  setStartDate(new Date().toISOString().split('T')[0]);
                  setEndDate(new Date().toISOString().split('T')[0]);
                  setSelectedMonth(new Date().toISOString().slice(0, 7));
                  setSelectedYear(new Date().getFullYear().toString());
                  setShowDropdown(false);
                }}
                className="flex-1 py-1.5 rounded-lg text-[10px] font-black text-gray-400 hover:bg-gray-50 transition-all"
              >
                {isAr ? 'إعادة تعيين' : 'Reset'}
              </button>
              <button 
                onClick={() => setShowDropdown(false)}
                className="flex-1 py-1.5 rounded-lg bg-blue-50 text-blue-600 text-[10px] font-black active:scale-95 transition-all"
              >
                {isAr ? 'تطبيق' : 'Apply'}
              </button>
            </div>
          </motion.div>
        </>,
        document.body
      )}

      <div className="flex-grow" />
    </div>
  );
};


export default ReportFilters;
