import fs from 'node:fs';
import path from 'node:path';
import { extractJsonString } from '../../packages/pipeline/src/ai/llm-client.js';
import {
  isValidGeminiModelName,
  resolvePositiveTimeoutMs,
  sliceUtf16Safe,
} from '../../packages/pipeline/src/filter/url-safety.js';
import { resolveRepoRoot, writeFileAtomicUtf8 } from './budgets.js';
import { getEngineeringReportsDir } from './evaluator.js';
import { formatAppTasteForPrompt } from './taste.js';
import {
  APP_DOMAIN_LABELS,
  AppImprovementProposalSchema,
  type AppDomainId,
  type AppImprovementProposal,
  type AppRsiTaste,
  type EngineeringBottleneck,
  type EngineeringReport,
} from './types.js';

export interface ProposeAppImprovementContext {
  report: EngineeringReport;
  taste: AppRsiTaste;
  targetDomain?: AppDomainId;
  previousFailures?: readonly string[];
  repoRoot?: string;
}

export interface ProposeAppImprovementResult {
  proposal: AppImprovementProposal;
  provider: 'gemini' | 'workers_ai' | 'deterministic';
  fallbackUsed: boolean;
}

export interface AppProposalProposer {
  propose(context: ProposeAppImprovementContext): Promise<ProposeAppImprovementResult>;
}

function readRepoGuidelineExcerpt(repoRoot: string, filename: string, maxChars: number): string {
  try {
    const p = path.join(repoRoot, filename);
    if (!fs.existsSync(p)) return '';
    return fs.readFileSync(p, 'utf-8').slice(0, maxChars);
  } catch {
    return '';
  }
}

