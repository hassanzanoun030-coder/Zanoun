import React, { useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../../AppContext';
import { SubHeaderSearchContext } from './SubHeaderSearchContext';

interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  defaultExpanded?: boolean;
}

/** Shared search icon: collapsed neu button, expands to an input that turns blue while searching. */
const ExpandableSearch: React.FC<ExpandableSearchProps> = ({ value, onChange, placeholder, className = '', defaultExpanded = false }) => {
  const { settings } = useApp();
  const searchHost = useContext(SubHeaderSearchContext);
  const isAr = settings.language === 'ar';
  const hasText = value.trim().length > 0;
  const [expanded, setExpanded] = useState(defaultExpanded || hasText);
  const open = expanded || hasText;
  const inSubHeader = searchHost !== undefined;
  const searchControl = (
    <div className={`relative flex h-[30px] items-center transition-all duration-300 shrink-0 ${open ? (inSubHeader ? 'w-[min(240px,calc(100vw-64px))] min-w-[180px]' : 'flex-1 min-w-[200px]') : (inSubHeader ? 'w-[30px]' : 'w-[30px] me-auto')} ${className}`}>
      <AnimatePresence mode="wait">
        {!open ? (
          <motion.button
            key="search-btn"
            type="button"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => setExpanded(true)}
            title={placeholder || (isAr ? 'بحث' : 'Search')}
            aria-label={placeholder || (isAr ? 'بحث' : 'Search')}
            className="h-[30px] w-[30px] min-w-[30px] rounded-md neu-button text-gray-500 hover:text-blue-500 flex items-center justify-center shrink-0"
          >
            <Search size={16} />
          </motion.button>
        ) : (
          <motion.div
            key="search-input"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: '100%', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            className="relative flex h-[30px] items-center w-full"
          >
            <div className={`absolute inset-0 flex items-center ${isAr ? 'pr-3' : 'pl-3'} pointer-events-none z-10`}>
              <Search size={16} className={hasText ? 'text-white' : 'text-gray-400'} />
            </div>
            <input
              autoFocus
              type="text"
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                if (!e.target.value.trim()) setExpanded(false);
              }}
              onBlur={(e) => { if (!e.currentTarget.value.trim()) setExpanded(false); }}
              placeholder={placeholder || (isAr ? 'بحث...' : 'Search...')}
              className={`w-full h-[30px] ${isAr ? 'pr-10 pl-8' : 'pl-10 pr-8'} rounded-xl text-xs font-bold focus:outline-none transition-all border ${hasText ? 'bg-blue-600 text-white placeholder:text-blue-100 border-blue-600' : 'neu-inset bg-white/60 text-gray-700 placeholder:text-gray-400 border-white/20 focus:bg-white'}`}
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onChange(''); setExpanded(false); }}
              aria-label={isAr ? 'مسح البحث' : 'Clear search'}
              className={`absolute ${isAr ? 'left-2.5' : 'right-2.5'} top-1/2 -translate-y-1/2 transition-colors ${hasText ? '!text-white hover:!text-blue-100' : 'text-gray-400 hover:text-red-500'}`}
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (!inSubHeader) return searchControl;
  return searchHost ? createPortal(searchControl, searchHost) : null;
};

export default ExpandableSearch;
