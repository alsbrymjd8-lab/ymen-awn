import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * معالج أخطاء عام يمنع ظهور شاشة بيضاء عند حدوث خطأ غير متوقع في الواجهة.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Awn ErrorBoundary]', {
      name: error.name,
      message: error.message,
      componentStack: info.componentStack?.slice(0, 400),
    });
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center bg-[var(--surface-bg)] px-4 py-12 text-center text-[var(--text-primary)]"
      >
        <div className="w-full max-w-md rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-card)] p-7 shadow-[var(--shadow-card)]">
          <h1 className="text-lg font-black text-[var(--text-primary)]">
            حدث خطأ غير متوقع
          </h1>
          <p className="mt-2 text-xs leading-6 text-[var(--text-secondary)] sm:text-sm">
            تعذّر عرض هذه الصفحة حالياً. حدّث الصفحة للمتابعة، وإذا تكررت المشكلة تواصل مع فريق عون.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-black text-white transition hover:bg-[var(--brand-primary-hover)] active:scale-95"
          >
            <RefreshCw className="h-4 w-4" />
            <span>تحديث الصفحة</span>
          </button>
        </div>
      </div>
    );
  }
}
