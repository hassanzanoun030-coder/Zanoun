import React from 'react';
import Portal from './Portal';

interface FullPageModalProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  contentClassName?: string;
  backdropClassName?: string;
  wrapperClassName?: string;
  closeOnBackdropClick?: boolean;
}

export const FullPageModal: React.FC<FullPageModalProps> = ({
  isOpen,
  onClose,
  children,
  contentClassName = '',
  backdropClassName = '',
  wrapperClassName = '',
  closeOnBackdropClick = true,
}) => {
  if (!isOpen) return null;

  const wrapperClasses = `fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto px-4 py-6 ${wrapperClassName}`.trim();
  const contentClasses = `relative w-full max-w-[1400px] max-h-[calc(100vh-3rem)] overflow-hidden rounded-[40px] bg-white/95 border border-white/70 shadow-[0_40px_120px_rgba(15,23,42,0.18)] ${contentClassName}`.trim();

  return (
    <Portal>
      <div
        className={`${wrapperClasses} ${backdropClassName || 'bg-slate-950/70 backdrop-blur-[18px]'}`}
        onClick={closeOnBackdropClick ? onClose : undefined}
        role="dialog"
        aria-modal="true"
      >
        <div
          className={contentClasses}
          onClick={(event) => event.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </Portal>
  );
};
