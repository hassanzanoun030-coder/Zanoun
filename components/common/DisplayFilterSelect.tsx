import React, { useRef } from 'react';
import { ChevronDown } from 'lucide-react';

export interface DisplayFilterOption {
  value: string;
  label: string;
  icon: React.ReactNode;
  count: number;
}

interface DisplayFilterSelectProps {
  value: string;
  options: DisplayFilterOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  isAr: boolean;
  widthClassName?: string;
  className?: string;
}

const DisplayFilterSelect: React.FC<DisplayFilterSelectProps> = ({
  value,
  options,
  onChange,
  ariaLabel,
  isAr,
  widthClassName = 'w-[190px]',
  className = ''
}) => {
  const selectedOption = options.find((option) => option.value === value) || options[0];
  const selectedValue = selectedOption?.value || '';
  const initialValueRef = useRef(value);
  const isModified = selectedValue !== initialValueRef.current;

  return (
    <div className={`fc-filter-rectangle-wrap group relative h-9 ${widthClassName} max-w-full shrink-0 ${className}`} dir={isAr ? 'rtl' : 'ltr'} title={selectedOption?.label}>
      <div
        aria-hidden="true"
        data-filter-modified={isModified ? 'true' : 'false'}
        className="fc-filter-rectangle pointer-events-none flex h-full w-full items-center justify-between gap-2 px-2.5"
      >
        <span className="fc-filter-rectangle-main flex min-w-0 flex-1 items-center">
          <span className="fc-filter-rectangle-label min-w-0 flex-1 truncate text-[10px] font-black">
            {selectedOption?.label}
          </span>
        </span>
        <span className="fc-filter-rectangle-trailing flex shrink-0 items-center gap-1.5">
          <span className="fc-filter-rectangle-count min-w-[24px] rounded-md px-1.5 py-0.5 text-center text-[10px] font-black">
            {selectedOption?.count ?? 0}
          </span>
          <ChevronDown size={14} />
        </span>
      </div>
      <select
        aria-label={ariaLabel}
        value={selectedValue}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label} ({option.count})
          </option>
        ))}
      </select>
    </div>
  );
};

export default DisplayFilterSelect;
