import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BIRTH_TIER_META,
  formatKrwMan,
  HOUSING_LABELS,
  REGION_META,
} from '../../lib/investor-life/birth.js';
import { INVESTOR_LIFE_ENDINGS } from '../../lib/investor-life/endings.js';
import {
  canQuickBuyHome,
  computeNetWorthMan,
  createInitialLifeState,
  getVisibleChoices,
  PORTFOLIO_PRESETS,
  quickBuyHome,
  quickSellHome,
  resolveEventDescription,
  resolveYearlyChoice,
  startPlayingLife,
  updatePortfolioAllocation,
} from '../../lib/investor-life/engine.js';
import {
  buildInvestorLifeShareText,
  downloadInvestorLifeCardPng,
} from '../../lib/investor-life/share-card-canvas.js';
import type { InvestorLifeStatsSnapshot } from '../../lib/investor-life/stats.js';
import type {
  BirthTierId,
  EndingCategory,
  EndingId,
  LifeSimState,
  PortfolioAllocation,
} from '../../lib/investor-life/types.js';
import { InvestorLifeChart } from './InvestorLifeChart.tsx';

interface CodexEntry {
  count: number;
  firstUnlockedAt: string;
  bestNetWorthMan: number;
}

interface CodexStorage {
  unlocked: Partial<Record<EndingId, CodexEntry>>;
}

const CODEX_STORAGE_KEY = 'round-investor-life-codex-v1';
const SESSION_STORAGE_KEY = 'round-investor-life-session-v1';

function readCodexFromStorage(): CodexStorage {
  if (typeof window === 'undefined') return { unlocked: {} };
  try {
    const raw = window.localStorage.getItem(CODEX_STORAGE_KEY);
    if (!raw) return { unlocked: {} };
    const parsed = JSON.parse(raw) as CodexStorage;
    if (!parsed || typeof parsed.unlocked !== 'object' || parsed.unlocked === null) {
      return { unlocked: {} };
    }
    return parsed;
  } catch {
    return { unlocked: {} };
  }
}

function writeCodexToStorage(codex: CodexStorage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(codex));
  } catch {
    // Ignore storage quota errors
  }
}

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session-id';
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const generated = `il_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `il_${Date.now().toString(36)}_fallback`;
  }
}

function formatSignedPct(val: number): string {
  if (!Number.isFinite(val)) return '0.0%';
  const rounded = Math.abs(val) < 0.05 ? 0 : val;
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}%`;
}

function getStatToneClass(val: number): string {
  if (val < 35) return 'bg-[var(--semantic-pressure)]';
  if (val >= 70) return 'bg-[var(--semantic-benefit)]';
  return 'bg-[var(--ink-primary)]';
}

export interface InvestorLifeSimProps {
  initialStatsByTier: Record<BirthTierId, InvestorLifeStatsSnapshot>;
  shareUrl: string;
  initialSeed?: number | null;
}

const STAT_META = [
  { key: 'career' as const, label: '소득역량' },
  { key: 'literacy' as const, label: '금융감각' },
  { key: 'happiness' as const, label: '행복' },
  { key: 'health' as const, label: '건강' },
];

const ALLOC_META: Array<{
  key: keyof PortfolioAllocation;
  label: string;
  barColor: string;
}> = [
  { key: 'cashPct', label: '예적금', barColor: 'var(--strat-direct)' },
  { key: 'krStockPct', label: '국내주식', barColor: 'var(--strat-isa)' },
  { key: 'usStockPct', label: '미국주식', barColor: 'var(--strat-combo)' },
  { key: 'highRiskPct', label: '고위험 테마', barColor: 'var(--strat-pension)' },
];

