import fs from 'node:fs';
import path from 'node:path';
import { extractJsonString } from '../../packages/pipeline/src/ai/llm-client.js';
import {
  isValidGeminiModelName,
  resolvePositiveTimeoutMs,
  sliceUtf16Safe,
} from '../../packages/pipeline/src/filter/url-safety.js';
import {
  formatTasteProfileForPrompt,
  type EditorialTasteProfile,
} from '../../packages/pipeline/src/ai/taste-profile.js';
import {
  formatRejectedProposalsForPrompt,
  getPipelineReportsDir,
  resolveRepoRoot,
  writeFileAtomicUtf8,
} from './state.js';
import {
  PIPELINE_AXIS_LABELS,
  PipelineImprovementProposalSchema,
  type PipelineDiagnosisReport,
  type PipelineImprovementProposal,
  type PipelineRsiState,
} from './types.js';

export interface ProposePipelineContext {
  report: PipelineDiagnosisReport;
  tasteProfile: EditorialTasteProfile | null;
  state: PipelineRsiState;
  previousFailures?: readonly string[];
  repoRoot?: string;
}

export interface ProposePipelineResult {
  proposal: PipelineImprovementProposal;
  provider: 'gemini' | 'workers_ai' | 'deterministic';
  fallbackUsed: boolean;
}

export interface PipelineProposer {
  propose(context: ProposePipelineContext): Promise<ProposePipelineResult>;
}

