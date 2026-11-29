import { IMPACT_DIRECTION_LABELS, SIGNAL_TYPE_LABELS } from '@second-order/shared';
import type {
  GraphColumnLink,
  GraphCompanyNode,
  GraphIssueFlow,
} from '../lib/queries/graph.js';

interface EvidenceDrawerProps {
  selectedCompany: GraphCompanyNode | null;
  allIssues: readonly GraphIssueFlow[];
  activeIssueId: string | null;
  columnsByCompany: Record<string, GraphColumnLink[]>;
  enableCompanyPages?: boolean;
  onJumpToIssue: (issueId: string) => void;
  onClose: () => void;
}

function directionColorVar(direction: 'benefit' | 'pressure' | 'watch'): string {
  if (direction === 'benefit') return 'var(--semantic-benefit)';
  if (direction === 'pressure') return 'var(--semantic-pressure)';
  return 'var(--semantic-watch)';
}

export function EvidenceDrawer({
  selectedCompany,
  allIssues,
  activeIssueId,
  columnsByCompany,
  enableCompanyPages = false,
  onJumpToIssue,
  onClose,
}: EvidenceDrawerProps) {
  if (!selectedCompany) {
    return (
      <aside
        data-testid="evidence-drawer-empty"
        className="text-sm text-[var(--ink-secondary)]"
      >
        <h3 className="text-sm font-bold text-[var(--ink-primary)]">근거 브리핑 및 점프 탐색</h3>
        <p className="mt-2 text-[13.5px] leading-[1.65]">
          흐름도에서 기업 카드를 선택하면 해당 기업이 연결된 모든 이슈 흐름으로 즉시 이동하고,
          근거 브리핑 원문 링크와 관련 에디터 칼럼을 한눈에 확인할 수 있습니다.
        </p>
      </aside>
    );
  }

  const connectedIssues = allIssues.filter((issue) =>
    issue.edges.some((edge) => edge.companyId === selectedCompany.id),
  );

  const evidenceEdges = connectedIssues.flatMap((issue) =>
    issue.edges
      .filter((e) => e.companyId === selectedCompany.id)
      .map((edge) => ({ issue, edge })),
  );

  const relatedColumns = columnsByCompany[selectedCompany.id] ?? [];
  const isListed =
    selectedCompany.entityType === 'listed_stock' &&
    selectedCompany.ticker &&
    (selectedCompany.market === 'US' || selectedCompany.market === 'KR');

  return (
    <aside data-testid="evidence-drawer">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {isListed ? (
              <span className="font-mono-num text-xs font-semibold text-[var(--accent-ink)]">
                {selectedCompany.tvSymbol ?? `${selectedCompany.market}:${selectedCompany.ticker}`}
              </span>
            ) : (
              <span className="rounded border border-dashed border-[var(--border-strong)] bg-[var(--surface-recessed)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                비상장·해외참고
              </span>
            )}
          </div>
          <h3 className="mt-1 text-[18px] font-bold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)]">
            {selectedCompany.nameKo}
          </h3>
          {selectedCompany.nameEn && selectedCompany.nameEn !== selectedCompany.nameKo && (
            <p className="text-xs text-[var(--ink-muted)]">{selectedCompany.nameEn}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="근거 패널 닫기"
          className="rounded border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          닫기
        </button>
      </div>

      {/* Direct Stock Detail + RSI Chart Link (or Home Search fallback when company pages are disabled) */}
      {isListed && (
        <div className="mt-4">
          <a
            href={
              enableCompanyPages
                ? `/companies/${selectedCompany.market.toLowerCase()}/${encodeURIComponent(selectedCompany.ticker!)}`
                : `/?q=${encodeURIComponent(selectedCompany.ticker!)}`
            }
            data-testid="drawer-company-detail-link"
            className="flex w-full items-center justify-center rounded bg-[var(--ink-primary)] px-3 py-2 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
          >
            {enableCompanyPages
              ? `${selectedCompany.nameKo} 기업 상세·RSI 차트 보기`
              : `${selectedCompany.nameKo} 관련 리포트 검색`}
          </a>
        </div>
      )}

      {/* Jump to Connected Issues */}
      <div className="mt-5">
        <div className="mb-2 text-xs font-bold text-[var(--ink-primary)]">
          연결된 이슈 흐름 <span className="font-mono-num text-[var(--ink-muted)]">{connectedIssues.length}</span>
        </div>
        <div className="space-y-1.5">
          {connectedIssues.map((issue) => {
            const isActive = issue.id === activeIssueId;
            return (
              <button
                key={issue.id}
                type="button"
                data-jump-issue={issue.slug}
                onClick={() => onJumpToIssue(issue.id)}
                className={`w-full rounded border px-3 py-2 text-left text-xs transition-colors duration-150 ${
                  isActive
                    ? 'border-[var(--ink-primary)] bg-[var(--surface-content)] font-bold text-[var(--ink-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {issue.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grounding Published Briefings */}
      <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
        <div className="mb-2 text-xs font-bold text-[var(--ink-primary)]">
          근거 브리핑 및 인과 설명
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {evidenceEdges.map(({ issue, edge }) => {
            const dirColor = directionColorVar(edge.impactDirection);
            return (
              <div key={edge.id} className="py-3 text-xs first:pt-1">
                <div className="mb-1 flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: dirColor }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dirColor }} />
                    {IMPACT_DIRECTION_LABELS[edge.impactDirection]}
                  </span>
                  {edge.briefingSignalType && (
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      {SIGNAL_TYPE_LABELS[edge.briefingSignalType]}
                    </span>
                  )}
                </div>
                <p className="leading-[1.6] text-[var(--ink-secondary)]">{edge.rationale}</p>
                {edge.briefingSlug && edge.briefingTitle ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <a
                      href={`/briefings/${edge.briefingSlug}`}
                      className="font-semibold text-[var(--accent-ink)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-current"
                    >
                      브리핑 보기: {edge.briefingTitle}
                    </a>
                    {edge.briefingSourceUrl && (
                      <a
                        href={edge.briefingSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:underline"
                      >
                        원문: {edge.briefingSourceName}
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="mt-1.5 text-[11px] text-[var(--ink-muted)]">
                    에디터 수동 연결 ({issue.title})
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Related Editor Columns */}
      {relatedColumns.length > 0 && (
        <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
          <div className="mb-2 text-xs font-bold text-[var(--ink-primary)]">
            관련 에디터 칼럼 <span className="font-mono-num text-[var(--ink-muted)]">{relatedColumns.length}</span>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {relatedColumns.map((col) => (
              <a
                key={col.columnId}
                href={`/columns/${col.slug}`}
                className="block py-2.5 transition-colors duration-150 hover:text-[var(--accent-ink)]"
              >
                <div className="text-xs font-bold text-[var(--ink-primary)]">{col.title}</div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-[1.55] text-[var(--ink-secondary)]">
                  {col.summary}
                </p>
              </a>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
