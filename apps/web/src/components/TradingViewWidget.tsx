import { useEffect, useRef, useState } from 'react';

interface TradingViewWidgetProps {
  tvSymbol: string;
  companyName: string;
  mode: 'chart' | 'technical';
  height?: number;
  noticeText?: string;
}

function readCurrentTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function TradingViewEmbedInner({
  tvSymbol,
  mode,
  height,
  theme,
}: {
  tvSymbol: string;
  mode: 'chart' | 'technical';
  height: number;
  theme: 'light' | 'dark';
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = '';

    const widgetDiv = document.createElement('div');
    widgetDiv.className = 'tradingview-widget-container__widget';
    widgetDiv.style.width = '100%';
    widgetDiv.style.height = `${height}px`;
    container.appendChild(widgetDiv);

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.async = true;

    if (mode === 'chart') {
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
      script.textContent = JSON.stringify({
        autosize: false,
        width: '100%',
        height,
        symbol: tvSymbol,
        interval: 'D',
        timezone: 'Asia/Seoul',
        theme,
        style: '1',
        locale: 'kr',
        allow_symbol_change: false,
        calendar: false,
        hide_top_toolbar: false,
        hide_side_toolbar: true,
        studies: ['STD;RSI'],
        support_host: 'https://www.tradingview.com',
      });
    } else {
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js';
      script.textContent = JSON.stringify({
        interval: '1D',
        width: '100%',
        isTransparent: false,
        height,
        symbol: tvSymbol,
        showIntervalTabs: true,
        displayMode: 'single',
        locale: 'kr',
        colorTheme: theme,
      });
    }

    container.appendChild(script);

    return () => {
      container.innerHTML = '';
    };
  }, [tvSymbol, mode, height, theme]);

  return (
    <div
      ref={containerRef}
      data-tv-widget={mode}
      data-tv-symbol={tvSymbol}
      data-tv-theme={theme}
      className="tradingview-widget-container w-full overflow-hidden rounded border border-[var(--border-hairline)] bg-[var(--surface-content)]"
      style={{ minHeight: `${height}px` }}
    />
  );
}

export function TradingViewWidget({
  tvSymbol,
  companyName,
  mode,
  height = mode === 'chart' ? 440 : 410,
  noticeText = '외부 지표 참고용 (TradingView 공식 위젯) — 기술적 요약 수치는 단순 참고 자료이며 매매 권유가 아닙니다.',
}: TradingViewWidgetProps) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [expanded, setExpanded] = useState(mode === 'chart');

  useEffect(() => {
    setTheme(readCurrentTheme());
    const onThemeChange = (e: Event) => {
      const custom = e as CustomEvent<{ theme?: 'light' | 'dark' }>;
      setTheme(custom.detail?.theme ?? readCurrentTheme());
    };
    window.addEventListener('themechange', onThemeChange);
    return () => window.removeEventListener('themechange', onThemeChange);
  }, []);

  if (mode === 'technical') {
    return (
      <div className="border-y border-[var(--border-hairline)] py-4">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          data-testid="tv-technical-toggle"
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[var(--ink-primary)]">
                기술적 분석 요약 게이지 (<span className="font-mono-num">{tvSymbol}</span>)
              </span>
              <span className="rounded border border-[var(--border-hairline)] bg-[var(--surface-recessed)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                외부 지표 참고용
              </span>
            </div>
            <p className="mt-1 text-xs leading-[1.5] text-[var(--ink-secondary)]">{noticeText}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]">
            <span>{expanded ? '접기' : '펼쳐보기'}</span>
            <svg
              className={`h-3.5 w-3.5 text-[var(--ink-secondary)] transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>

        {expanded && (
          <div className="mt-4">
            <TradingViewEmbedInner tvSymbol={tvSymbol} mode="technical" height={height} theme={theme} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="font-semibold text-[var(--ink-primary)]">{companyName}</strong>
          <span className="font-mono-num text-[var(--ink-muted)]">{tvSymbol}</span>
          <span>RSI(14) 기본 적용</span>
        </div>
        <a
          href={`https://www.tradingview.com/symbols/${encodeURIComponent(tvSymbol.replace(':', '-'))}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--accent-ink)] hover:underline"
        >
          TradingView에서 크게 보기
        </a>
      </div>
      <TradingViewEmbedInner tvSymbol={tvSymbol} mode="chart" height={height} theme={theme} />
    </div>
  );
}
