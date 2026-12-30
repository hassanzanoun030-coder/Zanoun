import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../AppContext';
import { Columns3 } from 'lucide-react';
import {
  DEFAULT_ORDER_TABLE_COLUMN_VISIBILITY,
  OrderTableColumnKey,
  OrderTableColumnVisibility
} from './orderTableColumns';

interface OrderTableColumnControlProps {
  visibility: OrderTableColumnVisibility;
  onChange: (visibility: OrderTableColumnVisibility) => void;
}

export const OrderTableColumnControl: React.FC<OrderTableColumnControlProps> = ({ visibility, onChange }) => {
  const { isAr } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuWidth = 240;

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [isOpen]);

  const options: { key: OrderTableColumnKey; label: string }[] = [
    { key: 'rowNumber', label: isAr ? 'الترقيم' : 'No.' },
    { key: 'registration', label: isAr ? 'التسجيل' : 'Registration' },
    { key: 'delivery', label: isAr ? 'التسليم' : 'Delivery' },
    { key: 'status', label: isAr ? 'الحالة' : 'Status' },
    { key: 'type', label: isAr ? 'النوع' : 'Type' },
    { key: 'orderNumber', label: isAr ? 'رقم أمر التشغيل' : 'Order number' },
    { key: 'quotation', label: isAr ? 'عرض السعر' : 'Quotation' },
    { key: 'client', label: isAr ? 'العميل والمندوب' : 'Customer and representative' },
    { key: 'quantity', label: isAr ? 'الكمية' : 'Quantity' },
    { key: 'items', label: isAr ? 'الأصناف' : 'Items' },
    { key: 'price', label: isAr ? 'السعر' : 'Price' },
    { key: 'totalPrice', label: isAr ? 'إجمالي السعر' : 'Total price' },
    { key: 'progress', label: isAr ? 'الإنجاز' : 'Progress' },
    { key: 'cost', label: isAr ? 'التكاليف' : 'Costs' },
    { key: 'purchases', label: isAr ? 'المشتريات' : 'Purchases' },
    { key: 'supplyItems', label: isAr ? 'أصناف التوريد' : 'Supply items' },
    { key: 'stages', label: isAr ? 'المراحل' : 'Stages' },
    { key: 'actions', label: isAr ? 'الإجراءات' : 'Actions' }
  ];
  const visibleCount = options.filter(option => visibility[option.key]).length;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          const rect = buttonRef.current?.getBoundingClientRect();
          if (rect) {
            const left = isAr ? rect.right - menuWidth : rect.left;
            setPosition({
              top: rect.bottom + 8,
              left: Math.max(8, Math.min(left, window.innerWidth - menuWidth - 8))
            });
          }
          setIsOpen(current => !current);
        }}
        aria-label={isAr ? 'التحكم في أعمدة الجدول' : 'Configure table columns'}
        aria-expanded={isOpen}
        title={isAr ? 'إظهار أو إخفاء أعمدة الجدول' : 'Show or hide table columns'}
        className="fc-toolbar-action fc-column-menu-trigger transition-all"
      >
        <Columns3 size={16} strokeWidth={2.5} />
      </button>
      {isOpen && createPortal(
        <div
          ref={menuRef}
          role="dialog"
          aria-label={isAr ? 'إعدادات أعمدة الجدول' : 'Table column settings'}
          dir={isAr ? 'rtl' : 'ltr'}
          style={{ top: position.top, left: position.left }}
          className="fc-column-menu-popover fixed z-[10000] w-60 max-h-[70vh] overflow-y-auto rounded-xl border bg-white p-2 shadow-xl"
        >
          <div className="fc-column-menu-header">
            <div className="min-w-0">
              <span className="fc-column-menu-title">{isAr ? 'أعمدة الجدول' : 'Table columns'}</span>
              <span className="fc-column-menu-count">
                {isAr ? `المعروض ${visibleCount} من ${options.length}` : `${visibleCount} of ${options.length} visible`}
              </span>
            </div>
            <button type="button" onClick={() => onChange(DEFAULT_ORDER_TABLE_COLUMN_VISIBILITY)} className="fc-column-menu-reset">
              {isAr ? 'إعادة الضبط' : 'Reset'}
            </button>
          </div>
          {options.map(option => (
            <label key={option.key} className="fc-column-menu-item">
              <input
                type="checkbox"
                checked={visibility[option.key]}
                onChange={event => onChange({ ...visibility, [option.key]: event.target.checked })}
                className="fc-column-menu-checkbox"
              />
              <span className="truncate">{option.label}</span>
            </label>
          ))}
        </div>,
        document.body
      )}
    </>
  );
};
