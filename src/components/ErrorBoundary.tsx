import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('PocketCode ErrorBoundary caught:', error, info?.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isAr =
      typeof document !== 'undefined' && document.documentElement.lang === 'ar';

    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="fixed inset-0 flex items-center justify-center bg-slate-950 text-slate-100 p-6"
      >
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-bold">
              {isAr ? 'حدث خطأ غير متوقع' : 'Something went wrong'}
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isAr
                ? 'تم حفظ ملفاتك محلياً على جهازك. أعد تحميل التطبيق للمتابعة.'
                : 'Your files remain saved locally on this device. Reload to continue.'}
            </p>
          </div>
          {this.state.message && (
            <div
              dir="ltr"
              className="text-[11px] font-mono text-rose-300 bg-slate-950 border border-slate-800 rounded-lg p-2.5 break-words text-left max-h-28 overflow-y-auto"
            >
              {this.state.message.slice(0, 300)}
            </div>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            className="w-full h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
          >
            <RotateCw className="w-4 h-4" />
            <span>{isAr ? 'إعادة تحميل التطبيق' : 'Reload PocketCode'}</span>
          </button>
        </div>
      </div>
    );
  }
}
