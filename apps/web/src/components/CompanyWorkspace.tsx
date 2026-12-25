import { lazy, Suspense, useState, type ComponentType } from 'react';
import type { CompanyProfile } from '@second-order/shared/client';
import type { StockChartSnapshot } from '../lib/stock-chart.js';
import type CompanyProfileEditorModalType from './CompanyProfileEditorModal.tsx';
import { StockRsiChart } from './StockRsiChart.tsx';

type CompanyProfileEditorModalProps = Parameters<typeof CompanyProfileEditorModalType>[0];

const CompanyProfileEditorModal = lazy(
  (): Promise<{ default: ComponentType<CompanyProfileEditorModalProps> }> =>
    import.meta.env.SSR && import.meta.env.PROD
      ? Promise.resolve({ default: () => null })
      : import('./CompanyProfileEditorModal.tsx'),
);

interface CompanyWorkspaceProps {
  companyId: string;
  tvSymbol: string;
  companyName: string;
  initialSnapshot: StockChartSnapshot | null;
  ssrTrimmed?: boolean;
  initialProfile: CompanyProfile | null;
  canEdit: boolean;
}

type WorkspaceTab = 'chart' | 'profile';

const WORKSPACE_TABS: ReadonlyArray<{ id: WorkspaceTab; label: string }> = [
  { id: 'chart', label: '주가 차트' },
  { id: 'profile', label: '기업 정보' },
];

export function CompanyWorkspace({
  companyId,
  tvSymbol,
  companyName,
  initialSnapshot,
  ssrTrimmed = false,
  initialProfile,
  canEdit,
}: CompanyWorkspaceProps) {
  const [profile, setProfile] = useState<CompanyProfile | null>(initialProfile);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chart');
  const [editorOpen, setEditorOpen] = useState(false);

  const hasProfile = Boolean(profile && (profile.oneLiner || profile.rows.length > 0));
  const showTabBar = hasProfile || canEdit;

  return (
    <div className="min-w-0">
      {showTabBar && (
        <div
          className="mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)]"
          data-testid="company-workspace-tabs"
        >
          <div role="tablist" aria-label="기업 상세 보기 전환" className="flex items-center gap-6">
            {WORKSPACE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`company-tab-${t.id}`}
                aria-selected={activeTab === t.id}
                aria-controls={`company-panel-${t.id}`}
                onClick={() => setActiveTab(t.id)}
                className={`-mb-px border-b-2 pb-2.5 text-[13.5px] transition-colors duration-150 ${
                  activeTab === t.id
                    ? 'border-[var(--brand-coral)] font-bold text-[var(--ink-primary)]'
                    : 'border-transparent font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              data-testid="company-profile-edit-btn"
              className="mb-2 inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-content)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--ink-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              {hasProfile ? '기업 정보 수정' : '기업 정보 추가'}
            </button>
          )}
        </div>
      )}

      {/* Tab Panel 1: Interactive Stock Price + RSI(14) Chart */}
      <div
        id="company-panel-chart"
        role="tabpanel"
        aria-labelledby="company-tab-chart"
        hidden={activeTab !== 'chart'}
      >
        <StockRsiChart
          tvSymbol={tvSymbol}
          companyName={companyName}
          initialSnapshot={initialSnapshot}
          ssrTrimmed={ssrTrimmed}
          hideCompanyIdentity={true}
        />
      </div>

      {/* Tab Panel 2: Unboxed Editorial Company Mini-Profile Table */}
      {showTabBar && (
        <div
          id="company-panel-profile"
          role="tabpanel"
          aria-labelledby="company-tab-profile"
          data-testid="company-profile-panel"
          hidden={activeTab !== 'profile'}
          className="pt-1"
        >
          {hasProfile && profile ? (
            <div>
              {profile.oneLiner && (
                <p
                  data-testid="company-profile-oneliner"
                  className="max-w-[68ch] break-keep text-[15px] font-medium leading-[1.75] text-[var(--ink-primary)] sm:text-[15.5px]"
                >
                  {profile.oneLiner}
                </p>
              )}

              {profile.rows.length > 0 && (
                <dl
                  data-testid="company-profile-table"
                  className={`${profile.oneLiner ? 'mt-5 border-t border-[var(--border-hairline)]' : ''} divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)]`}
                >
                  {profile.rows.map((row, idx) => (
                    <div
                      key={`${row.label}-${idx}`}
                      className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[112px_1fr] sm:items-baseline sm:gap-6"
                    >
                      <dt className="text-xs font-semibold text-[var(--ink-muted)]">{row.label}</dt>
                      <dd className="break-keep text-[13.5px] leading-[1.7] text-[var(--ink-primary)] sm:text-[14px]">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          ) : (
            <div className="border-b border-[var(--border-hairline)] py-8 text-xs text-[var(--ink-muted)]">
              등록된 기업 정보가 아직 없습니다.
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="ml-2 font-semibold text-[var(--accent-ink)] underline underline-offset-4"
                >
                  지금 추가하기
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner-only Inline Company Profile Editor Modal (lazy-loaded on click) */}
      {canEdit && editorOpen && (
        <Suspense fallback={null}>
          <CompanyProfileEditorModal
            companyId={companyId}
            tvSymbol={tvSymbol}
            companyName={companyName}
            initialProfile={profile}
            onSaved={(nextProfile) => {
              setProfile(nextProfile);
              setEditorOpen(false);
              setActiveTab(nextProfile ? 'profile' : 'chart');
            }}
            onClose={() => setEditorOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
