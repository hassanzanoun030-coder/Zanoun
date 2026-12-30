import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Clock } from 'lucide-react';

interface TimePickerProps {
  value?: string; // expected HH:MM (24h) or empty
  onChange: (v: string) => void;
  placeholder?: string;
}

const itemHeight = 28; // px
const visibleItems = 12;

const pad = (n: number) => n.toString().padStart(2, '0');

const TimePicker: React.FC<TimePickerProps> = ({ value, onChange, placeholder }) => {
  const [open, setOpen] = useState(false);
  const [hour, setHour] = useState<number | null>(null);
  const [minute, setMinute] = useState<number | null>(null);
  const [meridiem, setMeridiem] = useState<'AM' | 'PM'>('AM');
  const ref = useRef<HTMLDivElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const [popupStyle, setPopupStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    if (!value) return;
    const parts = value.split(':');
    if (parts.length !== 2) return;
    let h = Number(parts[0]);
    const m = Number(parts[1]);
    if (isNaN(h) || isNaN(m)) return;
    const md = h >= 12 ? 'PM' : 'AM';
    if (h === 0) h = 12;
    if (h > 12) h = h - 12;
    setHour(h);
    setMinute(m);
    setMeridiem(md as any);
  }, [value]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!ref.current) return;
      if (!ref.current.contains(e.target as Node) && !popupRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  useEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const width = 260;
    const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
    const top = Math.min(rect.bottom + 8, Math.max(8, window.innerHeight - itemHeight * visibleItems - 28));
    setPopupStyle({ position: 'fixed', top, left, minWidth: width });
  }, [open]);

  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5); // 0,5,...55

  const commit = (h: number, m: number, md: 'AM' | 'PM') => {
    let hh = h % 12;
    if (hh === 0) hh = 12;
    let out = hh;
    if (md === 'PM' && hh < 12) out = hh + 12;
    if (md === 'AM' && hh === 12) out = 0;
    const outStr = pad(out) + ':' + pad(m);
    onChange(outStr);
  };

  const displayLabel = () => {
    if (hour == null || minute == null) return placeholder || '';
    return `${pad(hour)}:${pad(minute)} ${meridiem}`;
  };

  return (
    <div className="relative inline-block" ref={ref}>
      <button ref={buttonRef} type="button" onClick={() => setOpen(s => !s)} className="w-full flex items-center gap-2 justify-between neu-inset px-3 py-2 rounded-md text-sm font-bold">
        <div className="flex items-center gap-2"><Clock size={14} /> <span>{displayLabel()}</span></div>
        <span className="text-gray-400">▾</span>
      </button>

      {open && createPortal(
        <div
          ref={popupRef}
          onMouseDown={(event) => event.stopPropagation()}
          className="z-[10050] overflow-hidden rounded-2xl border border-blue-200 bg-white p-2 shadow-[0_18px_45px_rgba(15,23,42,0.24)]"
          style={popupStyle}
        >
          <div className="mb-2 grid grid-cols-3 gap-2 text-center text-[9px] font-black uppercase tracking-wider text-blue-700">
            <span className="rounded-lg bg-blue-50 py-1">Hour</span>
            <span className="rounded-lg bg-blue-50 py-1">Minute</span>
            <span className="rounded-lg bg-blue-50 py-1">Period</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
          <div style={{ height: itemHeight * visibleItems, overflowY: 'auto' }} className="rounded-lg border border-slate-200 bg-slate-50/60">
            {hours.map(h => (
              <div key={h} onClick={() => { setHour(h); commit(h, minute ?? 0, meridiem); }} style={{ height: itemHeight }} className={`flex cursor-pointer items-center justify-center px-3 text-xs transition-colors ${hour === h ? 'bg-blue-600 font-black text-white' : 'text-gray-700 hover:bg-blue-100'}`}>{pad(h)}</div>
            ))}
          </div>

          <div style={{ height: itemHeight * visibleItems, overflowY: 'auto' }} className="rounded-lg border border-slate-200 bg-slate-50/60">
            {minutes.map(m => (
              <div key={m} onClick={() => { setMinute(m); commit(hour ?? 12, m, meridiem); }} style={{ height: itemHeight }} className={`flex cursor-pointer items-center justify-center px-3 text-xs transition-colors ${minute === m ? 'bg-blue-600 font-black text-white' : 'text-gray-700 hover:bg-blue-100'}`}>{pad(m)}</div>
            ))}
          </div>

          <div style={{ height: itemHeight * visibleItems, overflowY: 'auto' }} className="rounded-lg border border-slate-200 bg-slate-50/60">
            {(['AM','PM'] as const).map(md => (
              <div key={md} onClick={() => { setMeridiem(md); if (hour != null && minute != null) commit(hour, minute, md); }} style={{ height: itemHeight }} className={`flex cursor-pointer items-center justify-center px-3 text-xs transition-colors ${meridiem === md ? 'bg-blue-600 font-black text-white' : 'text-gray-700 hover:bg-blue-100'}`}>{md}</div>
            ))}
          </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default TimePicker;
