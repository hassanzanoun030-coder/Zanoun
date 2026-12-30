import React, { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

const DYNAMIC_IMPORT_RETRY_KEY = 'zanoun_dynamic_import_retry:';
const DYNAMIC_IMPORT_RETRY_WINDOW_MS = 30_000;

const isDynamicModuleLoadError = (error: Error | null) =>
  /failed to fetch dynamically imported module|importing a module script failed|loading chunk .* failed/i.test(error?.message || '');

const getDynamicModuleRetryKey = (error: Error) => {
  const moduleUrl = error.message.match(/https?:\/\/[^\s"'<>]+/)?.[0];
  if (!moduleUrl) return `${DYNAMIC_IMPORT_RETRY_KEY}unknown`;

  try {
    const url = new URL(moduleUrl);
    return `${DYNAMIC_IMPORT_RETRY_KEY}${url.origin}${url.pathname}`;
  } catch {
    return `${DYNAMIC_IMPORT_RETRY_KEY}${moduleUrl.split('?')[0]}`;
  }
};

const reloadWithFreshModuleGraph = () => {
  const url = new URL(window.location.href);
  url.searchParams.set('__module_retry', String(Date.now()));
  window.location.replace(url.toString());
};

export class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    // تحديث الحالة ليعرض الواجهة البديلة في المرة القادمة
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // يمكنك هنا إرسال الخطأ إلى خدمة تتبع مثل Sentry أو سجلات السيرفر
    console.error('Uncaught application error:', error, errorInfo);

    if (!isDynamicModuleLoadError(error) || typeof window === 'undefined') return;

    try {
      const retryKey = getDynamicModuleRetryKey(error);
      const lastRetryAt = Number(window.sessionStorage.getItem(retryKey));
      const now = Date.now();
      if (Number.isFinite(lastRetryAt) && now - lastRetryAt < DYNAMIC_IMPORT_RETRY_WINDOW_MS) return;

      window.sessionStorage.setItem(retryKey, String(now));
      window.setTimeout(reloadWithFreshModuleGraph, 500);
    } catch (retryError) {
      console.warn('Could not automatically recover from a failed page-module load.', retryError);
    }
  }

  public render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="p-10 bg-red-50 border-2 border-red-100 rounded-[2.5rem] text-center space-y-4 my-6">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
            <AlertTriangle className="text-red-600" size={32} />
          </div>
          <h2 className="text-xl font-black text-red-800">عذراً، حدث خطأ عند عرض المحتوى</h2>
          <p className="text-sm text-red-600 font-bold max-w-md mx-auto">
            {this.state.error?.message || 'واجه النظام مشكلة تقنية أثناء معالجة البيانات. لا تقلق، تم تأمين بقية التطبيق.'}
          </p>
          {this.state.error?.stack && (
            <pre className="text-xs text-red-500 whitespace-pre-wrap max-w-md mx-auto overflow-x-auto" style={{ textAlign: 'left' }}>
              {this.state.error.stack}
            </pre>
          )}
          <button
            onClick={() => {
              if (isDynamicModuleLoadError(this.state.error) && typeof window !== 'undefined') {
                reloadWithFreshModuleGraph();
                return;
              }
              this.setState({ hasError: false, error: null });
            }}
            className="flex items-center gap-2 px-8 py-3 bg-red-600 text-white rounded-2xl font-black hover:bg-red-700 mx-auto shadow-lg shadow-red-200 transition-all active:scale-95"
          >
            <RefreshCcw size={18} /> {isDynamicModuleLoadError(this.state.error) ? 'إعادة تحميل التطبيق' : 'إعادة محاولة تحميل القسم'}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}