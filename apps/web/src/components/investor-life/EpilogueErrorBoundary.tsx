import { Component, createRef, type ReactNode } from 'react';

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
  private retryBtnRef = createRef<HTMLButtonElement>();

  static getDerivedStateFromError(): EpilogueErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidUpdate(
    _prevProps: EpilogueErrorBoundaryProps,
    prevState: EpilogueErrorBoundaryState,
  ) {
    if (!prevState.hasError && this.state.hasError) {
      this.retryBtnRef.current?.focus({ preventScroll: true });
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          data-testid="il-epilogue-error"
          className="il-folio-sheet border-t-2 border-t-[var(--border-ink)] border-x border-b border-[var(--border-hairline)] bg-[var(--surface-content)] px-5 py-8 text-center sm:px-8 sm:py-10"
        >
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-0.5 w-7 bg-[var(--semantic-pressure)]"
          />
          <h2 className="font-editorial-serif break-keep text-[17px] font-bold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-lg">
            생애 결산 화면을 불러오지 못했습니다.
          </h2>
          <p className="mt-1.5 break-keep text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-[13px]">
            연결 상태를 확인한 뒤 다시 시도해 주세요. 완료한 기록은 내 인생 아카이브에 안전하게 저장되었습니다.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              ref={this.retryBtnRef}
              type="button"
              data-testid="il-epilogue-retry-btn"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onRetry();
              }}
              className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-sm bg-[var(--ink-primary)] px-4 py-2 text-xs font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90"
            >
              결산 화면 다시 불러오기
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onPlayAgain();
              }}
              className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--il-dio-wall)]"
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