export function buildAppProposalPrompts(ctx: ProposeAppImprovementContext): {
  systemPrompt: string;
  userPrompt: string;
} {
  const repoRoot = ctx.repoRoot ?? resolveRepoRoot();
  const geminiRules = readRepoGuidelineExcerpt(repoRoot, 'GEMINI.md', 3000);
  const tasteText = formatAppTasteForPrompt(ctx.taste);

  const systemPrompt = [
    '너는 라운드(portfolio-round, Astro + React + Cloudflare Pages + D1) 앱 전체의 수석 엔지니어링 RSI 설계자다.',
    '반드시 스키마에 맞는 JSON 객체 하나만 반환한다. 마크다운 설명이나 코드펜스 밖 텍스트를 붙이지 마라.',
    '',
    '[절대 준수 제약]',
    '1. 테스트를 건너뛰거나 약화하거나 예산 상한을 느슨하게 풀어 점수를 올리는 편법(Goodhart)은 절대 제안하지 않는다.',
    '2. 한 사이클은 1개 핵심 도메인과 최대 3개 병목에 집중해 변경 범위를 통제하고 롤백 가능하게 설계한다.',
    '3. 모든 UI/카피/보안 제안은 GEMINI.md 최소 요소 원칙과 AGENTS.md 한국어 규칙을 준수한다.',
    '',
    tasteText,
    '',
    geminiRules ? `[GEMINI.md 운영 및 UI 규칙]\n${geminiRules}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const allBottlenecks: readonly EngineeringBottleneck[] = Array.isArray(ctx.report.topBottlenecks)
    ? ctx.report.topBottlenecks
    : [];
  const filteredBottlenecks = ctx.targetDomain
    ? allBottlenecks.filter((b) => b.domain === ctx.targetDomain)
    : allBottlenecks;

  const compactContext = {
    generatedAt: ctx.report.generatedAt,
    git: ctx.report.git,
    targetDomainFilter: ctx.targetDomain ?? null,
    score: ctx.report.score,
    domainMatrix: ctx.report.domainMatrix,
    topBottlenecks:
      filteredBottlenecks.length > 0
        ? filteredBottlenecks.slice(0, 6)
        : allBottlenecks.slice(0, 6),
    bundleSummary: {
      available: ctx.report.bundle.available,
      totalClientJsGzipKb: Number((ctx.report.bundle.totalClientJsGzipBytes / 1024).toFixed(1)),
      largestClientChunk: ctx.report.bundle.largestClientChunk,
      totalWorkerGzipKb: Number((ctx.report.bundle.totalWorkerGzipBytes / 1024).toFixed(1)),
      budgetBreaches: ctx.report.bundle.budgetBreaches,
      workerNodeBuiltinLeaks: ctx.report.bundle.workerNodeBuiltinLeaks ?? [],
    },
    securityHeaders: ctx.report.staticAudit.securityHeaders,
    subDomainRsi: ctx.report.staticAudit.subDomainRsi,
  };

  const userParts = [
    '아래 앱 전체 엔지니어링 진단 리포트를 분석해 다음 1개 RSI 사이클 개선 계획 JSON을 작성하라.',
    '모든 필드는 strict 스키마이므로 허용 키 외 필드를 추가하지 마라.',
    '',
    '[허용 JSON 스키마]',
    '{',
    '  "cycleGoal": "5~200자 사이클 목표",',
    '  "targetDomain": "home | research_briefings | tools | investor_life | company_detail | pipeline | infra_security | app_wide",',
    '  "targetAxes": ["build_static | test_verification | performance_bundle | security_infra | seo_a11y_editorial | rsi_operations"],',
    '  "bottleneckIds": ["리포트 topBottlenecks의 id 배열"],',
    '  "rationale": "10~800자 근거",',
    '  "expectedMetricDeltas": ["예상 정량 변화 1~6개"],',
    '  "steps": [',
    '    { "step": 1, "action": "구체적 작업", "targetFiles": ["상대 경로"], "verification": "검증 명령 또는 기준" }',
    '  ],',
    '  "rollbackPlan": "실패 시 복구 방법",',
    '  "antiRegressionChecks": ["유지해야 할 회귀 방어 체크"]',
    '}',
    '',
    '[현재 진단 요약]',
    JSON.stringify(compactContext, null, 2),
  ];

  if (Array.isArray(ctx.previousFailures) && ctx.previousFailures.length > 0) {
    userParts.push(
      '',
      '[직전 제안 실패 사유]',
      ...ctx.previousFailures.map((f, i) => `${i + 1}. ${f}`),
    );
  }

  return {
    systemPrompt,
    userPrompt: userParts.join('\n'),
  };
}

/**
 * Zero-key deterministic proposer that converts measured report bottlenecks into a
 * structured, verifiable AppImprovementProposal suitable for offline or CI usage.
 */
export class DeterministicAppProposer implements AppProposalProposer {
  async propose(ctx: ProposeAppImprovementContext): Promise<ProposeAppImprovementResult> {
    const allBottlenecks: readonly EngineeringBottleneck[] = Array.isArray(
      ctx.report?.topBottlenecks,
    )
      ? ctx.report.topBottlenecks
      : [];
    const candidates: readonly EngineeringBottleneck[] = ctx.targetDomain
      ? allBottlenecks.filter((b) => b.domain === ctx.targetDomain)
      : allBottlenecks;

    const selected = (candidates.length > 0 ? candidates : allBottlenecks).slice(0, 3);

    if (selected.length === 0) {
      const proposal = AppImprovementProposalSchema.parse({
        cycleGoal: '검증된 기준선 대비 예산 상한 조이기와 E2E 회귀 검증 강화',
        targetDomain: ctx.targetDomain ?? 'app_wide',
        targetAxes: ['test_verification', 'rsi_operations'],
        bottleneckIds: ['budget_ratchet_opportunity'],
        rationale:
          '현재 보고서에 열린 병목이 없으므로 번들 크기와 정적 위생 예산을 한 단계 조이고 E2E 검증으로 회귀 방어선을 강화한다.',
        expectedMetricDeltas: [
          'app-engineering-budgets.json 예산 상한 1단계 강화',
          'Playwright E2E 전 시나리오 통과 확인',
        ],
        steps: [
          {
            step: 1,
            action: 'npm run rsi:app -- --ratchet --apply 로 현재 실측 기준에 맞춰 예산을 강화한다.',
            targetFiles: ['editorial/app-engineering-budgets.json'],
            verification: 'npm run rsi:app -- --verify --offline',
          },
          {
            step: 2,
            action: 'Playwright 데스크톱과 모바일 E2E 스위트를 실행해 회귀가 없음을 확인한다.',
            targetFiles: ['apps/web/e2e/public-flow.spec.ts', 'apps/web/e2e/tools-flow.spec.ts'],
            verification: 'npm run test:e2e',
          },
        ],
        rollbackPlan: 'git checkout -- editorial/app-engineering-budgets.json 으로 직전 예산 기준선으로 복원한다.',
        antiRegressionChecks: [
          'npm run lint 및 npm run typecheck 0 errors 유지',
          '전체 단위 테스트 수 감소 금지 및 억제 주석 증가 0건',
        ],
      });
      return { proposal, provider: 'deterministic', fallbackUsed: false };
    }

    const primary = selected[0]!;
    const targetDomain = ctx.targetDomain ?? primary.domain;
    const sameDomainExtras = selected.filter((b) => b.domain === targetDomain);
    const focusList = sameDomainExtras.length > 0 ? sameDomainExtras : [primary];
    const targetAxes = [...new Set(focusList.map((b) => b.axis))].slice(0, 4);

    const proposal = AppImprovementProposalSchema.parse({
      cycleGoal: sliceUtf16Safe(`${APP_DOMAIN_LABELS[targetDomain]} 핵심 병목 해소 (${primary.title})`, 200),
      targetDomain,
      targetAxes,
      bottleneckIds: focusList.map((b) => b.id),
      rationale: sliceUtf16Safe(
        focusList
          .map((b) =>
            b.evidence && b.evidence !== b.metric
              ? `[${b.severity}] ${b.title}: ${b.metric} (${b.evidence})`
              : `[${b.severity}] ${b.title}: ${b.metric}`,
          )
          .join(' / '),
        780,
      ),
      expectedMetricDeltas: focusList.map((b) =>
        sliceUtf16Safe(`${b.title} 해소 (${b.metric} -> 정상 기준 충족)`, 200),
      ),
      steps: focusList.map((b, idx) => ({
        step: idx + 1,
        action: sliceUtf16Safe(b.recommendedAction, 290),
        targetFiles: b.targetFiles.length > 0 ? b.targetFiles.slice(0, 10) : ['apps/web/package.json'],
        verification: 'npm run rsi:app -- --verify --offline',
      })),
      rollbackPlan:
        '개선 커밋 전 git diff 범위만 되돌리고 npm run rsi:app -- --verify --offline 로 기준선 복원을 확인한다.',
      antiRegressionChecks: [
        'npm run lint && npm run typecheck && npm test && npm run build 전부 통과',
        'editorial/app-engineering-budgets.json 예산 완화 금지 및 억제 주석 증가 0건',
        '기존 단위 테스트 개수 감소 금지 및 E2E 핵심 플로우 유지',
      ],
    });

    return { proposal, provider: 'deterministic', fallbackUsed: false };
  }
}

export interface AppLlmProposerConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  cloudflareAccountId?: string;
  cloudflareWorkersAiToken?: string;
  cloudflareWorkersAiModel?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  allowDeterministicFallback?: boolean;
}

class AppProposerQuotaError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AppProposerQuotaError';
    this.status = status;
  }
}

const MAX_PROPOSER_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_PROPOSER_ERROR_BYTES = 16 * 1024;

function hasLoneSurrogate(input: string): boolean {
  if (typeof input !== 'string') return false;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function sliceUtf8BytesSafe(input: string, maxBytes: number): string {
  if (typeof input !== 'string') return '';
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return '';
  const limit = Math.floor(maxBytes);
  if (Buffer.byteLength(input, 'utf-8') <= limit) return input;
  let bytes = 0;
  let endIdx = 0;
  for (const ch of input) {
    const chBytes = Buffer.byteLength(ch, 'utf-8');
    if (bytes + chBytes > limit) break;
    bytes += chBytes;
    endIdx += ch.length;
  }
  return input.slice(0, endIdx);
}

function trimIncompleteUtf8Tail(buf: Uint8Array): Uint8Array {
  let end = buf.byteLength;
  let contCount = 0;
  while (end > 0 && contCount < 3 && (buf[end - 1]! & 0xc0) === 0x80) {
    end -= 1;
    contCount += 1;
  }
  if (end === 0) return buf;
  const lead = buf[end - 1]!;
  let expectedLen: number;
  if ((lead & 0x80) === 0) expectedLen = 1;
  else if ((lead & 0xe0) === 0xc0) expectedLen = 2;
  else if ((lead & 0xf0) === 0xe0) expectedLen = 3;
  else if ((lead & 0xf8) === 0xf0) expectedLen = 4;
  else return buf.subarray(0, end - 1);
  const actualLen = buf.byteLength - (end - 1);
  return actualLen < expectedLen ? buf.subarray(0, end - 1) : buf;
}

function redactSecret(text: string, secret: string): string {
  const safeText = typeof text === 'string' ? text : String(text ?? '');
  let out = safeText
    .replace(/(Authorization\s*:\s*Bearer\s+)[^\s"',;]+/gi, '$1***')
    .replace(/(x-goog-api-key\s*:\s*)[^\s"',;]+/gi, '$1***')
    .replace(/(key=)[^&\s"'`]+/gi, '$1***');
  if (typeof secret !== 'string' || secret.length < 6) return out;
  out = out.split(secret).join('***');
  try {
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret) out = out.split(encoded).join('***');
  } catch {
    // Ignore lone-surrogate URIError while keeping raw secret redacted
  }
  return out;
}

