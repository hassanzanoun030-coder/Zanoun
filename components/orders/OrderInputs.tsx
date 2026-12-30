import React, { useEffect, useLayoutEffect, useRef, useState, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Play, Pause, X, Search } from 'lucide-react';
import { SectionItemStatus } from '../../types';
import { autocompleteManager, normalizeAutocompleteText, useAutocompleteState } from '../../src/services/autocompleteManager';

export const AutocompleteInput = ({ 
  value, 
  onChange, 
  onSelect,
  onKeyDown,
  placeholder, 
  suggestions = [], 
  className = "",
  isAr = false,
  inputRef: externalRef,
  readOnly = false,
  contextName,
  fieldId,
  entity,
  ...props
}: { 
  value: string, 
  onChange: (val: string) => void, 
  onSelect?: (suggestion: string) => void,
  onKeyDown?: (e: React.KeyboardEvent) => void,
  placeholder?: string, 
  suggestions?: string[],
  className?: string,
  isAr?: boolean,
  inputRef?: React.RefObject<HTMLInputElement | null> | ((el: HTMLInputElement | null) => void),
  readOnly?: boolean,
  contextName?: string,
  fieldId?: string,
  entity?: string,
  [key: string]: any
}) => {
  const generatedFieldId = useId();
  const resolvedFieldId = fieldId || generatedFieldId;
  const autocompleteState = useAutocompleteState();
  const showSuggestions = autocompleteState.activeFieldId === resolvedFieldId && autocompleteState.isOpen;
  const [activeIndex, setActiveIndex] = useState(-1);
  const [portalStyle, setPortalStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const internalRef = useRef<HTMLInputElement>(null);
  
  // Handle both RefObject and callback ref
  const setRef = (el: HTMLInputElement | null) => {
    if (typeof externalRef === 'function') {
      externalRef(el);
    } else if (externalRef) {
      (externalRef as any).current = el;
    }
    (internalRef as any).current = el;
  };

  const filteredSuggestions = useMemo(() => {
    if (readOnly) return [];

    const normalizedSuggestions = Array.from(
      new Map(
        suggestions
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => [normalizeAutocompleteText(s), s.trim()])
      ).values()
    );

    if (!value || value.trim().length < 1) return [];

    const lowerValue = normalizeAutocompleteText(value);
    const scored = normalizedSuggestions
      .filter((s) => {
        const normalizedSuggestion = normalizeAutocompleteText(s);
        return normalizedSuggestion !== lowerValue && normalizedSuggestion.includes(lowerValue);
      })
      .map((s) => {
        const lowerS = normalizeAutocompleteText(s);
        let score = 0;
        score += 100;
        if (lowerS.startsWith(lowerValue)) score += 40;
        if (contextName) {
          const context = contextName.toLowerCase();
          if (context.includes('client') && lowerS.includes('client')) score += 5;
          if (context.includes('represent') && (lowerS.includes('rep') || lowerS.includes('represent'))) score += 5;
          if (context.includes('item') && (lowerS.includes('item') || lowerS.includes('product'))) score += 5;
          if (context.includes('unit')) score += 3;
          if (context.includes('spec')) score += 3;
        }
        return { text: s, score };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      return scored.slice(0, 6).map(item => item.text);
    }

    // When user has typed something but there are no scored matches,
    // hide non-similar suggestions instead of showing unrelated items.
    return [];
  }, [value, suggestions, contextName, readOnly]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        showSuggestions &&
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !portalRef.current?.contains(target)
      ) autocompleteManager.close();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => () => {
    if (autocompleteManager.getSnapshot().activeFieldId === resolvedFieldId) autocompleteManager.close();
  }, [resolvedFieldId]);

  useEffect(() => {
    if (showSuggestions && filteredSuggestions.length > 0) {
      setActiveIndex(0);
    } else {
      setActiveIndex(-1);
    }
  }, [showSuggestions, filteredSuggestions.length]);

  // Scroll active suggestion into view when navigating with keyboard
  useEffect(() => {
    if (!showSuggestions || activeIndex < 0) return;
    try {
      const el = containerRef.current?.querySelector(`[data-suggestion-index=\"${activeIndex}\"]`) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    } catch (err) {
      // ignore
    }
  }, [activeIndex, showSuggestions]);

  useLayoutEffect(() => {
    if (!containerRef.current) return;

    const input = internalRef.current;
    if (!input || !showSuggestions) return;

    const rect = input.getBoundingClientRect();
    setPortalStyle({
      position: 'fixed',
      top: rect.bottom + 2,
      left: rect.left,
      width: rect.width,
      zIndex: 9999,
      maxHeight: '240px',
      overflowY: 'auto',
      pointerEvents: 'auto'
    });
  }, [showSuggestions, filteredSuggestions.length]);

  useEffect(() => {
    if (!showSuggestions) return;
    const updatePosition = () => {
      const input = internalRef.current;
      if (!input) return;
      const rect = input.getBoundingClientRect();
      setPortalStyle(prev => ({ ...prev, top: rect.bottom + 2, left: rect.left, width: rect.width }));
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [showSuggestions]);


  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (showSuggestions && filteredSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(prev => (prev + 1) % filteredSuggestions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(prev => (prev - 1 + filteredSuggestions.length) % filteredSuggestions.length);
      } else if (e.key === 'Enter' && activeIndex >= 0) {
        e.preventDefault();
        const selected = filteredSuggestions[activeIndex];
        if (onSelect) onSelect(selected);
        onChange(selected);
        autocompleteManager.close();
        setActiveIndex(-1);
      } else if (e.key === 'Escape') {
        autocompleteManager.close();
        setActiveIndex(-1);
      }
    }
    
    if (onKeyDown) onKeyDown(e);
  };

  return (
    <div ref={containerRef} className="relative flex-1">
      <input 
        ref={setRef}
        className={className}
        placeholder={placeholder}
        value={value}
        onChange={e => {
          if (readOnly) return;
          const nextValue = e.target.value;
          onChange(nextValue);
          if (nextValue.trim().length >= 1) {
            autocompleteManager.open(resolvedFieldId, entity || contextName || 'generic', nextValue);
          } else {
            autocompleteManager.close();
          }
          setActiveIndex(-1);
        }}
        onFocus={() => !readOnly && autocompleteManager.focus(resolvedFieldId)}
        onKeyDown={handleKeyDown}
        readOnly={readOnly}
        {...props}
      />
      
      {showSuggestions && filteredSuggestions.length > 0 && createPortal(
          <motion.div 
            ref={portalRef}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            style={portalStyle}
            className="bg-white/95 backdrop-blur-md rounded-2xl shadow-[0_20px_80px_rgba(0,0,0,0.12)] border border-slate-200 overflow-hidden neu-flat"
          >
            {filteredSuggestions.map((suggestion, idx) => (
              <div 
                data-suggestion-index={idx}
                key={`${suggestion}-${idx}`}
                className={`px-2.5 py-1 text-[11px] leading-4 cursor-pointer transition-colors flex items-center gap-1.5 ${
                  activeIndex === idx ? 'bg-blue-500 text-white' : 'hover:bg-blue-50 text-gray-700'
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (onSelect) onSelect(suggestion);
                  onChange(suggestion);
                  autocompleteManager.close();
                  setActiveIndex(-1);
                  internalRef.current?.focus();
                }}
              >
                <Search size={10} className={activeIndex === idx ? 'text-white/70' : 'text-blue-400'} />
                <span className="truncate">{suggestion}</span>
              </div>
            ))}
          </motion.div>, document.body)}
    </div>
  );
};

export const ProductionStatusToggle = ({ 
  status, 
  onToggle,
  isAr
}: { 
  status: SectionItemStatus, 
  onToggle: (newStatus: SectionItemStatus) => void,
  isAr: boolean
}) => {
  const { t } = useTranslation();
  const isRunning = status === 'running';
  
  return (
    <div 
      dir="ltr"
      onClick={() => onToggle(isRunning ? 'paused' : 'running')}
      className={`w-12 h-6 rounded-full p-1 cursor-pointer transition-all duration-300 flex items-center relative ${
        isRunning ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]' : 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.5)]'
      } neu-inset ${isRunning ? 'justify-end' : 'justify-start'}`}
      title={isRunning ? t('orders.runningAuto') : t('orders.pausedManual')}
    >
      <motion.div 
        layout
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className="w-4 h-4 bg-white rounded-full shadow-md z-10 flex items-center justify-center"
      >
        {isRunning ? (
          <Play size={8} className="text-emerald-600 fill-emerald-600" />
        ) : (
          <Pause size={8} className="text-red-600 fill-red-600" />
        )}
      </motion.div>
      <div className="absolute inset-0 flex justify-between items-center px-2 pointer-events-none">
        <Pause size={10} className={`${isRunning ? 'text-white/20' : 'text-white'} transition-colors`} />
        <Play size={10} className={`${isRunning ? 'text-white' : 'text-white/20'} transition-colors`} />
      </div>
    </div>
  );
};

export const NumberedSpecsInput = ({ value, onChange, isAr, suggestions = [] }: { value: string, onChange: (val: string) => void, isAr: boolean, suggestions?: string[] }) => {
  const { t } = useTranslation();
  const specs = value ? value.split('\n') : [''];
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const handleSpecChange = (index: number, qty: string, text: string) => {
    const newSpecs = [...specs];
    const newSpec = qty || text.includes(' | ') ? `${qty} | ${text}` : text;
    newSpecs[index] = newSpec;
    
    // If typing in the last line and it's not empty, add a new empty line
    if (index === specs.length - 1 && newSpec.trim() !== '') {
      newSpecs.push('');
    }
    
    onChange(newSpecs.join('\n'));
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (index < specs.length - 1) {
        inputRefs.current[index + 1]?.focus();
      } else if (specs[index].trim() !== '') {
        onChange([...specs, ''].join('\n'));
        setTimeout(() => {
          inputRefs.current[index + 1]?.focus();
        }, 0);
      }
    }
  };

  const removeSpec = (index: number) => {
    if (specs.length > 1) {
      const newSpecs = specs.filter((_, i) => i !== index);
      onChange(newSpecs.join('\n'));
    } else {
      onChange('');
    }
  };

  return (
    <div className="space-y-1.5">
      <label className="text-[9px] font-black text-gray-400 uppercase px-2 flex items-center gap-2">
        <div className="w-1 h-2.5 bg-blue-500 rounded-full"></div>
        {t('orders.technicalSpecsAndMeasurements')}
      </label>
      <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
        <div className="flex items-center bg-gray-50 border-b border-gray-200 text-[9px] font-black text-gray-400 uppercase">
          <div className="w-8 text-center py-1.5">#</div>
          <div className="w-16 text-center py-1.5 border-x border-gray-200">{t('orders.qty')}</div>
          <div className="flex-1 px-3 py-1.5">{t('orders.technicalSpecification')}</div>
          <div className="w-8 py-1.5"></div>
        </div>
        <div className="divide-y divide-gray-100">
          {specs.map((spec, idx) => {
            const parts = spec.split(' | ');
            const qty = parts.length > 1 ? parts[0] : '';
            const text = parts.length > 1 ? parts.slice(1).join(' | ') : spec;
            
            return (
              <div key={`spec-${idx}`} className="flex items-center group/spec hover:bg-blue-50/20 transition-colors">
                <div className="w-8 h-8 flex items-center justify-center text-[10px] font-black text-gray-300 bg-gray-50/30">
                  {idx + 1}
                </div>
                <input 
                  className="w-16 h-8 p-1.5 bg-transparent outline-none font-black text-blue-600 text-center text-xs border-x border-gray-100 focus:bg-white transition-all"
                  placeholder="-"
                  value={qty}
                  onChange={e => handleSpecChange(idx, e.target.value, text)}
                  onKeyDown={e => handleKeyDown(e, idx)}
                />
                <div className="flex-1">
                  <AutocompleteInput 
                    inputRef={{ current: inputRefs.current[idx] } as any}
                    className="w-full h-8 p-1.5 bg-transparent outline-none font-bold text-xs border-none focus:bg-white transition-all text-gray-700"
                    placeholder={t('orders.enterSpecificationWithIndex', { index: idx + 1 })}
                    value={text}
                    onChange={val => handleSpecChange(idx, qty, val)}
                    onKeyDown={e => handleKeyDown(e, idx)}
                    suggestions={suggestions}
                    isAr={isAr}
                  />
                </div>
                <div className="w-8 h-8 flex items-center justify-center">
                  {(spec.trim() !== '' || specs.length > 1) && (
                    <button onClick={() => removeSpec(idx)} className="p-1.5 text-red-300 opacity-0 group-hover/spec:opacity-100 transition-opacity hover:text-red-500">
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const NumberedSpecsInputCompact = ({ value, onChange, isAr, suggestions = [], readOnly = false, className = "", contextName }: { value: string, onChange: (val: string) => void, isAr: boolean, suggestions?: string[], readOnly?: boolean, className?: string, contextName?: string }) => {
  const { t } = useTranslation();
  const specs = value ? value.split('\n') : [''];
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const handleSpecChange = (index: number, qty: string, text: string) => {
    if (readOnly) return;
    const newSpecs = [...specs];
    const newSpec = (qty || text.includes(' | ')) ? `${qty} | ${text}` : text;
    newSpecs[index] = newSpec;
    
    if (index === specs.length - 1 && newSpec.trim() !== '') {
      newSpecs.push('');
    }
    
    onChange(newSpecs.join('\n'));
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (index < specs.length - 1) {
        inputRefs.current[index + 1]?.focus();
      } else if (specs[index].trim() !== '') {
        onChange([...specs, ''].join('\n'));
        setTimeout(() => {
          inputRefs.current[index + 1]?.focus();
        }, 0);
      }
    }
  };

  const removeSpec = (index: number) => {
    if (specs.length > 1) {
      const newSpecs = specs.filter((_, i) => i !== index);
      onChange(newSpecs.join('\n'));
    } else {
      onChange('');
    }
  };

  return (
    <div className={`flex flex-col border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm ${className}`}>
      <div className="flex items-center bg-gray-50/80 border-b border-gray-200 text-[8px] font-black text-gray-400 uppercase tracking-wider">
        <div className="w-6 text-center py-0.5">#</div>
        <div className="w-12 text-center py-0.5 border-x border-gray-200">{t('orders.qty')}</div>
        <div className="flex-1 px-2 py-0.5">{t('orders.technicalSpecsAndMeasurements')}</div>
        <div className="w-6 py-0.5"></div>
      </div>
      <div className="divide-y divide-gray-100">
        {specs.map((spec, idx) => {
          const parts = spec.split(' | ');
          const qty = parts.length > 1 ? parts[0] : '';
          const text = parts.length > 1 ? parts.slice(1).join(' | ') : spec;
          
          return (
            <div key={`compact-spec-${idx}`} className="flex items-center group/spec w-full hover:bg-blue-50/30 transition-colors">
              <div className="w-6 h-6 flex items-center justify-center text-[9px] font-black text-gray-300 bg-gray-50/30">
                {idx + 1}
              </div>
              <input 
                className="w-12 h-6 p-0.5 bg-transparent outline-none font-black text-blue-600 text-center text-[10px] border-x border-gray-100 focus:bg-white transition-all"
                placeholder="-"
                value={qty}
                onChange={e => handleSpecChange(idx, e.target.value, text)}
                onKeyDown={e => handleKeyDown(e, idx)}
                readOnly={readOnly}
              />
              <div className="flex-1">
                <AutocompleteInput 
                  inputRef={{ current: inputRefs.current[idx] } as any}
                  contextName={contextName}
                  className="w-full h-6 p-0.5 bg-transparent outline-none font-bold text-[10px] border-none focus:bg-white transition-all text-gray-700"
                  placeholder={t('orders.enterSpecification')}
                  value={text}
                  onChange={val => handleSpecChange(idx, qty, val)}
                  onKeyDown={e => handleKeyDown(e, idx)}
                  suggestions={suggestions}
                  isAr={isAr}
                  readOnly={readOnly}
                />
              </div>
              <div className="w-6 h-6 flex items-center justify-center">
                {!readOnly && (spec.trim() !== '' || specs.length > 1) && (
                  <button onClick={() => removeSpec(idx)} className="p-0.5 text-red-300 opacity-0 group-hover/spec:opacity-100 transition-opacity hover:text-red-500">
                    <X size={10} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
