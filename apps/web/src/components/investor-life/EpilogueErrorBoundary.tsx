import { Component, type ReactNode } from 'react';

export interface EpilogueErrorBoundaryProps {
  onRetry: () => void;
  onPlayAgain: () => void;
  children: ReactNode;
}

interface EpilogueErrorBoundaryState {
  hasError: boolean;
}

export class EpilogueErrorBoundary extends Component<
  EpilogueErrorBoundaryProps,
  EpilogueErrorBoundaryState
> {
  override state: EpilogueErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): EpilogueErrorBoundaryState {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          data-testid="il-epilogue-error"
          className="il-folio-sheet border-t-2 border-t-[var(--border-ink)] border-x border-b border-[var(--border-hairline)] bg-[var(--surface-content)] p-6 text-center"
        >
          <p className="break-keep text-sm font-semibold text-[var(--ink-primary)]">
            생애 결산 화면을 불러오지 못했습니다.
          </p>
          <p className="mt-1.5 break-keep text-xs text-[var(--ink-secondary)]">
            연결 상태를 확인한 뒤 다시 시도해 주세요.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="il-epilogue-retry-btn"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onRetry();
              }}
              className="cursor-pointer rounded-sm bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90"
            >
              결산 화면 다시 불러오기
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onPlayAgain();
              }}
              className="cursor-pointer rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-recessed)]"
            >
              새로운 인생 태어나기
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
