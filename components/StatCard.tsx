
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../AppContext';
import { 
  ChevronDown, 
  ChevronUp,
  LucideIcon
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  LabelList
} from 'recharts';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  secondaryValue?: string | number;
  secondaryLabel?: string;
  color?: string;
  isPulse?: boolean;
  gradient?: string;
  items?: string[];
  chartData?: any[];
  percentage?: number;
  forceBlackValue?: boolean;
  viewMode?: 'standard' | 'compact' | 'list' | 'icon' | 'table' | 'harmony';
  isAr?: boolean;
  t: (key: string) => string;
}

const StatCard: React.FC<StatCardProps> = React.memo(({ 
  icon: Icon, 
  label, 
  value, 
  secondaryValue,
  secondaryLabel,
  color, 
  isPulse, 
  gradient, 
  items = [], 
  chartData, 
  percentage,
  forceBlackValue,
  viewMode = 'standard',
  isAr = false,
  t
}) => {
  const { settings } = useApp();
  const [isExpanded, setIsExpanded] = useState(false);

  const displayColor = useMemo(() => {
    const colors: any = {
      blue: '#3498db',
      emerald: '#2ecc71',
      orange: '#f39c12',
      red: '#e74c3c',
      purple: '#9b59b6',
      yellow: '#f1c40f'
    };

    if (color && colors[color]) {
      return colors[color];
    }

    if (chartData && chartData.length > 0) {
      const match = chartData.find((d: any) => d.value === value || d.name === label);
      if (match) return match.color;
      return chartData[0].color;
    }
    
    return '#3498db';
  }, [chartData, value, label, color]);

  if (viewMode === 'icon') {
    return (
      <div 
        className="neu-flat p-3 rounded-2xl flex flex-col items-center gap-2 cursor-pointer border-2 relative"
        style={{ borderColor: displayColor }}
      >
        <div className={`w-10 h-10 neu-button rounded-xl flex items-center justify-center text-${color}-500 bg-white/5`}>
          <Icon size={20} />
        </div>
        <span className="text-[9px] font-black text-gray-700 text-center leading-tight w-full truncate">{label}</span>
        <div className="flex flex-col items-center">
          <p className="text-sm font-black text-gray-900 leading-none">{value}</p>
          {secondaryValue !== undefined && (
            <p className="text-[10px] font-black text-emerald-600 mt-0.5">{secondaryValue}</p>
          )}
        </div>
        {isPulse && <div className="absolute top-1 right-1 w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse shadow-sm" />}
      </div>
    );
  }

  if (viewMode === 'list') {
    return (
      <div 
        className="neu-flat p-4 rounded-2xl flex items-center gap-4 border-2"
        style={{ borderColor: displayColor, height: 'var(--list-item-height)' }}
      >
        <div className={`w-12 h-12 neu-button rounded-xl flex items-center justify-center text-${color}-500 bg-white/5`}>
          <Icon size={24} />
        </div>
        <div className="flex-1">
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
          <div className="flex items-baseline gap-3 mt-1">
            <p className="text-xl font-black text-gray-900 leading-none">{value}</p>
            {secondaryValue !== undefined && (
              <p className="text-sm font-black text-emerald-600 leading-none">{secondaryValue}</p>
            )}
          </div>
        </div>
        {isPulse && <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shadow-sm" />}
      </div>
    );
  }

  if (viewMode === 'table') {
    return (
      <div 
        className="neu-flat p-2 rounded-xl flex items-center gap-4 border-2 w-full"
        style={{ borderColor: displayColor, height: 'var(--list-item-height)' }}
      >
        <div className={`w-8 h-8 neu-button rounded-lg flex items-center justify-center text-${color}-500 bg-white/5 shrink-0`}>
          <Icon size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest truncate">{label}</p>
          {secondaryLabel && <p className="text-[9px] text-gray-500 mt-1 truncate">{secondaryLabel}</p>}
        </div>
        <div className="w-24 h-8 shrink-0">
          {chartData && (
            <ResponsiveContainer width="100%" height={32}>
              <BarChart data={chartData}>
                <Bar dataKey="value">
                  {chartData.map((entry: any, index: number) => (
                    <Cell key={`stat-${label}-cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="w-20 text-right shrink-0">
          <p className="text-lg font-black text-gray-900 leading-none tabular-nums" style={{ color: forceBlackValue ? '#000' : displayColor }}>{value}</p>
          {secondaryValue !== undefined && (
            <p className="text-[10px] font-black text-emerald-600 tabular-nums">{secondaryValue}</p>
          )}
        </div>
        <div className="flex items-center gap-1 w-12 shrink-0">
          <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: displayColor }} />
          <span className="text-[7px] font-black text-gray-400 uppercase tracking-widest">Live</span>
        </div>
      </div>
    );
  }

  if (viewMode === 'harmony') {
    return (
      <div 
        className="neu-flat p-3 rounded-2xl flex items-center gap-4 border-2 min-w-[200px] flex-1"
        style={{ borderColor: displayColor }}
      >
        <div className={`w-10 h-10 neu-button rounded-xl flex items-center justify-center text-${color}-500 bg-white/5 shrink-0`}>
          <Icon size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest truncate">{label}</p>
          <div className="flex items-baseline gap-2 mt-0.5">
            <p className="text-lg font-black text-gray-900 leading-none tabular-nums">{value}</p>
            {secondaryValue !== undefined && (
              <p className="text-[11px] font-black text-emerald-600 tabular-nums">{secondaryValue}</p>
            )}
          </div>
        </div>
        <div className="w-16 h-8 shrink-0">
          {chartData && (
            <ResponsiveContainer width="100%" height={32}>
              <BarChart data={chartData}>
                <Bar dataKey="value">
                  {chartData.map((entry: any, index: number) => (
                        <Cell key={`stat-${label}-cell-${index}`} fill={entry.color} />
                      ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        {isPulse && <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse shadow-sm shrink-0" />}
      </div>
    );
  }

  const isCompact = viewMode === 'compact';

  return (
    <div 
      className={`relative overflow-hidden ${isCompact ? 'p-2' : 'p-3'} rounded-2xl flex flex-col gap-1 flex-1 min-w-0 neu-flat border-2 ${gradient || ''} gpu-accelerated`}
      style={{ borderColor: gradient ? 'transparent' : displayColor }}
    >
      <div className="flex items-center justify-between">
        <p className={`${gradient ? 'text-white' : 'text-black'} ${isCompact ? 'text-[10px]' : 'text-[12px]'} font-black uppercase tracking-widest truncate max-w-[85%]`}>{label}</p>
        {isPulse && <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_5px_rgba(16,185,129,0.5)]" />}
      </div>

      <div className="flex flex-col gap-2 flex-1 justify-center">
        <div className="flex flex-col">
          {percentage !== undefined && (
            <div className={`relative ${isCompact ? 'w-8 h-8 mb-1' : 'w-10 h-10 mb-2'} flex items-center justify-center`}>
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="16"
                  fill="none"
                  stroke="rgba(0,0,0,0.05)"
                  strokeWidth="3.5"
                />
                <motion.circle
                  initial={{ strokeDasharray: "0, 100" }}
                  animate={{ strokeDasharray: `${percentage}, 100` }}
                  transition={{ duration: 1, ease: "easeOut" }}
                  cx="18"
                  cy="18"
                  r="16"
                  fill="none"
                  stroke={displayColor}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className={`${isCompact ? 'text-[7px]' : 'text-[9px]'} font-black`} style={{ color: displayColor }}>
                  {Math.round(percentage)}%
                </span>
              </div>
            </div>
          )}
          <p 
            className={`${isCompact ? 'text-2xl' : 'text-4xl'} font-black tracking-tighter tabular-nums truncate leading-tight`}
            style={{ color: gradient ? '#fff' : (forceBlackValue ? '#000' : displayColor) }}
          >
            {value}
          </p>
          {secondaryValue !== undefined && (
            <p className={`${isCompact ? 'text-[12px]' : 'text-[15px]'} font-black text-emerald-600 tabular-nums truncate leading-tight`}>
              {secondaryValue}
            </p>
          )}
        </div>
        
        <div className="flex items-center justify-between mt-auto">
          <div className="flex items-center gap-1.5">
            <div 
              className={`${isCompact ? 'w-1.5 h-1.5' : 'w-2 h-2'} rounded-full animate-pulse`} 
              style={{ 
                backgroundColor: displayColor,
                boxShadow: `0 0 8px ${displayColor}99` 
              }} 
            />
            <span className={`${isCompact ? 'text-[7px]' : 'text-[8px]'} font-black text-text-dim uppercase tracking-widest opacity-70`}>Live</span>
          </div>
          
          <div className={`${isCompact ? 'w-12 h-8' : 'w-16 h-10'} opacity-50 hover:opacity-100 transition-opacity`}>
            {chartData && (
              <ResponsiveContainer width="100%" height={40}>
                <BarChart data={chartData}>
                  <Bar dataKey="value">
                    {chartData.map((entry: any, index: number) => (
                            <Cell key={`stat-${label}-cell-${index}`} fill={entry.color} />
                          ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {items.length > 0 && !isCompact && (
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className="mt-1 w-full flex justify-center text-gray-400 hover:text-accent transition-colors pt-1 border-t border-white/5"
        >
          {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} className="animate-bounce" />}
        </button>
      )}

      {isExpanded && items.length > 0 && (
        <div
          className="overflow-hidden"
        >
          <div className="pt-2 space-y-1">
            {items.slice(0, 10).map((item: string, idx: number) => (
              <div key={`stat-item-${label}-${idx}`} className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 border border-white/5">
                <div className={`w-1 h-1 rounded-full bg-${color}-500`} />
                <span className="text-[8px] font-bold text-text-main truncate">{item}</span>
              </div>
            ))}
            {items.length > 10 && (
              <p className="text-[7px] text-center text-text-dim font-bold">+{items.length - 10} {t('more')}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export default StatCard;
