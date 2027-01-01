
import React, { useState, FC } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Check, Eye, EyeOff, Info, ShieldAlert, X } from 'lucide-react';
import { FullPageModal } from './common/FullPageModal';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: (inputValue?: string) => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  isAr?: boolean;
  type?: 'danger' | 'warning' | 'info';
  showInput?: boolean;
  inputPlaceholder?: string;
  inputRequired?: boolean;
  initialValue?: string;
  inputType?: 'text' | 'password' | 'email' | 'number';
  brandLogo?: string;
}

export const ConfirmDialog: FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText,
  cancelText,
  isAr = false,
  type = 'danger',
  showInput = false,
  inputPlaceholder = '',
  inputRequired = false,
  initialValue = '',
  inputType = 'text',
  brandLogo
}) => {
  const [inputValue, setInputValue] = useState(initialValue);
  const [error, setError] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const defaultBrandLogo = './logo.png';
  const logoSource = (() => {
    if (!brandLogo) return defaultBrandLogo;
    if (/^(https?:|data:|blob:)/i.test(brandLogo)) return brandLogo;
    try {
      return new URL(brandLogo, window.location.href).href;
    } catch {
      return defaultBrandLogo;
    }
  })();
  const Icon = type === 'danger' ? ShieldAlert : type === 'warning' ? AlertTriangle : Info;
  const accent = type === 'danger'
    ? { icon: 'bg-rose-50 text-rose-600 ring-rose-100', button: 'bg-rose-600 hover:bg-rose-700 shadow-rose-200 focus-visible:ring-rose-300', glow: 'from-rose-500 to-orange-400' }
    : type === 'warning'
      ? { icon: 'bg-amber-50 text-amber-600 ring-amber-100', button: 'bg-amber-600 hover:bg-amber-700 shadow-amber-200 focus-visible:ring-amber-300', glow: 'from-amber-500 to-yellow-400' }
      : { icon: 'bg-blue-50 text-blue-600 ring-blue-100', button: 'bg-blue-600 hover:bg-blue-700 shadow-blue-200 focus-visible:ring-blue-300', glow: 'from-blue-600 to-cyan-400' };

  React.useEffect(() => {
    if (isOpen) {
      setInputValue(initialValue);
      setError(false);
      setShowPassword(false);
      setLogoFailed(false);
    }
  }, [isOpen, initialValue, brandLogo]);

  const handleConfirm = () => {
    if (showInput && inputRequired && !inputValue.trim()) {
      setError(true);
      return;
    }
    onConfirm(inputValue);
    setInputValue('');
    setError(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <FullPageModal
          isOpen={isOpen}
          onClose={onCancel}
          contentClassName="!max-w-[480px] overflow-visible rounded-[28px] border-0 bg-transparent shadow-none"
          backdropClassName="bg-slate-950/55 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.97, opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative w-full overflow-hidden rounded-[28px] border border-white/80 bg-white shadow-[0_28px_90px_rgba(15,23,42,0.28)]"
            dir={isAr ? 'rtl' : 'ltr'}
          >
            <div className={`h-1.5 w-full bg-gradient-to-r ${accent.glow}`} />
            <div className="relative overflow-hidden px-6 pb-6 pt-5 sm:px-8 sm:pt-7">
              <div className={`pointer-events-none absolute -end-14 -top-20 h-48 w-48 rounded-full bg-gradient-to-br ${accent.glow} opacity-[0.07] blur-2xl`} />
              <div className="relative flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-100 bg-white p-1.5 shadow-sm">
                    {!logoFailed ? (
                      <img
                        src={logoSource}
                        alt="Zanoun"
                        className="h-full w-full object-contain"
                        onError={() => setLogoFailed(true)}
                      />
                    ) : (
                      <span className="text-xl font-black tracking-tight text-blue-700">Z</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-blue-700">ZANOUN</div>
                    <div className="mt-0.5 text-xs font-medium text-slate-400">
                      {isAr ? 'نظام إدارة الإنتاج' : 'Production Management'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInputValue('');
                    setError(false);
                    onCancel();
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="relative mt-7 flex items-start gap-4">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ${accent.icon}`}>
                  <Icon size={23} strokeWidth={2.1} />
                </div>
                <div className="min-w-0 flex-1 pt-0.5">
                  <h3 className="text-lg font-extrabold leading-snug text-slate-900 sm:text-xl">{title}</h3>
                  <p className="mt-2.5 whitespace-pre-line text-sm leading-7 text-slate-600 sm:text-[15px]">
                    {message}
                  </p>
                </div>
              </div>

              {showInput && (
                <div className="relative mt-5 space-y-1.5">
                  <div className="relative">
                    <input
                      type={inputType === 'password' ? (showPassword ? 'text' : 'password') : inputType}
                      autoFocus
                      className={`w-full rounded-xl border bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition-all ${error ? 'border-rose-400 bg-rose-50' : 'border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10'}`}
                      placeholder={inputPlaceholder}
                      value={inputValue}
                      onChange={(e) => {
                        setInputValue(e.target.value);
                        if (e.target.value.trim()) setError(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleConfirm();
                      }}
                    />
                    {inputType === 'password' && (
                      <button
                        type="button"
                        onClick={() => setShowPassword(prev => !prev)}
                        className={`absolute inset-y-0 flex items-center text-slate-400 hover:text-slate-700 ${isAr ? 'left-3' : 'right-3'}`}
                        aria-label={showPassword ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : (isAr ? 'إظهار كلمة المرور' : 'Show password')}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    )}
                  </div>
                  {error && (
                    <p className="px-1 text-xs font-bold text-rose-600">
                      {isAr ? 'هذا الحقل مطلوب' : 'This field is required'}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-4 sm:flex-row sm:justify-end sm:px-8">
              <button
                type="button"
                onClick={() => {
                  setInputValue('');
                  setError(false);
                  onCancel();
                }}
                className="rounded-xl px-5 py-3 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 sm:min-w-24"
              >
                {cancelText || (isAr ? 'إلغاء' : 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                aria-label={confirmText || (isAr ? 'تأكيد' : 'Confirm')}
                className={`relative inline-flex min-h-12 min-w-36 touch-manipulation select-none items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-extrabold text-white shadow-lg transition-colors hover:shadow-xl focus-visible:outline-none focus-visible:ring-4 active:scale-[0.98] sm:hover:-translate-y-0.5 ${accent.button}`}
              >
                <Check size={16} strokeWidth={2.7} className="pointer-events-none" />
                {confirmText || (isAr ? 'تأكيد' : 'Confirm')}
              </button>
            </div>
          </motion.div>
        </FullPageModal>
      )}
    </AnimatePresence>
  );
};

export default ConfirmDialog;
