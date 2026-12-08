import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || '화면을 표시하는 중 오류가 발생했습니다.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[var(--night)] p-6 text-center">
          <AlertTriangle className="h-8 w-8 text-[var(--danger)]" />
          <h2 className="text-sm font-bold text-[var(--navy)]">화면을 불러오는 중 문제가 발생했습니다</h2>
          <p className="max-w-md text-xs text-[var(--ink-soft)]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--navy-soft)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 다시 시도
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
