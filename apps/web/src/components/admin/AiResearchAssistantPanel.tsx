import {
  IMPACT_DIRECTION_LABELS,
  type ComparisonTableDraft,
  type ResearchPack,
} from '@second-order/shared';

interface AiResearchAssistantPanelProps {
  pack: ResearchPack;
  sourceName: string;
  sourceUrl: string;
  onApplyTitle: (title: string) => void;
  onImportComparisonTable: (gfmTable: string) => void;
  onImportCausalSummary: (pack: ResearchPack) => void;
  onImportCheckpoints: (candidates: string[]) => void;
  onImportCompanies: (companies: ResearchPack['verifiedCompanies']) => void;
}

export function buildGfmFromComparisonTableDraft(table: ComparisonTableDraft): string {
  const headers =
    table.headers.length >= 4
      ? table.headers.slice(0, 4)
      : ['기업명', '밸류체인 역할', '영향 방향', '원문 기반 근거'];
  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
  const headerLine = `| ${headers.map(esc).join(' | ')} |`;
  const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
  const rows = table.rows.map((r) => {
    const nameWithTicker = r.ticker ? `${r.companyName} (${r.ticker})` : r.companyName;
    const dirLabel = IMPACT_DIRECTION_LABELS[r.impactDirection] ?? r.impactDirection;
    return `| ${[nameWithTicker, r.role, dirLabel, r.evidence].map(esc).join(' | ')} |`;
  });
  return `\n${[headerLine, sepLine, ...rows].join('\n')}\n`;
}