export function InvestorLifeSim({
  initialStatsByTier,
  shareUrl,
  initialSeed = null,
}: InvestorLifeSimProps) {
  const [hasRolled, setHasRolled] = useState<boolean>(initialSeed !== null);
  const [simState, setSimState] = useState<LifeSimState>(() =>
    createInitialLifeState(initialSeed ?? 20260401),
  );
  const [codex, setCodex] = useState<CodexStorage>({ unlocked: {} });
  const [codexOpen, setCodexOpen] = useState(false);
  const [newlyUnlockedEndingId, setNewlyUnlockedEndingId] = useState<EndingId | null>(null);
  const [quickPanelOpenMobile, setQuickPanelOpenMobile] = useState(false);

  const [statsByTier, setStatsByTier] =
    useState<Record<BirthTierId, InvestorLifeStatsSnapshot>>(initialStatsByTier);
  const [recordStatus, setRecordStatus] = useState<'idle' | 'submitting' | 'recorded' | 'duplicate' | 'limited' | 'error'>('idle');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');
  const [pngBusy, setPngBusy] = useState(false);

  const recordedEndingRef = useRef<string | null>(null);

  useEffect(() => {
    setCodex(readCodexFromStorage());
  }, []);

  // Automatically record discovered ending into browser local codex when a run ends
  useEffect(() => {
    if (simState.phase !== 'ended' || !simState.result) return;
    const endingId = simState.result.ending.id;
    const runSignature = `${simState.profile.seed}:${endingId}:${simState.age}`;
    if (recordedEndingRef.current === runSignature) return;
    recordedEndingRef.current = runSignature;

    setCodex((prev) => {
      const existing = prev.unlocked[endingId];
      const isNew = !existing;
      if (isNew) {
        setNewlyUnlockedEndingId(endingId);
      } else {
        setNewlyUnlockedEndingId(null);
      }
      const next: CodexStorage = {
        unlocked: {
          ...prev.unlocked,
          [endingId]: {
            count: (existing?.count ?? 0) + 1,
            firstUnlockedAt: existing?.firstUnlockedAt ?? new Date().toISOString(),
            bestNetWorthMan: Math.max(
              existing?.bestNetWorthMan ?? Number.NEGATIVE_INFINITY,
              simState.result!.finalNetWorthMan,
            ),
          },
        },
      };
      writeCodexToStorage(next);
      return next;
    });
  }, [simState]);

  const unlockedCount = useMemo(() => Object.keys(codex.unlocked).length, [codex]);

  const handleRollBirth = useCallback(() => {
    const fresh = createInitialLifeState();
    setSimState(fresh);
    setHasRolled(true);
    setNewlyUnlockedEndingId(null);
    setRecordStatus('idle');
    setCopyStatus('idle');
  }, []);

  const handleStartLife = useCallback(() => {
    setSimState((prev) => startPlayingLife(prev));
    setNewlyUnlockedEndingId(null);
    setRecordStatus('idle');
    setCopyStatus('idle');
  }, []);

  const handleChoose = useCallback((choiceId: string) => {
    setSimState((prev) => resolveYearlyChoice(prev, choiceId));
  }, []);

  const handleAdjustAllocation = useCallback(
    (key: keyof PortfolioAllocation, delta: number) => {
      setSimState((prev) => {
        const current = prev.allocation[key];
        const nextVal = Math.max(0, Math.min(100, current + delta));
        if (nextVal === current) return prev;
        const diff = nextVal - current;

        // Take or give the diff against the largest other bucket (prioritizing cashPct first when increasing risk)
        const others: Array<keyof PortfolioAllocation> = [
          'cashPct',
          'usStockPct',
          'krStockPct',
          'highRiskPct',
        ].filter((k) => k !== key) as Array<keyof PortfolioAllocation>;

        const updated: PortfolioAllocation = { ...prev.allocation, [key]: nextVal };
        let remaining = diff;
        for (const otherKey of others) {
          if (remaining === 0) break;
          if (remaining > 0) {
            const take = Math.min(updated[otherKey], remaining);
            updated[otherKey] -= take;
            remaining -= take;
          } else {
            const add = Math.min(100 - updated[otherKey], -remaining);
            updated[otherKey] += add;
            remaining += add;
          }
        }
        return updatePortfolioAllocation(prev, updated);
      });
    },
    [],
  );

  const visibleChoices = useMemo(() => {
    if (simState.phase !== 'playing' || !simState.currentEvent) return [];
    return getVisibleChoices(simState.currentEvent, simState, simState.currentMarket);
  }, [simState]);

  // Keyboard shortcuts 1~5 for rapid 1-click cadence
  useEffect(() => {
    if (simState.phase !== 'playing' || visibleChoices.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= visibleChoices.length) {
        const chosen = visibleChoices[num - 1];
        if (chosen) {
          e.preventDefault();
          handleChoose(chosen.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [simState.phase, visibleChoices, handleChoose]);

  const handleRecordAnonymousStats = useCallback(async () => {
    if (!simState.result || recordStatus === 'submitting') return;
    setRecordStatus('submitting');
    try {
      const res = await fetch('/api/investor-life/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthTier: simState.profile.birthTier,
          endingId: simState.result.ending.id,
          sessionId: getOrCreateSessionId(),
        }),
      });
      const data = (await res.json()) as {
        accepted?: boolean;
        reason?: string;
        snapshot?: InvestorLifeStatsSnapshot;
      };
      if (data.snapshot) {
        setStatsByTier((prev) => ({
          ...prev,
          [simState.profile.birthTier]: data.snapshot!,
        }));
      }
      if (res.status === 201 && data.accepted) {
        setRecordStatus('recorded');
      } else if (res.status === 409) {
        setRecordStatus('duplicate');
      } else if (res.status === 429) {
        setRecordStatus('limited');
      } else {
        setRecordStatus('error');
      }
    } catch {
      setRecordStatus('error');
    }
  }, [simState, recordStatus]);

  const handleCopyShareText = useCallback(async () => {
    const text = buildInvestorLifeShareText({ state: simState, shareUrl });
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      }
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2400);
    } catch {
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2400);
    }
  }, [simState, shareUrl]);

  const handleDownloadPng = useCallback(async () => {
    if (!simState.result || pngBusy) return;
    setPngBusy(true);
    try {
      await downloadInvestorLifeCardPng(
        { state: simState, shareUrl },
        `round-investor-life-${simState.profile.birthYear}-${simState.result.ending.id}.png`,
      );
    } finally {
      setPngBusy(false);
    }
  }, [simState, shareUrl, pngBusy]);

  const currentNetWorthMan = computeNetWorthMan(simState);
  const currentRegionMeta = REGION_META[simState.currentRegion];
  const currentTierMeta = BIRTH_TIER_META[simState.profile.birthTier];
  const buyHomeInfo = canQuickBuyHome(simState);
  const activeTierStats = statsByTier[simState.profile.birthTier];

  const groupedEndings = useMemo(() => {
    const groups: Array<{ category: EndingCategory; title: string; items: typeof INVESTOR_LIFE_ENDINGS }> = [
      {
        category: 'general',
        title: '일반 결말',
        items: INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'general'),
      },
      {
        category: 'special',
        title: '시대와 지역 특수 결말',
        items: INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'special'),
      },
      {
        category: 'hidden',
        title: '히든 결말',
        items: INVESTOR_LIFE_ENDINGS.filter((e) => e.category === 'hidden'),
      },
    ];
    return groups;
  }, []);

  const renderCodexDrawer = () => (
    <div className="border-t border-[var(--border-hairline)] pt-5">
      <button
        type="button"
        data-testid="il-codex-toggle"
        onClick={() => setCodexOpen((v) => !v)}
        aria-expanded={codexOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left"
      >
        <span className="font-editorial-serif text-[16px] font-bold text-[var(--ink-primary)]">
          발견한 인생 도감
        </span>
        <span className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
          <span data-testid="il-codex-count" className="font-mono-num font-bold text-[var(--ink-primary)]">
            {unlockedCount} / {INVESTOR_LIFE_ENDINGS.length}
          </span>
          <span aria-hidden="true">{codexOpen ? '접기' : '펼치기'}</span>
        </span>
      </button>

      {codexOpen && (
        <div data-testid="il-codex-list" className="mt-4 space-y-6">
          {groupedEndings.map((group) => (
            <div key={group.category}>
              <h4 className="mb-2.5 text-xs font-bold text-[var(--ink-secondary)]">
                {group.title} (<span className="font-mono-num">{group.items.length}</span>)
              </h4>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {group.items.map((ending) => {
                  const record = codex.unlocked[ending.id];
                  const isUnlocked = Boolean(record);
                  return (
                    <div
                      key={ending.id}
                      data-testid={`il-codex-item-${ending.id}`}
                      data-unlocked={isUnlocked ? 'true' : 'false'}
                      className={`rounded-xl border px-3.5 py-3 ${
                        isUnlocked
                          ? 'border-[var(--border-strong)] bg-[var(--surface-content)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface-recessed)]/65'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`break-keep text-[13.5px] font-bold ${
                            isUnlocked ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {isUnlocked ? ending.title : '아직 발견하지 못한 인생'}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-[var(--ink-muted)]">
                          {isUnlocked ? `${record!.count}회` : ending.categoryLabel}
                        </span>
                      </div>
                      <p className="mt-1 break-keep text-[12px] leading-[1.55] text-[var(--ink-secondary)]">
                        {isUnlocked ? ending.summary : ending.unlockHint}
                      </p>
                      {isUnlocked && record && (
                        <p className="mt-1 text-[11.5px] tabular-num text-[var(--accent-ink)]">
                          최고 순자산 {formatKrwMan(record.bestNetWorthMan)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div data-testid="investor-life-sim" className="space-y-6">
      {/* =================================================================== */}
      {/* STAGE 1: BIRTH ROLL SCREEN                                          */}
      {/* =================================================================== */}
      {simState.phase === 'birth' && (
        <div
          data-testid="il-birth-stage"
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-8"
        >
          {!hasRolled ? (
            <div className="mx-auto max-w-[64ch] space-y-6 py-4 text-center">
              <div className="space-y-3">
                <h2 className="font-editorial-serif break-keep text-[23px] font-bold leading-[1.35] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[28px]">
                  어떤 시대, 어느 동네, 어떤 가정에서 태어날까요
                </h2>
                <p className="break-keep text-[14.5px] leading-[1.75] text-[var(--ink-secondary)]">
                  대한민국 실제 인구 비중과 가구 소득 분위 통계에 따라 출발선이 매 판 랜덤으로 배정됩니다.
                  열 살 세뱃돈부터 예순 은퇴까지 매년 한 번의 선택으로 나만의 투자 연대기를 써 내려가 보세요.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 border-y border-[var(--border-hairline)] py-4 text-left sm:grid-cols-4">
                <div>
                  <div className="text-[11.5px] text-[var(--ink-muted)]">출생 세대</div>
                  <div className="mt-0.5 text-[14px] font-bold text-[var(--ink-primary)]">
                    <span className="font-mono-num">1965</span>~<span className="font-mono-num">2005</span>년생
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[var(--ink-muted)]">출생 권역</div>
                  <div className="mt-0.5 text-[14px] font-bold text-[var(--ink-primary)]">
                    전국 <span className="font-mono-num">5</span>개 권역
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[var(--ink-muted)]">분기 사건</div>
                  <div className="mt-0.5 text-[14px] font-bold text-[var(--ink-primary)]">
                    <span className="font-mono-num">190</span>종 이상
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[var(--ink-muted)]">인생 결말</div>
                  <div className="mt-0.5 text-[14px] font-bold text-[var(--ink-primary)]">
                    <span className="font-mono-num">28</span>개 도감
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  data-testid="il-birth-btn"
                  onClick={handleRollBirth}
                  className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-7 py-3.5 text-[15px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
                >
                  대한민국 투자자로 태어나기
                </button>
              </div>
            </div>
          ) : (
            <div data-testid="il-birth-card" className="space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-4">
                <div>
                  <div className="text-xs font-semibold text-[var(--accent-ink)]">출생 배정 완료</div>
                  <h2 className="font-editorial-serif mt-1 break-keep text-[22px] font-bold leading-[1.35] text-[var(--ink-primary)] sm:text-[26px]">
                    <span data-testid="il-birth-year" className="font-mono-num">
                      {simState.profile.birthYear}
                    </span>
                    년생 {simState.profile.birthCityName} 출생
                  </h2>
                </div>
                <div className="text-xs text-[var(--ink-secondary)]">
                  이 조합 확률 <span className="font-mono-num font-bold text-[var(--ink-primary)]">{simState.profile.rarityPct.toFixed(2)}%</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-[var(--surface-recessed)] p-4">
                  <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">세대 구간</div>
                  <div className="mt-1 text-[16px] font-bold text-[var(--ink-primary)]">
                    {simState.profile.cohortLabel}
                  </div>
                  <p className="mt-1.5 break-keep text-[13px] leading-[1.6] text-[var(--ink-secondary)]">
                    <span className="font-mono-num">{simState.profile.birthYear + 10}</span>년 열 살부터{' '}
                    <span className="font-mono-num">{simState.profile.birthYear + 60}</span>년 은퇴까지 살아갑니다.
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--surface-recessed)] p-4">
                  <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">출생 권역</div>
                  <div
                    data-testid="il-birth-region"
                    className="mt-1 text-[16px] font-bold text-[var(--ink-primary)]"
                  >
                    {simState.profile.birthRegionLabel} ({simState.profile.birthCityName})
                  </div>
                  <p className="mt-1.5 break-keep text-[13px] leading-[1.6] text-[var(--ink-secondary)]">
                    {currentRegionMeta.summary}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--surface-recessed)] p-4">
                  <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">부모 가구 소득 분위</div>
                  <div
                    data-testid="il-birth-tier"
                    className="mt-1 text-[16px] font-bold text-[var(--ink-primary)]"
                  >
                    {simState.profile.birthPercentileLabel} ({currentTierMeta.shortLabel})
                  </div>
                  <p className="mt-1.5 break-keep text-[13px] leading-[1.6] text-[var(--ink-secondary)]">
                    {currentTierMeta.summary}
                  </p>
                </div>

                <div className="rounded-xl bg-[var(--surface-recessed)] p-4">
                  <div className="text-[11.5px] font-semibold text-[var(--ink-muted)]">타고난 기질</div>
                  <div className="mt-1 text-[16px] font-bold text-[var(--ink-primary)]">
                    {simState.profile.traitLabel}
                  </div>
                  <p className="mt-1.5 break-keep text-[13px] leading-[1.6] text-[var(--ink-secondary)]">
                    {simState.profile.traitSummary}
                  </p>
                </div>
              </div>

              {/* Initial 4-axis preview */}
              <div className="grid grid-cols-2 gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-4">
                {STAT_META.map((s) => (
                  <div key={s.key}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[var(--ink-secondary)]">{s.label}</span>
                      <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                        {simState.stats[s.key]}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                      <div
                        className={`h-full rounded-full ${getStatToneClass(simState.stats[s.key])}`}
                        style={{ width: `${simState.stats[s.key]}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  data-testid="il-start-life-btn"
                  onClick={handleStartLife}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-6 py-3.5 text-[14.5px] font-bold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90 sm:flex-none"
                >
                  10세부터 살아보기
                </button>
                <button
                  type="button"
                  data-testid="il-reroll-btn"
                  onClick={handleRollBirth}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] px-5 py-3.5 text-[14px] font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-recessed)] sm:flex-none"
                >
                  다른 운명으로 다시 태어나기
                </button>
              </div>
            </div>
          )}

          <div className="mt-6">{renderCodexDrawer()}</div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STAGE 2: YEARLY CHRONICLE PLAY (10 ~ 59세)                          */}
      {/* =================================================================== */}
      {simState.phase === 'playing' && simState.currentEvent && (
        <div data-testid="il-playing-stage" className="space-y-5">
          {/* Top Compact Profile & 4-Axis Stat Header */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-[var(--border-hairline)] pb-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span
                    data-testid="il-age-display"
                    className="font-editorial-serif text-[21px] font-bold text-[var(--ink-primary)] sm:text-[23px]"
                  >
                    <span className="font-mono-num">{simState.age}</span>세
                  </span>
                  <span className="text-[13.5px] font-semibold text-[var(--ink-secondary)]">
                    <span className="font-mono-num">{simState.year}</span>년
                  </span>
                  <span className="text-xs font-semibold text-[var(--accent-ink)]">
                    {simState.currentMarket.eraTag}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--ink-secondary)]">
                  <span>{currentRegionMeta.shortLabel}</span>
                  <span>{simState.careerTitle}</span>
                  <span>{HOUSING_LABELS[simState.housing]}</span>
                  <span>{currentTierMeta.shortLabel} 출발</span>
                </div>
              </div>

              <div className="flex items-baseline gap-4 text-right tabular-num">
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">현재 순자산</div>
                  <div
                    data-testid="il-networth-display"
                    className={`text-[18px] font-bold sm:text-[20px] ${
                      currentNetWorthMan < 0 ? 'text-[var(--semantic-pressure)]' : 'text-[var(--ink-primary)]'
                    }`}
                  >
                    {formatKrwMan(currentNetWorthMan)}
                  </div>
                </div>
                {simState.annualIncomeMan > 0 && (
                  <div className="hidden sm:block">
                    <div className="text-[11px] text-[var(--ink-muted)]">세후 연봉</div>
                    <div className="text-[15px] font-bold text-[var(--ink-primary)]">
                      {formatKrwMan(simState.annualIncomeMan)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 4-Axis Hairline Stat Bars with Live Deltas */}
            <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-4">
              {STAT_META.map((s) => {
                const val = simState.stats[s.key];
                const delta = simState.lastStatDeltas[s.key];
                return (
                  <div key={s.key}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[var(--ink-secondary)]">{s.label}</span>
                      <span className="flex items-baseline gap-1.5">
                        {delta !== 0 && (
                          <span
                            data-testid={`il-stat-delta-${s.key}`}
                            className={`font-mono-num text-[11px] font-bold ${
                              delta > 0 ? 'text-[var(--semantic-benefit)]' : 'text-[var(--semantic-pressure)]'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </span>
                        )}
                        <span
                          data-testid={`il-stat-val-${s.key}`}
                          className="font-mono-num font-bold text-[var(--ink-primary)]"
                        >
                          {val}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${getStatToneClass(val)}`}
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mobile Toggle for Quick Asset & Housing Panel */}
          <div className="lg:hidden">
            <button
              type="button"
              data-testid="il-mobile-panel-toggle"
              onClick={() => setQuickPanelOpenMobile((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)]"
            >
              <span>
                자산 배분 및 부동산 관리{' '}
                {simState.age >= 20
                  ? `(예금 ${simState.allocation.cashPct}% / 국내 ${simState.allocation.krStockPct}% / 미국 ${simState.allocation.usStockPct}%)`
                  : '(20세 개방)'}
              </span>
              <span className="text-[var(--ink-muted)]">{quickPanelOpenMobile ? '접기' : '열기'}</span>
            </button>
          </div>

          {/* Main 2-Column Playing Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Main Event & Chronicle Column */}
            <div className="min-w-0 space-y-5 lg:col-span-8">
              {/* Previous turn concise 1-line feedback */}
              {simState.lastFeedback && (
                <div
                  data-testid="il-last-feedback"
                  className="border-y border-[var(--border-hairline)] py-2.5 text-[13px] leading-[1.6] text-[var(--ink-secondary)]"
                >
                  <span className="mr-2 font-bold text-[var(--ink-primary)]">직전 결과</span>
                  <span className="break-keep">{simState.lastFeedback}</span>
                </div>
              )}

              {/* Current Year Decision Card */}
              <div
                data-testid="il-event-card"
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6"
              >
                {/* Market Context Line */}
                <div className="mb-4 border-b border-[var(--border-hairline)] pb-3">
                  <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 text-[12px] text-[var(--ink-secondary)]">
                    <span>
                      코스피{' '}
                      <span
                        className={`font-mono-num font-bold ${
                          simState.currentMarket.kospiPct >= 0
                            ? 'text-[var(--semantic-benefit)]'
                            : 'text-[var(--semantic-pressure)]'
                        }`}
                      >
                        {formatSignedPct(simState.currentMarket.kospiPct)}
                      </span>
                    </span>
                    <span>
                      미국주식{' '}
                      <span
                        className={`font-mono-num font-bold ${
                          simState.currentMarket.usStockKrwPct >= 0
                            ? 'text-[var(--semantic-benefit)]'
                            : 'text-[var(--semantic-pressure)]'
                        }`}
                      >
                        {formatSignedPct(simState.currentMarket.usStockKrwPct)}
                      </span>
                    </span>
                    <span>
                      주택{' '}
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {formatSignedPct(simState.currentMarket.housingPct)}
                      </span>
                    </span>
                    <span>
                      대출금리{' '}
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {simState.currentMarket.loanRatePct.toFixed(1)}%
                      </span>
                    </span>
                  </div>
                  <p className="mt-1 break-keep text-[12px] text-[var(--ink-muted)]">
                    {simState.currentMarket.headline}
                  </p>
                </div>

                <h2
                  data-testid="il-event-title"
                  className="font-editorial-serif break-keep text-[20px] font-bold leading-[1.36] tracking-[-0.024em] text-[var(--ink-primary)] sm:text-[22px]"
                >
                  {simState.currentEvent.title}
                </h2>
                <p className="mt-2.5 break-keep text-[14.5px] leading-[1.72] text-[var(--ink-secondary)]">
                  {resolveEventDescription(simState.currentEvent, simState, simState.currentMarket)}
                </p>

                {/* 3~5 Choices (1-click or keyboard 1~5) */}
                <div className="mt-5 space-y-2.5">
                  {visibleChoices.map((choice, idx) => (
                    <button
                      key={choice.id}
                      type="button"
                      data-testid={`il-choice-${idx}`}
                      data-choice-id={choice.id}
                      onClick={() => handleChoose(choice.id)}
                      className={`group flex w-full cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors duration-150 ${
                        choice.isSpecial
                          ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]/55 hover:bg-[var(--surface-accent-soft)]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface-content)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-recessed)]/70'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono-num text-[11px] font-bold ${
                          choice.isSpecial
                            ? 'border-[var(--accent-border)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-strong)] text-[var(--ink-secondary)] group-hover:border-[var(--ink-primary)] group-hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                          <span className="break-keep text-[14.5px] font-bold leading-[1.42] text-[var(--ink-primary)] group-hover:text-[var(--accent-ink)]">
                            {choice.label}
                          </span>
                          {choice.unlockLabel && (
                            <span className="shrink-0 text-[11.5px] font-bold text-[var(--accent-ink)]">
                              {choice.unlockLabel}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 break-keep text-[12.5px] leading-[1.52] text-[var(--ink-secondary)]">
                          {choice.detail}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between text-[11.5px] text-[var(--ink-muted)]">
                  <span>
                    진행률 <span className="font-mono-num font-semibold">{Math.min(50, simState.age - 10)}</span> / <span className="font-mono-num">50</span>년 (숫자키 <span className="font-mono-num">1</span>~<span className="font-mono-num">{visibleChoices.length}</span> 단축 선택)
                  </span>
                  <button
                    type="button"
                    onClick={handleRollBirth}
                    className="cursor-pointer font-semibold underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink-primary)]"
                  >
                    새 인생 리롤
                  </button>
                </div>
              </div>

              {/* Live Chronicle Log Feed */}
              {simState.chronicle.length > 0 && (
                <div
                  data-testid="il-chronicle-feed"
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5"
                >
                  <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2.5">
                    <h3 className="font-editorial-serif text-[15.5px] font-bold text-[var(--ink-primary)]">
                      살아온 연대기
                    </h3>
                    <span className="text-xs text-[var(--ink-muted)]">
                      누적 <span className="font-mono-num">{simState.chronicle.length}</span>년
                    </span>
                  </div>
                  <div className="mt-2 max-h-[260px] divide-y divide-[var(--border-hairline)] overflow-y-auto pr-1">
                    {simState.chronicle.slice(0, 15).map((entry) => (
                      <div key={`${entry.age}-${entry.eventId}`} className="py-2.5 text-[12.5px]">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                              {entry.age}
                            </span>
                            <span className="font-semibold text-[var(--ink-primary)]">세</span>{' '}
                            <span className="text-[var(--ink-muted)]">
                              (<span className="font-mono-num">{entry.year}</span>)
                            </span>{' '}
                            <span className="font-semibold text-[var(--ink-primary)]">
                              {entry.choiceLabel}
                            </span>
                            {entry.milestoneTag && (
                              <span className="ml-2 font-bold text-[var(--accent-ink)]">
                                {entry.milestoneTag}
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 tabular-num font-semibold text-[var(--ink-secondary)]">
                            {formatKrwMan(entry.netWorthMan, { compact: true })}
                          </span>
                        </div>
                        <p className="mt-0.5 break-keep leading-[1.55] text-[var(--ink-secondary)]">
                          {entry.outcomeText}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Quick Portfolio & Real-Estate Panel */}
            <aside
              data-testid="il-quick-panel"
              className={`min-w-0 space-y-4 lg:col-span-4 ${
                quickPanelOpenMobile ? 'block' : 'hidden lg:block'
              }`}
            >
              {/* Asset Breakdown Card */}
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5">
                <h3 className="font-editorial-serif border-b border-[var(--border-hairline)] pb-2.5 text-[15.5px] font-bold text-[var(--ink-primary)]">
                  자산 구성과 배분
                </h3>

                <dl className="mt-3 space-y-1.5 text-[12.5px] tabular-num">
                  <div className="flex justify-between">
                    <dt className="text-[var(--ink-secondary)]">예적금 현금</dt>
                    <dd className="font-semibold text-[var(--ink-primary)]">
                      {formatKrwMan(simState.cashMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--ink-secondary)]">국내주식</dt>
                    <dd className="font-semibold text-[var(--ink-primary)]">
                      {formatKrwMan(simState.krStockMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--ink-secondary)]">미국주식</dt>
                    <dd className="font-semibold text-[var(--ink-primary)]">
                      {formatKrwMan(simState.usStockMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--ink-secondary)]">고위험 테마</dt>
                    <dd className="font-semibold text-[var(--ink-primary)]">
                      {formatKrwMan(simState.highRiskMan)}
                    </dd>
                  </div>
                  {simState.homeValueMan > 0 && (
                    <div className="flex justify-between border-t border-[var(--border-hairline)] pt-1.5">
                      <dt className="text-[var(--ink-secondary)]">보유 주택 시세</dt>
                      <dd className="font-semibold text-[var(--ink-primary)]">
                        {formatKrwMan(simState.homeValueMan)}
                      </dd>
                    </div>
                  )}
                  {simState.mortgageDebtMan + simState.otherDebtMan > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-[var(--ink-secondary)]">총 부채</dt>
                      <dd className="font-semibold text-[var(--semantic-pressure)]">
                        -{formatKrwMan(simState.mortgageDebtMan + simState.otherDebtMan)}
                      </dd>
                    </div>
                  )}
                </dl>

                {simState.age >= 20 ? (
                  <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
                    <div className="mb-2 text-xs font-semibold text-[var(--ink-secondary)]">
                      전략 프리셋 즉시 적용
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {PORTFOLIO_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`il-preset-${preset.id}`}
                          onClick={() =>
                            setSimState((prev) => updatePortfolioAllocation(prev, preset.allocation))
                          }
                          className="cursor-pointer rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-recessed)]/70 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-recessed)]"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    {/* Stacked proportion bar */}
                    <div className="mt-3.5 flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                      {ALLOC_META.map((item) => (
                        <div
                          key={item.key}
                          style={{
                            width: `${simState.allocation[item.key]}%`,
                            backgroundColor: item.barColor,
                          }}
                        />
                      ))}
                    </div>

                    {/* +/-10% 1-click allocators */}
                    <div className="mt-3 space-y-2">
                      {ALLOC_META.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: item.barColor }}
                            />
                            {item.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`${item.label} 비중 10% 줄이기`}
                              onClick={() => handleAdjustAllocation(item.key, -10)}
                              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[var(--border-hairline)] text-xs font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                            >
                              -
                            </button>
                            <span
                              data-testid={`il-alloc-${item.key}`}
                              className="w-9 text-right font-mono-num font-bold text-[var(--ink-primary)]"
                            >
                              {simState.allocation[item.key]}%
                            </span>
                            <button
                              type="button"
                              aria-label={`${item.label} 비중 10% 늘리기`}
                              onClick={() => handleAdjustAllocation(item.key, 10)}
                              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[var(--border-hairline)] text-xs font-bold text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 border-t border-[var(--border-hairline)] pt-3 text-[12px] leading-[1.6] text-[var(--ink-muted)]">
                    성인이 되는 20세부터 4종 자산 배분과 부동산 매매 조절이 열립니다.
                  </p>
                )}
              </div>

              {/* Quick Regional Housing Action Card (20세 이상) */}
              {simState.age >= 20 && (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5">
                  <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2">
                    <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
                      {currentRegionMeta.shortLabel} 주거 관리
                    </h3>
                    <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                      {HOUSING_LABELS[simState.housing]}
                    </span>
                  </div>

                  {simState.housing === 'owner' ? (
                    <div className="mt-3 space-y-2.5 text-[12.5px] tabular-num">
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-secondary)]">주택 순자산</span>
                        <span className="font-bold text-[var(--ink-primary)]">
                          {formatKrwMan(simState.homeValueMan - simState.mortgageDebtMan)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-secondary)]">남은 주담대</span>
                        <span className="font-semibold text-[var(--ink-primary)]">
                          {formatKrwMan(simState.mortgageDebtMan)}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="il-quick-sell-home"
                        onClick={() => setSimState((prev) => quickSellHome(prev))}
                        className="mt-1 w-full cursor-pointer rounded-lg border border-[var(--border-strong)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)]"
                      >
                        보유 주택 매도 후 전세 전환
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2 text-[12.5px] tabular-num">
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-secondary)]">현재 지역 평균 집값</span>
                        <span className="font-bold text-[var(--ink-primary)]">
                          {formatKrwMan(buyHomeInfo.priceMan)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--ink-secondary)]">필요 자기자본 35%</span>
                        <span className="font-semibold text-[var(--ink-primary)]">
                          {formatKrwMan(buyHomeInfo.requiredDownMan)}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="il-quick-buy-home"
                        disabled={!buyHomeInfo.canBuy}
                        onClick={() => setSimState((prev) => quickBuyHome(prev))}
                        className={`mt-1 w-full rounded-lg px-3 py-2 text-xs font-semibold transition-opacity ${
                          buyHomeInfo.canBuy
                            ? 'cursor-pointer bg-[var(--ink-primary)] text-[var(--surface-content)] hover:opacity-90'
                            : 'cursor-not-allowed bg-[var(--surface-recessed)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {buyHomeInfo.canBuy ? '이 지역 내 집 매수하기' : '자기자본 부족 (매수 대기)'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STAGE 3: EPILOGUE & LIFE CHRONICLE REPORT                           */}
      {/* =================================================================== */}
      {simState.phase === 'ended' && simState.result && (
        <div data-testid="il-epilogue-stage" className="space-y-6">
          {/* Ending Showcase Card */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-8">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-ink)] pb-4">
              <div className="flex flex-wrap items-baseline gap-2.5 text-xs">
                <span
                  data-testid="il-ending-category"
                  className="font-bold text-[var(--accent-ink)]"
                >
                  {simState.result.ending.categoryLabel} 결말
                </span>
                <span className="text-[var(--ink-secondary)]">
                  <span className="font-mono-num">{simState.result.finalAge}</span>세 종료 (
                  <span className="font-mono-num">{simState.result.finalYear}</span>년)
                </span>
                {newlyUnlockedEndingId === simState.result.ending.id && (
                  <span
                    data-testid="il-ending-newly-unlocked"
                    className="font-bold text-[var(--semantic-benefit)]"
                  >
                    처음 발견한 결말
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--ink-secondary)]">
                <span className="font-mono-num">{simState.profile.birthYear}</span>년생{' '}
                {simState.profile.birthCityName} / {currentTierMeta.shortLabel}
              </div>
            </div>

            <h2
              data-testid="il-ending-title"
              className="font-editorial-serif mt-4 break-keep text-[24px] font-bold leading-[1.32] tracking-[-0.028em] text-[var(--ink-primary)] sm:text-[30px]"
            >
              {simState.result.ending.title}
            </h2>
            <p className="mt-2 break-keep text-[15px] font-semibold leading-[1.6] text-[var(--ink-primary)]">
              {simState.result.ending.summary}
            </p>
            <p className="mt-2.5 max-w-[70ch] break-keep text-[14.5px] leading-[1.78] text-[var(--ink-secondary)]">
              {simState.result.ending.narrative}
            </p>

            {/* Starting Line vs Arrival Metrics */}
            <div className="mt-6 grid grid-cols-2 gap-4 border-y border-[var(--border-hairline)] py-5 sm:grid-cols-4">
              <div className="tabular-num">
                <div className="text-[11.5px] text-[var(--ink-muted)]">최종 순자산</div>
                <div
                  data-testid="il-final-networth"
                  className={`mt-1 text-[19px] font-bold sm:text-[21px] ${
                    simState.result.finalNetWorthMan < 0
                      ? 'text-[var(--semantic-pressure)]'
                      : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {formatKrwMan(simState.result.finalNetWorthMan)}
                </div>
              </div>
              <div className="tabular-num">
                <div className="text-[11.5px] text-[var(--ink-muted)]">같은 출발선 위치</div>
                <div className="mt-1 text-[19px] font-bold text-[var(--accent-ink)] sm:text-[21px]">
                  상위 <span className="font-mono-num">{simState.result.estimatedTopPercentile}</span>%
                </div>
              </div>
              <div className="tabular-num">
                <div className="text-[11.5px] text-[var(--ink-muted)]">생애 최고 순자산</div>
                <div className="mt-1 text-[17px] font-bold text-[var(--ink-primary)] sm:text-[18px]">
                  {formatKrwMan(simState.result.peakNetWorthMan)}
                </div>
              </div>
              <div>
                <div className="text-[11.5px] text-[var(--ink-muted)]">정착지 및 직업</div>
                <div className="mt-1 break-keep text-[14px] font-bold text-[var(--ink-primary)]">
                  {currentRegionMeta.shortLabel} {simState.careerTitle}
                </div>
              </div>
            </div>

            <p className="mt-4 break-keep text-[13.5px] leading-[1.68] text-[var(--ink-secondary)]">
              {simState.result.peerComparisonLine}
            </p>

            {/* Final 4-Axis Stats */}
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {STAT_META.map((s) => (
                <div key={s.key}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-semibold text-[var(--ink-secondary)]">{s.label}</span>
                    <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                      {simState.stats[s.key]}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                    <div
                      className={`h-full rounded-full ${getStatToneClass(simState.stats[s.key])}`}
                      style={{ width: `${simState.stats[s.key]}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Share & Play Again Action Row */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[var(--border-hairline)] pt-5">
              <button
                type="button"
                data-testid="il-play-again-btn"
                onClick={handleRollBirth}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[var(--ink-primary)] px-5 py-3 text-[13.5px] font-bold text-[var(--surface-content)] transition-opacity hover:opacity-90"
              >
                새로운 인생 태어나기
              </button>
              <button
                type="button"
                data-testid="il-download-png-btn"
                disabled={pngBusy}
                onClick={handleDownloadPng}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-content)] px-4 py-3 text-[13px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)]"
              >
                {pngBusy ? '카드 생성 중' : 'PNG 인생 카드 저장'}
              </button>
              <button
                type="button"
                data-testid="il-copy-text-btn"
                onClick={handleCopyShareText}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] px-4 py-3 text-[13px] font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-recessed)]"
              >
                {copyStatus === 'copied' ? '복사됨' : '결과 텍스트 복사'}
              </button>
            </div>
          </div>

          {/* 10~60 Net Worth SVG Chart */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] px-5 py-2 sm:px-6">
            <InvestorLifeChart
              history={simState.netWorthHistory}
              birthTierShortLabel={currentTierMeta.shortLabel}
            />
          </div>

          {/* Childhood Butterfly Effect & Key Milestones */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <section
              data-testid="il-butterfly-report"
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6"
            >
              <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
                어린 시절 경제 습관의 나비효과
              </h3>
              <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                {simState.result.butterflyEffects.map((item) => (
                  <li key={item.habit} className="py-3 first:pt-1 last:pb-0">
                    <div className="break-keep text-[13.5px] font-bold text-[var(--ink-primary)]">
                      {item.habit}
                    </div>
                    <p className="mt-1 break-keep text-[13px] leading-[1.65] text-[var(--ink-secondary)]">
                      {item.impact}
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6">
              <h3 className="font-editorial-serif border-b border-[var(--border-ink)] pb-2.5 text-[17px] font-bold text-[var(--ink-primary)]">
                내 인생을 바꾼 결정적 분기
              </h3>
              {simState.result.keyMilestones.length > 0 ? (
                <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                  {[...simState.result.keyMilestones].reverse().map((m) => (
                    <li key={`${m.age}-${m.eventId}`} className="py-2.5 first:pt-1 last:pb-0">
                      <div className="flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="font-bold text-[var(--ink-primary)]">
                          <span className="font-mono-num">{m.age}</span>세 {m.milestoneTag}
                        </span>
                        <span className="shrink-0 tabular-num text-xs text-[var(--ink-muted)]">
                          {formatKrwMan(m.netWorthMan, { compact: true })}
                        </span>
                      </div>
                      <p className="mt-0.5 break-keep text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">
                        {m.outcomeText}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 break-keep text-[13px] leading-[1.65] text-[var(--ink-secondary)]">
                  큰 파도보다 해마다 쌓은 작은 선택들이 모여 오늘의 완주를 만들었습니다.
                </p>
              )}
            </section>
          </div>

          {/* Anonymous Same-Birth-Tier Ending Stats & Codex */}
          <div
            data-testid="il-stats-section"
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
              <div>
                <h3 className="font-editorial-serif text-[17px] font-bold text-[var(--ink-primary)]">
                  {activeTierStats.birthTierLabel} 출발 참여자 결말 분포
                </h3>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  {activeTierStats.mode === 'live'
                    ? `실제 익명 참여 ${activeTierStats.totalCompletions.toLocaleString('ko-KR')}건 기준`
                    : `통계 시뮬레이션 기준선 (실참여 ${activeTierStats.minLiveThreshold}건 이상부터 실집계 전환)`}
                </p>
              </div>
              <button
                type="button"
                data-testid="il-record-stats-btn"
                disabled={recordStatus === 'submitting' || recordStatus === 'recorded'}
                onClick={handleRecordAnonymousStats}
                className={`cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  recordStatus === 'recorded'
                    ? 'border-[var(--semantic-benefit)] text-[var(--semantic-benefit)]'
                    : 'border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--surface-recessed)]'
                }`}
              >
                {recordStatus === 'submitting'
                  ? '기록 중'
                  : recordStatus === 'recorded'
                    ? '익명 기록 완료'
                    : '내 결말 익명 기록하기'}
              </button>
            </div>

            {recordStatus !== 'idle' && (
              <p
                data-testid="il-record-stats-feedback"
                className="mt-2.5 text-xs text-[var(--ink-secondary)]"
              >
                {recordStatus === 'recorded' &&
                  '순자산 금액 없이 출발 분위와 결말 유형만 익명으로 집계했습니다.'}
                {recordStatus === 'duplicate' &&
                  '오늘 같은 출발 분위 기록이 이미 반영되었습니다.'}
                {recordStatus === 'limited' &&
                  '하루 최대 기록 한도에 도달했습니다. 내일 다시 참여할 수 있습니다.'}
                {recordStatus === 'error' &&
                  '잠시 집계 저장소 연결이 원활하지 않습니다. 로컬 도감에는 이미 저장되었습니다.'}
              </p>
            )}

            <div className="mt-4 space-y-2.5">
              {activeTierStats.topEndings.slice(0, 6).map((item) => {
                const isMine = item.endingId === simState.result?.ending.id;
                return (
                  <div key={item.endingId}>
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span
                        className={`break-keep ${
                          isMine
                            ? 'font-bold text-[var(--accent-ink)]'
                            : 'font-medium text-[var(--ink-primary)]'
                        }`}
                      >
                        {isMine ? `내 결말 ${item.title}` : item.title}
                      </span>
                      <span className="shrink-0 font-mono-num text-xs font-bold text-[var(--ink-secondary)]">
                        {item.sharePct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, item.sharePct)}%`,
                          backgroundColor: isMine ? 'var(--brand-coral)' : 'var(--border-strong)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6">{renderCodexDrawer()}</div>
          </div>

          <p className="text-center text-xs text-[var(--ink-muted)]">
            모든 금액은 체감 비교를 위해 현재 구매력 기준으로 환산한 시뮬레이션 수치입니다. 참고용 지표이며 매매 권유가 아닙니다.
          </p>
        </div>
      )}
    </div>
  );
}
