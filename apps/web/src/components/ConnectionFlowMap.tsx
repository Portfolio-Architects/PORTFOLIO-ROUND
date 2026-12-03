import { useMemo, useState } from 'react';
import {
  IMPACT_DIRECTION_LABELS,
  MARKET_SCOPE_LABELS,
  type MarketScope,
  type SectorCode,
  type SectorRecord,
} from '@second-order/shared/client';
import type {
  GraphColumnLink,
  GraphCompanyNode,
  GraphEdgeView,
  GraphIssueFlow,
} from '../lib/queries/graph.js';
import { EvidenceDrawer } from './EvidenceDrawer.js';

interface ConnectionFlowMapProps {
  issues: GraphIssueFlow[];
  columnsByCompany: Record<string, GraphColumnLink[]>;
  sectors: SectorRecord[];
  initialIssueSlug?: string | null;
  emptyStateText: string;
  enableCompanyPages?: boolean;
}

function semanticVar(direction: 'benefit' | 'pressure' | 'watch'): string {
  if (direction === 'benefit') return 'var(--semantic-benefit)';
  if (direction === 'pressure') return 'var(--semantic-pressure)';
  return 'var(--semantic-watch)';
}

function FlowCompanyCard({
  edge,
  isSelected,
  onSelect,
}: {
  edge: GraphEdgeView;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { company } = edge;
  const isListed = company.entityType === 'listed_stock' && company.ticker;
  const semanticColor = semanticVar(edge.impactDirection);

  return (
    <button
      type="button"
      data-map-company={company.id}
      data-entity-type={company.entityType}
      onClick={onSelect}
      style={{ borderLeftColor: semanticColor }}
      className={`w-full rounded border border-l-2 p-3.5 text-left transition-colors duration-150 ${
        isSelected
          ? 'border-[var(--ink-primary)] bg-[var(--surface-recessed)]'
          : 'border-[var(--border-hairline)] bg-[var(--surface-content)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-sm font-bold text-[var(--ink-primary)]">{company.nameKo}</span>
        <span className="text-[11px] font-semibold" style={{ color: semanticColor }}>
          {IMPACT_DIRECTION_LABELS[edge.impactDirection]}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
        {isListed ? (
          <span className="font-mono-num font-medium text-[var(--ink-muted)]">
            {company.tvSymbol ?? `${company.market}:${company.ticker}`}
          </span>
        ) : (
          <span className="rounded border border-dashed border-[var(--border-strong)] bg-[var(--surface-recessed)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
            비상장
          </span>
        )}
      </div>
      <p className="mt-2 line-clamp-3 text-xs leading-[1.6] text-[var(--ink-secondary)]">
        {edge.rationale}
      </p>
    </button>
  );
}

export function ConnectionFlowMap({
  issues,
  columnsByCompany,
  sectors,
  initialIssueSlug,
  emptyStateText,
  enableCompanyPages = false,
}: ConnectionFlowMapProps) {
  const [sectorFilter, setSectorFilter] = useState<SectorCode | 'ALL'>('ALL');
  const [scopeFilter, setScopeFilter] = useState<MarketScope | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  const initialIssue =
    (initialIssueSlug ? issues.find((i) => i.slug === initialIssueSlug) : null) ?? issues[0] ?? null;

  const [activeIssueId, setActiveIssueId] = useState<string | null>(initialIssue?.id ?? null);
  const [selectedCompany, setSelectedCompany] = useState<GraphCompanyNode | null>(null);

  const sectorMap = useMemo(
    () => new Map<SectorCode, SectorRecord>(sectors.map((s) => [s.code, s])),
    [sectors],
  );

  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((issue) => {
      if (sectorFilter !== 'ALL' && issue.sectorCode !== sectorFilter) return false;
      if (scopeFilter !== 'ALL' && issue.marketScope !== scopeFilter) return false;
      if (!q) return true;
      const hay = [
        issue.title,
        issue.summary,
        ...issue.edges.map(
          (e) => `${e.company.nameKo} ${e.company.nameEn} ${e.company.ticker ?? ''} ${e.rationale}`,
        ),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [issues, sectorFilter, scopeFilter, search]);

  const activeIssue =
    filteredIssues.find((i) => i.id === activeIssueId) ?? filteredIssues[0] ?? null;

  const leftEdges = activeIssue
    ? activeIssue.edges.filter((e) => e.impactDirection === 'pressure' || e.impactDirection === 'watch')
    : [];
  const rightEdges = activeIssue
    ? activeIssue.edges.filter((e) => e.impactDirection === 'benefit')
    : [];

  const handleJumpToIssue = (issueId: string) => {
    setSectorFilter('ALL');
    setScopeFilter('ALL');
    setSearch('');
    setActiveIssueId(issueId);
  };

  const handleResetFilters = () => {
    setSectorFilter('ALL');
    setScopeFilter('ALL');
    setSearch('');
  };

  return (
    <div className="space-y-6">
      {/* Flat Filter & Issue Selector Strip */}
      <section className="border-b border-[var(--border-hairline)] pb-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSectorFilter('ALL')}
              className={`rounded border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                sectorFilter === 'ALL'
                  ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
            >
              전체 섹터
            </button>
            {sectors.map((s) => (
              <button
                key={s.code}
                type="button"
                onClick={() => setSectorFilter(s.code)}
                className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                  sectorFilter === s.code
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.colorHex }} />
                {s.displayLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="시장 범위 필터"
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as MarketScope | 'ALL')}
              className="rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ink)] focus:outline-none"
            >
              <option value="ALL">모든 연결 범위</option>
              <option value="US_KR">한·미 교차 연결</option>
              <option value="US">미국 단독</option>
              <option value="KR">한국 단독</option>
            </select>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="기업명, 티커, 이슈 검색..."
              aria-label="연결 지도 검색"
              className="w-52 rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-ink)] focus:outline-none"
            />
          </div>
        </div>

        {/* Issue Selector Strip */}
        {filteredIssues.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-4">
            {filteredIssues.map((issue) => {
              const sec = sectorMap.get(issue.sectorCode);
              const active = activeIssue?.id === issue.id;
              return (
                <button
                  key={issue.id}
                  type="button"
                  data-issue-pill={issue.slug}
                  onClick={() => setActiveIssueId(issue.id)}
                  className={`inline-flex items-center gap-2 rounded border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {sec && (
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: sec.colorHex }}
                    />
                  )}
                  <span>{issue.title}</span>
                  <span className="text-[11px] font-medium opacity-75">
                    {MARKET_SCOPE_LABELS[issue.marketScope]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {!activeIssue ? (
        <div className="border-b border-[var(--border-hairline)] py-14 text-left">
          <p className="text-sm leading-[1.65] text-[var(--ink-secondary)]">{emptyStateText}</p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 rounded border border-[var(--border-strong)] bg-[var(--surface-content)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--ink-primary)]"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12 xl:items-start">
          {/* Structured Directional Flow Stage (Left 8 cols) */}
          <div
            data-testid="connection-flow-stage"
            data-active-issue={activeIssue.slug}
            className="xl:col-span-8"
          >
            {/* Active Issue Banner */}
            <div className="mb-6 border-b border-[var(--border-hairline)] pb-4">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {sectorMap.get(activeIssue.sectorCode) && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: sectorMap.get(activeIssue.sectorCode)?.colorHex }}
                    />
                    {sectorMap.get(activeIssue.sectorCode)?.displayLabel}
                  </span>
                )}
                <span className="font-medium text-[var(--ink-muted)]">
                  {MARKET_SCOPE_LABELS[activeIssue.marketScope]}
                </span>
              </div>
              <h2 className="mt-2 text-[17px] font-bold leading-[1.35] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[18px]">
                {activeIssue.title}
              </h2>
              <p className="mt-1.5 text-[13.5px] leading-[1.65] text-[var(--ink-secondary)]">
                {activeIssue.summary}
              </p>
            </div>

            {/* 3-Column Directional Flow Diagram */}
            <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-11">
              {/* Left Column: Trigger / Pressure / Watch */}
              <div className="space-y-3 md:col-span-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5 text-xs font-semibold text-[var(--semantic-pressure)]">
                  <span>원가부담·압박 및 관찰</span>
                  <span className="font-mono-num">{leftEdges.length}</span>
                </div>
                {leftEdges.length === 0 ? (
                  <div className="rounded border border-dashed border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-4 text-left text-xs leading-[1.55] text-[var(--ink-muted)]">
                    거시·정책 이슈 중심 흐름으로 직접 압박 기업이 지정되지 않았습니다.
                  </div>
                ) : (
                  leftEdges.map((edge) => (
                    <FlowCompanyCard
                      key={edge.id}
                      edge={edge}
                      isSelected={selectedCompany?.id === edge.companyId}
                      onSelect={() => setSelectedCompany(edge.company)}
                    />
                  ))
                )}
              </div>

              {/* Center Column: Issue Mechanism Core (2px Ink Border) */}
              <div className="flex flex-col items-stretch justify-center gap-2.5 py-2 md:col-span-3 md:self-center">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-muted)]">
                  <span>압력·촉발</span>
                  <span className="h-[1px] flex-1 mx-2 bg-[var(--border-strong)]" aria-hidden="true" />
                </div>
                <div className="w-full rounded border-2 border-[var(--ink-primary)] bg-[var(--surface-content)] p-4 text-left">
                  <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                    중심 이슈
                  </div>
                  <div className="mt-1.5 text-sm font-bold leading-[1.42] tracking-[-0.015em] text-[var(--ink-primary)]">
                    {activeIssue.title}
                  </div>
                  <div className="mt-2.5 text-[11px] text-[var(--ink-muted)]">
                    연결 주체 <span className="font-mono-num font-semibold text-[var(--ink-primary)]">{activeIssue.edges.length}</span>곳
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--semantic-benefit)]">
                  <span className="h-[1px] flex-1 mr-2 bg-[var(--semantic-benefit)]" aria-hidden="true" />
                  <span>2차 수혜 전이</span>
                </div>
              </div>

              {/* Right Column: 2nd-Order Beneficiaries */}
              <div className="space-y-3 md:col-span-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5 text-xs font-semibold text-[var(--semantic-benefit)]">
                  <span>2차 수혜·반사이익</span>
                  <span className="font-mono-num">{rightEdges.length}</span>
                </div>
                {rightEdges.length === 0 ? (
                  <div className="rounded border border-dashed border-[var(--border-hairline)] bg-[var(--surface-recessed)] p-4 text-left text-xs leading-[1.55] text-[var(--ink-muted)]">
                    직접 수혜로 연결된 기업이 아직 없습니다.
                  </div>
                ) : (
                  rightEdges.map((edge) => (
                    <FlowCompanyCard
                      key={edge.id}
                      edge={edge}
                      isSelected={selectedCompany?.id === edge.companyId}
                      onSelect={() => setSelectedCompany(edge.company)}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right Evidence & Jump Drawer (4 cols) */}
          <div className="xl:col-span-4 xl:border-l xl:border-[var(--border-hairline)] xl:pl-8">
            <EvidenceDrawer
              selectedCompany={selectedCompany}
              allIssues={issues}
              activeIssueId={activeIssue.id}
              columnsByCompany={columnsByCompany}
              enableCompanyPages={enableCompanyPages}
              onJumpToIssue={handleJumpToIssue}
              onClose={() => setSelectedCompany(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