export function AiResearchAssistantPanel({
  pack,
  sourceName,
  sourceUrl,
  onApplyTitle,
  onImportComparisonTable,
  onImportCausalSummary,
  onImportCheckpoints,
  onImportCompanies,
}: AiResearchAssistantPanelProps) {
  const isSnippetOnly = pack.sourceReadMode === 'snippet_only';

  return (
    <section
      data-testid="ai-research-panel"
      className="space-y-4 rounded border border-[#c7cdd6] bg-white p-4 text-xs"
    >
      <div className="border-b border-[#e5e8ec] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#1c2128]">AI 리서치 조수 참고 패널</h2>
          <span className="rounded bg-[#f2f4f7] px-2 py-0.5 text-[10px] font-bold text-[#545d68]">
            읽기 전용 · 본문 대필 없음
          </span>
        </div>

        {isSnippetOnly && (
          <div
            data-testid="snippet-only-badge"
            className="mt-2 rounded border border-[#b66e12] bg-[#fafafb] px-2.5 py-1.5 text-[11px] font-bold text-[#b66e12]"
          >
            요약본 기반 수집 — 원문 링크 직접 확인 필요
          </div>
        )}

        {sourceUrl && sourceUrl.startsWith('http') && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block font-semibold text-[#1e3a5f] underline underline-offset-2"
          >
            원문 출처 바로 열기 ({sourceName || sourceUrl})
          </a>
        )}
      </div>

      {/* Title Suggestions */}
      {pack.titleSuggestions.length > 0 && (
        <div>
          <div className="mb-1.5 font-bold text-[#1c2128]">제목 아이디어 (검색어 — 반전 관점)</div>
          <div className="space-y-1.5">
            {pack.titleSuggestions.map((t, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded border border-[#e5e8ec] bg-[#fafafb] px-2.5 py-1.5"
              >
                <span className="leading-snug text-[#1c2128]">{t}</span>
                <button
                  type="button"
                  onClick={() => onApplyTitle(t)}
                  className="shrink-0 rounded border border-[#c7cdd6] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1e3a5f] hover:border-[#1e3a5f]"
                >
                  적용
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Core Facts */}
      {(pack.sourceFactSummary || pack.factBullets.length > 0) && (
        <div>
          <div className="mb-1.5 font-bold text-[#1c2128]">원문 핵심 팩트</div>
          {pack.sourceFactSummary && (
            <p className="mb-1.5 leading-relaxed text-[#545d68]">{pack.sourceFactSummary}</p>
          )}
          {pack.factBullets.length > 0 && (
            <ul className="list-disc space-y-1 pl-4 text-[#1c2128]">
              {pack.factBullets.map((b, i) => (
                <li key={i} className="leading-relaxed">
                  {b}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Verified Extracted Numbers */}
      {pack.extractedNumbers.length > 0 && (
        <div>
          <div className="mb-1.5 font-bold text-[#1c2128]">
            원문 확인 숫자 (할루시네이션 검증 통과)
          </div>
          <div className="space-y-1.5">
            {pack.extractedNumbers.map((num, idx) => (
              <div
                key={idx}
                className="rounded border border-[#e5e8ec] bg-[#fafafb] px-2.5 py-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#1c2128]">{num.label}</span>
                  <span className="font-bold text-[#1e3a5f]">
                    <span className="font-mono-num">{num.value}</span>
                    {num.unit ? ` ${num.unit}` : ''}
                  </span>
                </div>
                {num.context && <p className="mt-0.5 text-[11px] text-[#545d68]">{num.context}</p>}
                <p className="mt-1 border-l-2 border-[#c7cdd6] pl-2 text-[11px] text-[#848d97]">
                  원문 인용: &ldquo;{num.verbatimQuote}&rdquo;
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bias & Macro Reflection Questions */}
      {pack.biasQuestions.length > 0 && (
        <div className="rounded border border-[#e5e8ec] border-l-2 border-l-[#2b5ce6] bg-[#fafafb] p-3">
          <div className="mb-1.5 font-bold text-[#2b5ce6]">
            내 편향·세상의 방향을 세워볼 질문 3개
          </div>
          <ol className="list-decimal space-y-1.5 pl-4 text-[#1c2128]">
            {pack.biasQuestions.map((q, idx) => (
              <li key={idx} className="leading-relaxed">
                {q}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Comparison Table Draft + 1-Click Import */}
      {pack.comparisonTableDraft && pack.comparisonTableDraft.rows.length > 0 && (
        <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#1c2128]">기업 비교표 초안 (Gate 2 검증)</span>
            <button
              type="button"
              data-testid="import-comparison-table-btn"
              onClick={() =>
                onImportComparisonTable(buildGfmFromComparisonTableDraft(pack.comparisonTableDraft!))
              }
              className="rounded bg-[#1e3a5f] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#162d4b]"
            >
              본문에 비교표 가져오기
            </button>
          </div>
          <div className="space-y-1.5">
            {pack.comparisonTableDraft.rows.map((r, idx) => (
              <div
                key={idx}
                className="rounded border border-[#e5e8ec] bg-white px-2.5 py-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#1c2128]">
                    {r.companyName}{' '}
                    {r.ticker && <span className="font-mono-num text-[#848d97]">{r.ticker}</span>}
                  </span>
                  <span className="font-semibold text-[#545d68]">
                    {IMPACT_DIRECTION_LABELS[r.impactDirection]}
                  </span>
                </div>
                <div className="mt-0.5 text-[#545d68]">
                  {r.role} — {r.evidence}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Isolated Draft Causal Summary + 1-Click Explicit Copy */}
      {pack.draftCausalSummary &&
        (pack.draftCausalSummary.surfaceNews ||
          pack.draftCausalSummary.hiddenMechanism ||
          pack.draftCausalSummary.secondOrderImpact ||
          pack.draftCausalSummary.counterScenario) && (
          <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#1c2128]">
                참고용 3줄 가설·반대 시나리오 (공개 필드 격리됨)
              </span>
              <button
                type="button"
                data-testid="import-causal-summary-btn"
                onClick={() => onImportCausalSummary(pack)}
                className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1c2128] hover:border-[#1c2128]"
              >
                요약·시나리오 초안 가져오기
              </button>
            </div>
            <dl className="space-y-1.5 text-[11px] leading-relaxed text-[#545d68]">
              {pack.draftCausalSummary.surfaceNews && (
                <div>
                  <dt className="font-bold text-[#1c2128]">표면 뉴스</dt>
                  <dd>{pack.draftCausalSummary.surfaceNews}</dd>
                </div>
              )}
              {pack.draftCausalSummary.hiddenMechanism && (
                <div>
                  <dt className="font-bold text-[#2b5ce6]">이면 원인</dt>
                  <dd>{pack.draftCausalSummary.hiddenMechanism}</dd>
                </div>
              )}
              {pack.draftCausalSummary.secondOrderImpact && (
                <div>
                  <dt className="font-bold text-[#1f8a5b]">2차 영향</dt>
                  <dd>{pack.draftCausalSummary.secondOrderImpact}</dd>
                </div>
              )}
              {pack.draftCausalSummary.counterScenario && (
                <div>
                  <dt className="font-bold text-[#b66e12]">반대 시나리오</dt>
                  <dd>{pack.draftCausalSummary.counterScenario}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

      {/* Checkpoint Candidates + 1-Click Apply */}
      {pack.checkpointCandidates.length > 0 && (
        <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#1c2128]">지켜볼 체크포인트 후보</span>
            <button
              type="button"
              data-testid="import-checkpoints-btn"
              onClick={() => onImportCheckpoints(pack.checkpointCandidates)}
              className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1c2128] hover:border-[#1c2128]"
            >
              신호등에 적용
            </button>
          </div>
          <ul className="list-disc space-y-1 pl-4 text-[11px] text-[#545d68]">
            {pack.checkpointCandidates.map((c, idx) => (
              <li key={idx}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Verified Companies + 1-Click Tag Apply */}
      {pack.verifiedCompanies.length > 0 && (
        <div className="rounded border border-[#e5e8ec] bg-[#fafafb] p-3">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#1c2128]">Gate 2 검증 종목 목록</span>
            <button
              type="button"
              data-testid="import-companies-btn"
              onClick={() => onImportCompanies(pack.verifiedCompanies)}
              className="rounded border border-[#c7cdd6] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1c2128] hover:border-[#1c2128]"
            >
              종목 태그 적용
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pack.verifiedCompanies.map((c) => (
              <span
                key={c.companyId}
                className="rounded border border-[#e5e8ec] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1c2128]"
              >
                {c.nameKo}{' '}
                {c.ticker && <span className="font-mono-num text-[#848d97]">{c.ticker}</span>}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
