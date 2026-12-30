import React from 'react';
import { Save } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ShiftSettingsProps {
  globalShift: {
    start: string;
    end: string;
    breakStart: string;
    breakEnd: string;
  };
  setGlobalShift: (s: any) => void;
  handleSaveGlobalShift: () => void;
}

const ShiftSettings: React.FC<ShiftSettingsProps> = ({ globalShift, setGlobalShift, handleSaveGlobalShift }) => {
  const { t } = useTranslation();
  
  return (
    <div className="print:hidden flex flex-col gap-1.5 md:flex-row md:flex-wrap md:items-center">
      <div className="flex min-w-[240px] flex-1 items-center justify-between gap-2 rounded-lg border border-gray-200/70 bg-white/60 px-2 py-1">
        <span className="whitespace-nowrap text-[9px] font-black text-gray-500">{t('shift')}</span>
        <div className="flex items-center gap-1">
          <input
            type="time" 
            dir="ltr"
            className="w-[84px] rounded-lg bg-transparent px-1 py-0.5 text-center text-[11px] font-bold text-gray-700 outline-none"
            value={globalShift.start}
            onChange={e => setGlobalShift({...globalShift, start: e.target.value})}
          />
          <span className="text-gray-400">-</span>
          <input 
            type="time" 
            dir="ltr"
            className="w-[84px] rounded-lg bg-transparent px-1 py-0.5 text-center text-[11px] font-bold text-gray-700 outline-none"
            value={globalShift.end}
            onChange={e => setGlobalShift({...globalShift, end: e.target.value})}
          />
        </div>
      </div>

      <div className="flex min-w-[240px] flex-1 items-center justify-between gap-2 rounded-lg border border-gray-200/70 bg-white/60 px-2 py-1">
        <span className="whitespace-nowrap text-[9px] font-black text-gray-500">{t('break')}</span>
        <div className="flex items-center gap-1">
          <input
            type="time" 
            dir="ltr"
            className="w-[84px] rounded-lg bg-transparent px-1 py-0.5 text-center text-[11px] font-bold text-gray-700 outline-none"
            value={globalShift.breakStart}
            onChange={e => setGlobalShift({...globalShift, breakStart: e.target.value})}
          />
          <span className="text-gray-400">-</span>
          <input 
            type="time" 
            dir="ltr"
            className="w-[84px] rounded-lg bg-transparent px-1 py-0.5 text-center text-[11px] font-bold text-gray-700 outline-none"
            value={globalShift.breakEnd}
            onChange={e => setGlobalShift({...globalShift, breakEnd: e.target.value})}
          />
        </div>
      </div>

      <button 
        onClick={handleSaveGlobalShift}
        className="flex items-center justify-center gap-1.5 rounded-lg bg-[#702638] px-3 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:bg-[#5F1F30] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#702638]/30"
      >
        <Save size={13} /> {t('saveTimes')}
      </button>
    </div>
  );
};

export default ShiftSettings;
