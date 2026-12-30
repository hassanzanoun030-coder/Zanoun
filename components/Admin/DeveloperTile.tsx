import React, { useState } from 'react';
import DeveloperPanelModal from './DeveloperPanelModal';
import { Code2, Sparkles } from 'lucide-react';
import { useApp } from '../../AppContext';

const DeveloperTile: React.FC = () => {
  const [open, setOpen] = useState(false);
  const { isAr } = useApp();

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-2xl border border-indigo-200/80 bg-gradient-to-l from-indigo-50 via-white to-blue-50 p-3 text-start shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        aria-label={isAr ? 'فتح لوحة المطور' : 'Open Developer Panel'}
      >
        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-blue-500 text-white shadow-md shadow-indigo-200 transition-transform group-hover:scale-105">
          <Code2 size={22} strokeWidth={2.4} />
          <Sparkles size={11} className="absolute -right-1 -top-1 rounded-full bg-white p-0.5 text-amber-500 shadow-sm" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-black text-slate-800">{isAr ? 'المطور' : 'Developer'}</div>
          <div className="truncate text-[10px] font-semibold text-slate-500">
            {isAr ? 'أدوات المطور والهوية البصرية' : 'Developer tools and branding'}
          </div>
        </div>
      </button>

      <DeveloperPanelModal isOpen={open} onClose={() => setOpen(false)} />
    </div>
  );
};

export default DeveloperTile;