export function buildPipelineProposalPrompts(ctx: ProposePipelineContext): {
  systemPrompt: string;
  userPrompt: string;
} {
  const tasteText = ctx.tasteProfile
    ? formatTasteProfileForPrompt(ctx.tasteProfile, {
        axisScope: 'writing_only',
        maxChoices: 5,
        maxHypotheses: 6,
        maxChars: 2400,
      })
    : '';
  const rejectedText = formatRejectedProposalsForPrompt(ctx.state);

  const systemPrompt = [
    '너는 라운드(portfolio-round) 글생성·2차 연쇄 리서치 파이프라인(packages/pipeline)의 수석 RSI 아키텍트다.',
    '반드시 허용 스키마에 맞는 순수 JSON 객체 하나만 반환한다. 설명이나 코드펜스 외 텍스트를 붙이지 마라.',
    '',
    '[절대 준수 제약]',
    '1. 테스트나 골든 벤치마크, 예산 하한을 약화해 점수를 올리는 Goodhart 편법을 절대 제안하지 않는다.',
    '2. 한 사이클은 최대 3개 핵심 병목에 집중하고 변경 범위와 롤백 절차를 명확히 설계한다.',
    '3. 모든 문체·제목·프롬프트 제안은 AGENTS.md 금지 목록과 비대필 리서치 조수 원칙을 엄격히 지킨다.',
    '',
    tasteText,
    rejectedText,
  ]
    .filter(Boolean)
    .join('\n\n');

  const compactDiagnosis = {
    generatedAt: ctx.report.generatedAt,
    score: ctx.report.score,
    golden: ctx.report.golden,
    prefilter: ctx.report.prefilter,
    editorialStyle: ctx.report.editorialStyle,
    tasteWiring: ctx.report.tasteWiring,
    feedbackLoop: ctx.report.feedbackLoop,
    topBottlenecks: ctx.report.topBottlenecks.slice(0, 6),
  };

  const userParts = [
    '아래 글생성 파이프라인 진단 결과를 분석해 다음 1개 RSI 개선 사이클 제안 JSON을 작성하라.',
    '모든 객체는 strict 스키마이므로 허용 키 외 필드를 추가하지 마라.',
    '',
    '[허용 JSON 스키마]',
    '{',
    '  "cycleGoal": "5~200자 사이클 목표",',
    '  "targetAxes": ["golden_gates | prefilter_signal | editorial_style | taste_wiring | feedback_loop | pipeline_tests"],',
    '  "bottleneckIds": ["진단 topBottlenecks의 id 배열"],',
    '  "rationale": "10~800자 근거",',
    '  "expectedMetricDeltas": ["예상 정량 변화 1~6개"],',
    '  "steps": [',
    '    { "step": 1, "action": "구체적 작업", "targetFiles": ["상대 경로"], "verification": "검증 명령" }',
    '  ],',
    '  "tasteActions": ["taste-profile.json 승격·압축·수정 로그 반영 명령 0~6개"],',
    '  "rollbackPlan": "실패 시 복구 방법",',
    '  "antiRegressionChecks": ["유지해야 할 회귀 방어 체크"]',
    '}',
    '',
    '[현재 파이프라인 진단 요약]',
    JSON.stringify(compactDiagnosis, null, 2),
  ];

  if (ctx.previousFailures && ctx.previousFailures.length > 0) {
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
 * Zero-key deterministic proposer that converts measured pipeline bottlenecks,
 * pending briefing_edit_logs, and promotable hypotheses into a verifiable cycle plan.
 */
export class DeterministicPipelineProposer implements PipelineProposer {
  async propose(ctx: ProposePipelineContext): Promise<ProposePipelineResult> {
    const selected = ctx.report.topBottlenecks.slice(0, 3);
    const tasteActions: string[] = [];

    if (ctx.report.feedbackLoop.pendingEditLogCount > 0) {
      tasteActions.push(
        `npm run rsi:pipeline -- --extract-edits --local --apply (미처리 수정 로그 ${ctx.report.feedbackLoop.pendingEditLogCount}건 반영)`,
      );
    }
    if (ctx.report.feedbackLoop.promotableHypothesisCount > 0) {
      tasteActions.push(
        `npm run rsi:pipeline -- --promote --all-ready (승격 가능 가설 ${ctx.report.feedbackLoop.promotableHypothesisCount}건 승격)`,
      );
    }
    if (ctx.report.tasteWiring.needsCompression) {
      tasteActions.push(
        `npm run rsi:pipeline -- --compress-taste --apply (choiceLog ${ctx.report.tasteWiring.choiceLogCount}건 압축)`,
      );
    }

    if (selected.length === 0) {
      const proposal = PipelineImprovementProposalSchema.parse({
        cycleGoal: '글생성 파이프라인 회귀 검증 유지와 신규 수정 로그 정기 반영',
        targetAxes: ['feedback_loop', 'taste_wiring'],
        bottleneckIds: ['pipeline_steady_state_maintenance'],
        rationale:
          '현재 골든 벤치마크, 2단계 프리필터, AGENTS 문체 게이트, 취향 배선이 모두 기준선을 충족한다. 다음 사이클에서는 운영자 수정 로그 추출과 파이프라인 단위 테스트 회귀 점검을 정기 실행한다.',
        expectedMetricDeltas: [
          '골든 벤치마크 100% 및 공개 필드 격리 0건 유지',
          '신규 briefing_edit_logs 미처리 0건 상태 유지',
        ],
        steps: [
          {
            step: 1,
            action:
              '로컬 또는 원격 briefing_edit_logs에서 신규 수정 diff 후보를 추출해 editorial/taste-profile.json 반영 여부를 점검한다.',
            targetFiles: ['editorial/taste-profile.json', 'editorial/pipeline-rsi-state.json'],
            verification: 'npm run rsi:pipeline -- --extract-edits --local',
          },
          {
            step: 2,
            action: '전체 파이프라인 하드 게이트와 단위 테스트를 실행해 회귀가 없음을 확인한다.',
            targetFiles: ['packages/pipeline/src/ai/gates.ts', 'packages/pipeline/src/ai/prompts.ts'],
            verification: 'npm run rsi:pipeline -- --verify --record-cycle --update-report',
          },
        ],
        tasteActions,
        rollbackPlan:
          '실패 시 --cycle 자동 스냅샷 롤백 또는 git checkout -- editorial/taste-profile.json editorial/pipeline-rsi-state.json 으로 복원한다.',
        antiRegressionChecks: [
          'npm run typecheck --workspace=packages/pipeline && npm test --workspace=packages/pipeline 통과',
          'editorial/taste-profile.json 스키마 검증 및 writing_only UI 누출 0건 유지',
        ],
      });
      return { proposal, provider: 'deterministic', fallbackUsed: false };
    }

    const primary = selected[0]!;
    const targetAxes = [...new Set(selected.map((b) => b.axis))].slice(0, 4);

    const proposal = PipelineImprovementProposalSchema.parse({
      cycleGoal: sliceUtf16Safe(
        `${PIPELINE_AXIS_LABELS[primary.axis]} 핵심 병목 해소 (${primary.title})`,
        200,
      ),
      targetAxes,
      bottleneckIds: selected.map((b) => b.id),
      rationale: sliceUtf16Safe(
        selected
          .map((b) => `[${b.severity}] ${b.title} (${b.metric})`)
          .join(' / '),
        780,
      ),
      expectedMetricDeltas: selected.map((b) =>
        sliceUtf16Safe(`${b.title} 해소 (${b.metric} -> 기준선 충족)`, 200),
      ),
      steps: selected.map((b, idx) => ({
        step: idx + 1,
        action: sliceUtf16Safe(b.recommendedAction, 290),
        targetFiles:
          b.targetFiles.length > 0 ? b.targetFiles.slice(0, 10) : ['packages/pipeline/src/run-pipeline.ts'],
        verification: 'npm run rsi:pipeline -- --verify',
      })),
      tasteActions,
      rollbackPlan:
        '하드 게이트 실패 또는 점수 하락 시 스냅샷 자동 롤백으로 editorial/taste-profile.json과 리포트를 직전 상태로 복원한다.',
      antiRegressionChecks: [
        '골든 벤치마크 100% 통과 및 공개 prose 필드 빈 문자열 격리 유지',
        'AGENTS.md 문체 감사 오탐 0건 및 2단계/3단계 취향 배선 유지',
        'packages/pipeline 타입체크 및 단위 테스트 전부 통과',
      ],
    });

    return { proposal, provider: 'deterministic', fallbackUsed: false };
  }
}

export interface PipelineLlmProposerConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  cloudflareAccountId?: string;
  cloudflareWorkersAiToken?: string;
  cloudflareWorkersAiModel?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  allowDeterministicFallback?: boolean;
}

class PipelineProposerQuotaError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'PipelineProposerQuotaError';
    this.status = status;
  }
}

