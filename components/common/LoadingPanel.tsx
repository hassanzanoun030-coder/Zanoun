import React, { ReactNode } from 'react';
import { AlertCircle, LoaderCircle } from 'lucide-react';

type LoadingPanelProps = {
  title?: string;
  message?: string;
  detail?: string;
  variant?: 'screen' | 'page' | 'compact';
  progress?: number;
  status?: 'loading' | 'error';
  isAr?: boolean;
  children?: ReactNode;
  className?: string;
};

const LoadingPanel: React.FC<LoadingPanelProps> = ({
  title,
  message,
  detail,
  variant = 'screen',
  progress,
  status = 'loading',
  isAr,
  children,
  className = '',
}) => {
  const rtl = isAr ?? document.documentElement.lang.toLowerCase().startsWith('ar');
  const safeProgress = progress === undefined ? undefined : Math.min(100, Math.max(0, progress));
  const isError = status === 'error';
  const rootClassName = variant === 'screen'
    ? 'fixed inset-0 z-[10002] flex items-center justify-center overflow-y-auto bg-[#F4F1EC] p-4'
    : variant === 'page'
      ? 'flex min-h-[50vh] items-center justify-center p-4'
      : 'flex flex-col items-center justify-center py-8';
  const cardClassName = variant === 'compact'
    ? 'flex w-full max-w-sm flex-col items-center px-4 text-center'
    : 'flex w-full max-w-md flex-col items-center rounded-[28px] border border-[#702638]/10 bg-white/95 px-6 py-8 text-center shadow-[0_24px_70px_rgba(74,38,34,0.12)] sm:px-10 sm:py-10';

  return (
    <div
      className={`${rootClassName} ${className}`}
      dir={rtl ? 'rtl' : 'ltr'}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-busy={!isError}
    >
      <div className={cardClassName}>
        <div className="mb-5 flex h-[106px] w-40 items-center justify-center overflow-hidden rounded-2xl bg-white p-2 shadow-sm ring-1 ring-[#702638]/5">
          <img
            src="./logo.png"
            alt="Zanoun"
            className="h-full w-full object-contain"
            draggable={false}
          />
        </div>

        <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full ${isError ? 'bg-red-50 text-red-600' : 'bg-[#702638]/[0.07] text-[#702638]'}`}>
          {isError
            ? <AlertCircle size={25} aria-hidden="true" />
            : <LoaderCircle size={27} className="animate-spin" aria-hidden="true" />}
        </div>

        <h1 className={`text-lg font-black leading-7 ${isError ? 'text-red-800' : 'text-[#3A2429]'}`}>
          {title || (rtl ? 'جارٍ تهيئة النظام' : 'Preparing your workspace')}
        </h1>
        {(message || detail) && (
          <p className="mt-2 max-w-sm text-sm leading-6 text-[#75686A]">
            {message}
            {detail && <span className="mt-1 block text-xs text-[#8B7D7E]">{detail}</span>}
          </p>
        )}

        {!isError && (
          <div
            className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-[#702638]/10"
            role={safeProgress === undefined ? 'presentation' : 'progressbar'}
            aria-valuemin={safeProgress === undefined ? undefined : 0}
            aria-valuemax={safeProgress === undefined ? undefined : 100}
            aria-valuenow={safeProgress}
            aria-valuetext={safeProgress === undefined ? (rtl ? 'جارٍ التحميل' : 'Loading') : `${Math.round(safeProgress)}%`}
          >
            <div
              className={`h-full rounded-full bg-gradient-to-r from-[#702638] to-[#D5B58C] transition-[width] duration-300 ${safeProgress === undefined ? 'w-2/5 animate-pulse' : ''}`}
              style={safeProgress === undefined ? undefined : { width: `${safeProgress}%` }}
            />
          </div>
        )}
        {children && <div className="mt-5">{children}</div>}
      </div>
    </div>
  );
};

export default LoadingPanel;