async function readResponseBounded(res: Response, maxBytes: number): Promise<string> {
  if (!res) return '';
  if (res.body && res.body.locked) {
    throw new Error('Response body stream is already locked');
  }
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await res.body?.cancel().catch(() => {});
    return '';
  }
  const limit = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    return sliceUtf8BytesSafe(text, limit);
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  try {
    reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const remaining = limit - total;
      if (remaining <= 0) {
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader?.releaseLock();
  }
  const combined = Buffer.concat(
    chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)),
  );
  const finalBuf = truncated ? trimIncompleteUtf8Tail(combined) : combined;
  return Buffer.from(finalBuf.buffer, finalBuf.byteOffset, finalBuf.byteLength).toString('utf-8');
}

export class GeminiWithWorkersAiAppProposer implements AppProposalProposer {
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;
  private readonly cfAccountId: string;
  private readonly cfToken: string;
  private readonly cfModel: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly allowDeterministicFallback: boolean;
  private readonly deterministic = new DeterministicAppProposer();

  constructor(config: AppLlmProposerConfig = {}) {
    this.geminiApiKey = (config.geminiApiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    this.geminiModel = (config.geminiModel ?? process.env.GEMINI_MODEL ?? '').trim() || 'gemini-2.5-flash';
    this.cfAccountId = (config.cloudflareAccountId ?? process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
    this.cfToken = (
      config.cloudflareWorkersAiToken ??
      process.env.CLOUDFLARE_WORKERS_AI_TOKEN ??
      ''
    ).trim();
    this.cfModel =
      (
        config.cloudflareWorkersAiModel ??
        process.env.CLOUDFLARE_WORKERS_AI_MODEL ??
        ''
      ).trim() || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
    this.fetchFn = config.fetchFn ?? fetch;
    this.timeoutMs = resolvePositiveTimeoutMs(config.timeoutMs, 45_000, 300_000);
    this.allowDeterministicFallback = config.allowDeterministicFallback ?? true;
  }

  private async callGemini(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<AppImprovementProposal> {
    if (/[\r\n\0]/.test(this.geminiApiKey)) {
      throw new Error('Invalid Gemini API key: control characters are not allowed');
    }
    if (!isValidGeminiModelName(this.geminiModel)) {
      throw new Error(`Invalid Gemini model identifier: ${this.geminiModel}`);
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.geminiModel)}:generateContent`;
    let res: Response;
    try {
      res = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.geminiApiKey,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const msg = redactSecret(err instanceof Error ? err.message : String(err), this.geminiApiKey);
      throw new AppProposerQuotaError(`Gemini network/timeout error: ${msg}`, 504);
    }

    if ([408, 429, 500, 502, 503, 504].includes(res.status)) {
      await res.body?.cancel().catch(() => {});
      throw new AppProposerQuotaError(`Gemini HTTP ${res.status}`, res.status);
    }
    if (!res.ok) {
      const body = await readResponseBounded(res, MAX_PROPOSER_ERROR_BYTES);
      throw new Error(
        `Gemini API error (${res.status}): ${sliceUtf16Safe(redactSecret(body, this.geminiApiKey), 300)}`,
      );
    }

    const json = JSON.parse(await readResponseBounded(res, MAX_PROPOSER_RESPONSE_BYTES)) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    } | null;
    const rawParts = json?.candidates?.[0]?.content?.parts;
    const parts = Array.isArray(rawParts) ? rawParts : [];
    const nonThoughtText = parts
      .filter((p) => p && typeof p === 'object' && !p.thought && typeof p.text === 'string')
      .map((p) => p.text!)
      .join('');
    const rawText =
      nonThoughtText ||
      parts
        .filter((p) => p && typeof p === 'object' && typeof p.text === 'string')
        .map((p) => p.text!)
        .join('');
    const parsed = JSON.parse(extractJsonString(rawText));
    return AppImprovementProposalSchema.parse(parsed);
  }

  private async callWorkersAi(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<AppImprovementProposal> {
    if (!this.cfAccountId || !this.cfToken) {
      throw new Error(
        'Cloudflare Workers AI fallback credentials not configured',
      );
    }
    if (/[\r\n\0]/.test(this.cfToken) || /[\s\r\n\0]/.test(this.cfAccountId) || hasLoneSurrogate(this.cfAccountId)) {
      throw new Error('Invalid Cloudflare Workers AI credentials: control characters or malformed account ID');
    }
    if (
      !this.cfModel ||
      /[\s?#\\%]|^\//u.test(this.cfModel) ||
      /\p{Cc}/u.test(this.cfModel) ||
      /\.\./.test(this.cfModel)
    ) {
      throw new Error(`Invalid Cloudflare Workers AI model identifier: ${this.cfModel}`);
    }
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.cfAccountId)}/ai/run/${this.cfModel}`;
    let res: Response;
    try {
      res = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.cfToken}`,
        },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
          max_tokens: 3000,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const msg = redactSecret(err instanceof Error ? err.message : String(err), this.cfToken);
      throw new Error(`Cloudflare Workers AI network/timeout error: ${msg}`, { cause: err });
    }

    if (!res.ok) {
      const body = await readResponseBounded(res, MAX_PROPOSER_ERROR_BYTES);
      throw new Error(
        `Cloudflare Workers AI error (${res.status}): ${sliceUtf16Safe(redactSecret(body, this.cfToken), 300)}`,
      );
    }

    const json = JSON.parse(await readResponseBounded(res, MAX_PROPOSER_RESPONSE_BYTES)) as {
      result?: { response?: string | Record<string, unknown> };
    } | null;
    const rawResp = json?.result?.response;
    if (rawResp === undefined || rawResp === null || (typeof rawResp === 'string' && !rawResp.trim())) {
      throw new Error('Cloudflare Workers AI returned empty response payload');
    }
    const parsed =
      typeof rawResp === 'string' ? JSON.parse(extractJsonString(rawResp)) : rawResp;
    return AppImprovementProposalSchema.parse(parsed);
  }

  async propose(ctx: ProposeAppImprovementContext): Promise<ProposeAppImprovementResult> {
    const { systemPrompt, userPrompt } = buildAppProposalPrompts(ctx);

    if (this.geminiApiKey) {
      try {
        const proposal = await this.callGemini(systemPrompt, userPrompt);
        return { proposal, provider: 'gemini', fallbackUsed: false };
      } catch (geminiErr) {
        if (this.cfAccountId && this.cfToken) {
          try {
            const proposal = await this.callWorkersAi(systemPrompt, userPrompt);
            return { proposal, provider: 'workers_ai', fallbackUsed: true };
          } catch (cfErr) {
            if (this.allowDeterministicFallback) {
              const fallback = await this.deterministic.propose(ctx);
              return { ...fallback, fallbackUsed: true };
            }
            throw cfErr;
          }
        }
        if (this.allowDeterministicFallback) {
          const fallback = await this.deterministic.propose(ctx);
          return { ...fallback, fallbackUsed: true };
        }
        throw geminiErr;
      }
    }

    if (this.cfAccountId && this.cfToken) {
      try {
        const proposal = await this.callWorkersAi(systemPrompt, userPrompt);
        return { proposal, provider: 'workers_ai', fallbackUsed: true };
      } catch (err) {
        if (this.allowDeterministicFallback) {
          const fallback = await this.deterministic.propose(ctx);
          return { ...fallback, fallbackUsed: true };
        }
        throw err;
      }
    }

    if (this.allowDeterministicFallback) {
      return this.deterministic.propose(ctx);
    }

    throw new Error('No AI API key configured for app RSI proposer');
  }
}

export function formatAppProposalMarkdown(
  result: ProposeAppImprovementResult,
  generatedAt = new Date().toISOString(),
): string {
  const { proposal } = result;
  const lines: string[] = [
    '# 다음 앱 단위 RSI 개선 제안서',
    '',
    `생성 시각 ${generatedAt} / 생성기 ${result.provider}${result.fallbackUsed ? ' (폴백)' : ''} / 대상 도메인 ${APP_DOMAIN_LABELS[proposal.targetDomain]}`,
    '',
    '## 사이클 목표와 근거',
    '',
    `**${proposal.cycleGoal}**`,
    '',
    proposal.rationale,
    '',
    `- 대상 축: ${proposal.targetAxes.join(', ')}`,
    `- 연결 병목 ID: ${proposal.bottleneckIds.map((id) => `\`${id}\``).join(', ')}`,
    '',
    '## 기대 지표 변화',
    '',
    ...proposal.expectedMetricDeltas.map((d) => `- ${d}`),
    '',
    '## 실행 단계',
    '',
  ];

  for (const s of proposal.steps) {
    lines.push(
      `### ${s.step}단계`,
      '',
      `- 작업: ${s.action}`,
      `- 대상 파일: ${s.targetFiles.map((f) => `\`${f}\``).join(', ')}`,
      `- 검증: \`${s.verification}\``,
      '',
    );
  }

  lines.push(
    '## 회귀 방어와 롤백 계획',
    '',
    `- 롤백 방법: ${proposal.rollbackPlan}`,
    ...proposal.antiRegressionChecks.map((c) => `- 회귀 방어: ${c}`),
    '',
  );

  return lines.join('\n');
}

export function writeAppProposalFiles(
  result: ProposeAppImprovementResult,
  repoRoot = resolveRepoRoot(),
): { jsonPath: string; mdPath: string } {
  const dir = getEngineeringReportsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });
  const generatedAt = new Date().toISOString();
  const jsonPath = path.join(dir, 'latest-proposal.json');
  const mdPath = path.join(dir, 'latest-proposal.md');

  writeFileAtomicUtf8(jsonPath, `${JSON.stringify({ generatedAt, ...result }, null, 2)}\n`);
  writeFileAtomicUtf8(mdPath, formatAppProposalMarkdown(result, generatedAt));
  return { jsonPath, mdPath };
}