const MAX_PROPOSER_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_PROPOSER_ERROR_BYTES = 16 * 1024;

function hasLoneSurrogate(input: string): boolean {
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
  if (typeof input !== 'string' || !Number.isFinite(maxBytes) || maxBytes <= 0) return '';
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
  if (!res || typeof res !== 'object') return '';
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

export class GeminiWithWorkersAiPipelineProposer implements PipelineProposer {
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;
  private readonly cfAccountId: string;
  private readonly cfToken: string;
  private readonly cfModel: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly allowDeterministicFallback: boolean;
  private readonly deterministic = new DeterministicPipelineProposer();

  constructor(config: PipelineLlmProposerConfig = {}) {
    const safeConfig: PipelineLlmProposerConfig =
      config && typeof config === 'object' ? config : {};
    const strOrEnv = (val: unknown, envVal: string | undefined): string =>
      (typeof val === 'string' ? val : (envVal ?? '')).trim();
    this.geminiApiKey = strOrEnv(safeConfig.geminiApiKey, process.env.GEMINI_API_KEY);
    this.geminiModel = strOrEnv(safeConfig.geminiModel, process.env.GEMINI_MODEL) || 'gemini-2.5-flash';
    this.cfAccountId = strOrEnv(safeConfig.cloudflareAccountId, process.env.CLOUDFLARE_ACCOUNT_ID);
    this.cfToken = strOrEnv(
      safeConfig.cloudflareWorkersAiToken,
      process.env.CLOUDFLARE_WORKERS_AI_TOKEN,
    );
    this.cfModel =
      strOrEnv(safeConfig.cloudflareWorkersAiModel, process.env.CLOUDFLARE_WORKERS_AI_MODEL) ||
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
    this.fetchFn = safeConfig.fetchFn ?? fetch;
    this.timeoutMs = resolvePositiveTimeoutMs(safeConfig.timeoutMs, 45_000, 300_000);
    this.allowDeterministicFallback = safeConfig.allowDeterministicFallback ?? true;
  }

  private async callGemini(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<PipelineImprovementProposal> {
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
      throw new PipelineProposerQuotaError(`Gemini network/timeout error: ${msg}`, 504);
    }

    if ([408, 429, 500, 502, 503, 504].includes(res.status)) {
      await res.body?.cancel().catch(() => {});
      throw new PipelineProposerQuotaError(`Gemini HTTP ${res.status}`, res.status);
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
    const nonThought = parts
      .filter((p): p is { text: string; thought?: boolean } =>
        Boolean(p && typeof p === 'object' && !p.thought && typeof p.text === 'string'),
      )
      .map((p) => p.text)
      .join('');
    const rawText =
      nonThought ||
      parts
        .filter((p): p is { text: string } =>
          Boolean(p && typeof p === 'object' && typeof p.text === 'string'),
        )
        .map((p) => p.text)
        .join('');
    if (!rawText.trim()) {
      throw new Error('Gemini returned empty text payload');
    }
    return PipelineImprovementProposalSchema.parse(JSON.parse(extractJsonString(rawText)));
  }

  private async callWorkersAi(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<PipelineImprovementProposal> {
    if (!this.cfAccountId || !this.cfToken) {
      throw new Error('Cloudflare Workers AI fallback credentials not configured');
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
    let res: Response | undefined;
    let cfNetworkErrMsg: string | null = null;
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
      cfNetworkErrMsg = redactSecret(
        err instanceof Error ? err.message : String(err),
        this.cfToken,
      );
    }
    if (cfNetworkErrMsg !== null || !res) {
      throw new Error(`Cloudflare Workers AI network/timeout error: ${cfNetworkErrMsg ?? 'unknown'}`);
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
    const parsed = typeof rawResp === 'string' ? JSON.parse(extractJsonString(rawResp)) : rawResp;
    return PipelineImprovementProposalSchema.parse(parsed);
  }

  async propose(ctx: ProposePipelineContext): Promise<ProposePipelineResult> {
    const { systemPrompt, userPrompt } = buildPipelineProposalPrompts(ctx);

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
              const fb = await this.deterministic.propose(ctx);
              return { ...fb, fallbackUsed: true };
            }
            throw cfErr;
          }
        }
        if (this.allowDeterministicFallback) {
          const fb = await this.deterministic.propose(ctx);
          return { ...fb, fallbackUsed: true };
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
          const fb = await this.deterministic.propose(ctx);
          return { ...fb, fallbackUsed: true };
        }
        throw err;
      }
    }

    if (this.allowDeterministicFallback) {
      return this.deterministic.propose(ctx);
    }

    throw new Error('No AI API key configured for pipeline RSI proposer');
  }
}

export function formatPipelineProposalMarkdown(
  result: ProposePipelineResult,
  generatedAt = new Date().toISOString(),
): string {
  const { proposal } = result;
  const lines: string[] = [
    '# 다음 글생성 파이프라인 RSI 개선 제안서',
    '',
    `생성 시각 ${generatedAt} / 생성기 ${result.provider}${result.fallbackUsed ? ' (폴백)' : ''}`,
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

  if (proposal.tasteActions.length > 0) {
    lines.push('## 취향 프로필 연동 작업', '', ...proposal.tasteActions.map((a) => `- ${a}`), '');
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

export function writePipelineProposalFiles(
  result: ProposePipelineResult,
  repoRoot = resolveRepoRoot(),
): { jsonPath: string; mdPath: string } {
  const dir = getPipelineReportsDir(repoRoot);
  fs.mkdirSync(dir, { recursive: true });
  const generatedAt = new Date().toISOString();
  const jsonPath = path.join(dir, 'latest-proposal.json');
  const mdPath = path.join(dir, 'latest-proposal.md');
  writeFileAtomicUtf8(jsonPath, `${JSON.stringify({ generatedAt, ...result }, null, 2)}\n`);
  writeFileAtomicUtf8(mdPath, formatPipelineProposalMarkdown(result, generatedAt));
  return { jsonPath, mdPath };
}
