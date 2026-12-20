import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  DeclarativeLifeEventSchema,
  type DeclarativeLifeEvent,
} from '../../apps/web/src/lib/investor-life/generated-events.js';
import {
  ChoiceStatDeltaOverrideSchema,
  InvestorLifeTuningSchema,
  type InvestorLifeTuningConfig,
} from '../../apps/web/src/lib/investor-life/tuning.js';
import { extractJsonString } from '../../packages/pipeline/src/ai/llm-client.js';
import {
  isValidGeminiModelName,
  resolvePositiveTimeoutMs,
  sliceUtf16Safe,
} from '../../packages/pipeline/src/filter/url-safety.js';
import type { DiagnosisReport } from './evaluator.js';
import { formatTasteForPrompt, resolveRepoRoot, type InvestorLifeTaste } from './taste.js';

export { extractJsonString };

export const TuningPatchSchema = z
  .object({
    statScaling: z
      .object({
        under60Factor: z.number().min(0.4).max(1.0).optional(),
        band60_69Factor: z.number().min(0.3).max(0.85).optional(),
        band70_77Factor: z.number().min(0.15).max(0.6).optional(),
        band78_84Factor: z.number().min(0.08).max(0.4).optional(),
        band85_91MinRawDelta: z.number().int().min(4).max(12).optional(),
        band92PlusMinRawDelta: z.number().int().min(6).max(16).optional(),
      })
      .strict()
      .optional(),
    incomeDamping: z
      .object({
        thresholdMan: z.number().int().min(5000).max(18000).optional(),
        ratio: z.number().min(0.2).max(0.95).optional(),
      })
      .strict()
      .optional(),
    eventWeightOverrides: z.record(z.string(), z.number().min(0.25).max(3.0)).optional(),
    choiceStatOverrides: z.record(z.string(), ChoiceStatDeltaOverrideSchema).optional(),
  })
  .strict();

export const ImprovementPatchProposalSchema = z
  .object({
    rationale: z.string().trim().min(5).max(500),
    targetAxes: z.array(z.string().trim().min(1)).min(1).max(5),
    tuningPatch: TuningPatchSchema.optional(),
    newEvents: z.array(DeclarativeLifeEventSchema).max(2).default([]),
  })
  .strict();

export type TuningPatch = z.infer<typeof TuningPatchSchema>;
export type ImprovementPatchProposal = z.infer<typeof ImprovementPatchProposalSchema>;

export interface ProposePatchContext {
  round: number;
  maxRounds: number;
  diagnosis: DiagnosisReport;
  currentTuning: InvestorLifeTuningConfig;
  currentGeneratedEvents: readonly DeclarativeLifeEvent[];
  taste: InvestorLifeTaste;
  previousFailures: readonly string[];
  repoRoot?: string;
}

export interface ProposePatchResult {
  proposal: ImprovementPatchProposal;
  provider: 'gemini' | 'workers_ai' | 'mock';
  fallbackUsed: boolean;
}

export interface PatchProposer {
  propose(context: ProposePatchContext): Promise<ProposePatchResult>;
}

export function mergeTuningPatch(
  base: InvestorLifeTuningConfig,
  patch: TuningPatch | undefined,
): InvestorLifeTuningConfig {
  if (!patch) return base;
  const merged = {
    version: base.version + 1,
    statScaling: {
      ...base.statScaling,
      ...(patch.statScaling ?? {}),
    },
    incomeDamping: {
      ...base.incomeDamping,
      ...(patch.incomeDamping ?? {}),
    },
    eventWeightOverrides: {
      ...base.eventWeightOverrides,
      ...(patch.eventWeightOverrides ?? {}),
    },
    choiceStatOverrides: {
      ...base.choiceStatOverrides,
      ...(patch.choiceStatOverrides ?? {}),
    },
  };
  return InvestorLifeTuningSchema.parse(merged);
}

export function mergeGeneratedEvents(
  base: readonly DeclarativeLifeEvent[],
  additions: readonly DeclarativeLifeEvent[],
): DeclarativeLifeEvent[] {
  const safeBase: readonly DeclarativeLifeEvent[] = Array.isArray(base) ? base : [];
  const safeAdditions: readonly DeclarativeLifeEvent[] = Array.isArray(additions) ? additions : [];
  if (safeAdditions.length === 0) return [...safeBase];
  const byId = new Map<string, DeclarativeLifeEvent>();
  for (const ev of safeBase) {
    if (ev && typeof ev.id === 'string') byId.set(ev.id, ev);
  }
  for (const add of safeAdditions) {
    if (add && typeof add.id === 'string') byId.set(add.id, add);
  }
  return [...byId.values()];
}

function readAgentsWritingRules(repoRoot: string): string {
  try {
    const p = path.join(repoRoot, 'AGENTS.md');
    if (!fs.statSync(p).isFile()) return '';
    return sliceUtf16Safe(fs.readFileSync(p, 'utf-8'), 4500);
  } catch {
    return '';
  }
}

export function buildPatchPrompts(ctx: ProposePatchContext): {
  systemPrompt: string;
  userPrompt: string;
} {
  const repoRoot = ctx.repoRoot ?? resolveRepoRoot();
  const agentsRules = readAgentsWritingRules(repoRoot);
  const tasteText = formatTasteForPrompt(ctx.taste);

  const systemPrompt = [
    '너는 투자 인생 시뮬레이션(/investor-life) v4.0(0~132세, 1900~2160년)의 밸런스·딜레마·사건 풀을 개선하는 수석 시스템 디자이너다.',
    '반드시 JSON 객체 하나만 반환한다. 설명 문장이나 코드펜스 외 텍스트를 붙이지 마라.',
    '',
    '[절대 준수 제약]',
    '1. 선언형 패치(tuningPatch, newEvents 최대 2개)만 제안한다.',
    '2. newEvents의 id는 반드시 "gen_" 접두사로 시작하고, choices는 3~5개(조건 없는 선택지 최소 3개)여야 한다.',
    '3. 시대 고증 엄수: 1900~2026년 역사 구간에 존재하지 않는 용어(ISA, 코인, 스마트폰, 앱, 유튜브, 영끌, 월배당, 기초연금 등)가 해당 연도 이전에 나올 수 없도록 minYear를 정확히 설정하거나 보편 용어를 쓴다.',
    '4. 제목·선택지·마일스톤에 장식 기호(—, :, ·, 작은따옴표)와 S~D등급 표현, AGENTS.md 금지 표현을 절대 쓰지 않는다.',
    '5. choiceStatOverrides는 가급적 비워 두고(필요 시 존재하는 "eventId:choiceId" 형식, 각 스탯 보정 -8..+8 정수 범위), 이벤트 트레이드오프와 가중치 중심으로 균형을 맞춘다.',
    '6. eventWeightOverrides 값은 0.25..3.0 범위만 허용된다.',
    '',
    tasteText,
    '',
    agentsRules ? `[AGENTS.md 한국어 문체 규칙]\n${agentsRules}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const compactDiagnosis = {
    round: `${ctx.round}/${ctx.maxRounds}`,
    fitness: ctx.diagnosis.fitness,
    metrics: ctx.diagnosis.metrics,
    v4BottleneckSnapshot: {
      debtWealthBandRatePct: ctx.diagnosis.metrics.debtWealthBandRatePct,
      seniorOnsetDebtCount: ctx.diagnosis.metrics.seniorOnsetDebtCount,
      lifeAxisMaxSharePct: ctx.diagnosis.metrics.lifeAxisMaxSharePct,
      lifeAxisMinSharePct: ctx.diagnosis.metrics.lifeAxisMinSharePct,
      lifeAxisNormalizedEntropy: ctx.diagnosis.metrics.lifeAxisNormalizedEntropy,
      lowEntropyEventCount: ctx.diagnosis.metrics.lowEntropyEventCount,
      lowJsdEventCount: ctx.diagnosis.metrics.lowJsdEventCount,
      choiceContextMismatchCount: ctx.diagnosis.metrics.choiceContextMismatchCount,
      obviousDilemmaEventCount: ctx.diagnosis.metrics.obviousDilemmaEventCount,
      outcomeConsistencyErrorCount: ctx.diagnosis.metrics.outcomeConsistencyErrorCount,
      ledgerConsistencyErrorCount: ctx.diagnosis.metrics.ledgerConsistencyErrorCount,
      storyImmersionErrorCount: ctx.diagnosis.metrics.storyImmersionErrorCount,
    },
    topBottlenecks: ctx.diagnosis.topBottlenecks,
    topSkewedEvents: ctx.diagnosis.skewedEvents.slice(0, 8),
    topLowEntropyEvents: ctx.diagnosis.lowEntropyEvents.slice(0, 12),
    topLowJsdEvents: ctx.diagnosis.lowJsdEvents.slice(0, 12),
    topObviousDilemmaEvents: ctx.diagnosis.obviousDilemmaEvents.slice(0, 12),
    topDeadChoiceEvents: ctx.diagnosis.deadChoiceEvents.slice(0, 8),
    conditionalChoiceAlerts: ctx.diagnosis.conditionalChoiceAlerts.slice(0, 8),
    arcBalanceSummary: ctx.diagnosis.arcBalanceSummary,
    zeroExposureEvents: ctx.diagnosis.zeroExposureEvents.slice(0, 12),
    rareExposureEvents: ctx.diagnosis.rareExposureEvents.slice(0, 8),
    topEndings: ctx.diagnosis.endingDistribution.slice(0, 6),
    deadEndings: ctx.diagnosis.endingDistribution.filter((e) => e.count === 0).slice(0, 8),
    currentTuning: ctx.currentTuning,
    existingGeneratedEventIds: (Array.isArray(ctx.currentGeneratedEvents)
      ? ctx.currentGeneratedEvents
      : []
    ).map((e) => e.id),
  };

  const userPromptParts = [
    '아래 진단 결과를 분석해 Fitness Score를 확실히 끌어올리는 선언형 패치 JSON을 생성하라.',
    '모든 객체는 strict 스키마이므로 아래 허용 키 외의 필드를 절대 추가하지 마라.',
    '',
    '[허용 JSON 스키마]',
    '{',
    '  "rationale": "5~500자 개선 근거",',
    '  "targetAxes": ["choice_dilemma", "event_coverage", "ending_diversity", "economic_realism"],',
    '  "tuningPatch": {',
    '    "statScaling": { "under60Factor": 0.4..1.0, "band60_69Factor": 0.3..0.85, "band70_77Factor": 0.15..0.6, "band78_84Factor": 0.08..0.4, "band85_91MinRawDelta": 4..12, "band92PlusMinRawDelta": 6..16 },',
    '    "incomeDamping": { "thresholdMan": 5000..18000, "ratio": 0.2..0.95 },',
    '    "eventWeightOverrides": { "<existingEventId>": 0.25..3.0 },',
    '    "choiceStatOverrides": { "<existingEventId>:<existingChoiceId>": { "career": -8..8, "literacy": -8..8, "happiness": -8..8, "health": -8..8 } }',
    '  },',
    '  "newEvents": [',
    '    {',
    '      "id": "gen_<snake_case>",',
    '      "category": "youth | career | market | life",',
    '      "minAge": 0..132, "maxAge": 0..132, "minYear": 1900..2160, "maxYear": 1900..2160,',
    '      "priority": 20..87, "weight": 0.25..3.0,',
    '      "conditions": { "regions": ["seoul_gangnam|seoul_other|metro_suburb|regional_metro|rural_town"], "careers": ["infant|student|conglomerate|tech_it|sme_office|public_servant|professional|startup_founder|fulltime_trader|freelancer|retired"], "housing": ["parents|monthly_rent|jeonse|owner"], "regimes": ["expansion|sideways|correction|crash|rate_shock"], "requireFlags": [], "forbidFlags": [], "minStats": { "career": 0..100, "literacy": 0..100, "happiness": 0..100, "health": 0..100 }, "minNetWorthMan": -50000..500000, "maxNetWorthMan": -50000..500000 },',
    '      "title": "4~60자 (장식 기호 금지)",',
    '      "description": "15~220자",',
    '      "choices": [',
    '        {',
    '          "id": "<snake_case>", "label": "4~60자", "detail": "4~120자",',
    '          "condition": "(선택적, 위 conditions와 동일 필드)",',
    '          "effect": { "cashDeltaMan": -15000..15000, "krStockDeltaMan": -15000..15000, "usStockDeltaMan": -15000..15000, "highRiskDeltaMan": -15000..15000, "debtDeltaMan": -15000..15000, "incomeDeltaMan": -3000..3000, "incomeMultiplier": 0.7..1.35, "livingCostDeltaMan": -1200..1200, "statsDelta": { "career": -18..18, "literacy": -18..18, "happiness": -18..18, "health": -18..18 }, "addFlags": [], "removeFlags": [], "incrementScamsDodged": 0|1, "milestoneTag": "2~30자", "outcomeText": "8~180자(필수)" }',
    '        }',
    '      ]',
    '    }',
    '  ]',
    '}',
    '',
    '[현재 진단 데이터]',
    JSON.stringify(compactDiagnosis, null, 2),
  ];

  if (Array.isArray(ctx.previousFailures) && ctx.previousFailures.length > 0) {
    userPromptParts.push(
      '',
      '[직전 라운드 실패 사유 — 반드시 모두 해결할 것]',
      ...ctx.previousFailures.map((f, idx) => `${idx + 1}. ${f}`),
    );
  }

  return {
    systemPrompt,
    userPrompt: userPromptParts.join('\n'),
  };
}

export interface LlmProposerConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  cloudflareAccountId?: string;
  cloudflareWorkersAiToken?: string;
  cloudflareWorkersAiModel?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

class ProposerQuotaError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ProposerQuotaError';
    this.status = status;
  }
}

const MAX_LLM_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_LLM_ERROR_BYTES = 16 * 1024;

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
    .replace(/(Authorization\s*:\s*Bearer\s+)[^\s"',;]+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key\s*:\s*)[^\s"',;]+/gi, '$1[REDACTED]')
    .replace(/(key=)[^&\s"'`]+/gi, '$1[REDACTED]');
  if (typeof secret !== 'string' || secret.length < 4) return out;
  out = out.split(secret).join('[REDACTED]');
  try {
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret && encoded.length >= 4) {
      out = out.split(encoded).join('[REDACTED]');
    }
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
  const safeMaxBytes = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    return sliceUtf8BytesSafe(text, safeMaxBytes);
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
      const remaining = safeMaxBytes - total;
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

export class GeminiWithWorkersAiPatchProposer implements PatchProposer {
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;
  private readonly cfAccountId: string;
  private readonly cfToken: string;
  private readonly cfModel: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(config: LlmProposerConfig = {}) {
    this.geminiApiKey = (config.geminiApiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
    this.geminiModel =
      (config.geminiModel ?? process.env.GEMINI_MODEL ?? '').trim() || 'gemini-2.5-flash';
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
  }

  private async callGemini(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<ImprovementPatchProposal> {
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
            temperature: 0.25,
            maxOutputTokens: 8192,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const msg = redactSecret(err instanceof Error ? err.message : String(err), this.geminiApiKey);
      throw new ProposerQuotaError(`Gemini network/timeout error: ${msg}`, 504);
    }

    if (
      res.status === 408 ||
      res.status === 429 ||
      res.status === 500 ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504
    ) {
      await res.body?.cancel().catch(() => {});
      throw new ProposerQuotaError(`Gemini HTTP ${res.status}`, res.status);
    }
    if (!res.ok) {
      const body = await readResponseBounded(res, MAX_LLM_ERROR_BYTES);
      throw new Error(
        `Gemini API error (${res.status}): ${sliceUtf16Safe(redactSecret(body, this.geminiApiKey), 300)}`,
      );
    }

    const json = JSON.parse(await readResponseBounded(res, MAX_LLM_RESPONSE_BYTES)) as {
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
    return ImprovementPatchProposalSchema.parse(parsed);
  }

  private async callWorkersAi(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<ImprovementPatchProposal> {
    if (!this.cfAccountId || !this.cfToken) {
      throw new Error(
        'Cloudflare Workers AI fallback credentials (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_WORKERS_AI_TOKEN) not configured',
      );
    }
    if (
      /[\r\n\0]/.test(this.cfToken) ||
      /[\s\r\n\0]/.test(this.cfAccountId) ||
      hasLoneSurrogate(this.cfAccountId)
    ) {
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
          temperature: 0.25,
          max_tokens: 3500,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const msg = redactSecret(err instanceof Error ? err.message : String(err), this.cfToken);
      throw new Error(`Cloudflare Workers AI network/timeout error: ${msg}`, { cause: err });
    }

    if (!res.ok) {
      const body = await readResponseBounded(res, MAX_LLM_ERROR_BYTES);
      throw new Error(
        `Cloudflare Workers AI error (${res.status}): ${sliceUtf16Safe(redactSecret(body, this.cfToken), 300)}`,
      );
    }

    const json = JSON.parse(await readResponseBounded(res, MAX_LLM_RESPONSE_BYTES)) as {
      result?: { response?: string | Record<string, unknown> };
    } | null;
    const rawResp = json?.result?.response;
    if (rawResp === undefined || rawResp === null || (typeof rawResp === 'string' && !rawResp.trim())) {
      throw new Error('Cloudflare Workers AI returned empty response payload');
    }
    const parsed =
      typeof rawResp === 'string' ? JSON.parse(extractJsonString(rawResp)) : rawResp;
    return ImprovementPatchProposalSchema.parse(parsed);
  }

  async propose(context: ProposePatchContext): Promise<ProposePatchResult> {
    const { systemPrompt, userPrompt } = buildPatchPrompts(context);

    if (this.geminiApiKey) {
      try {
        const proposal = await this.callGemini(systemPrompt, userPrompt);
        return { proposal, provider: 'gemini', fallbackUsed: false };
      } catch (err) {
        if (err instanceof ProposerQuotaError && this.cfAccountId && this.cfToken) {
          const proposal = await this.callWorkersAi(systemPrompt, userPrompt);
          return { proposal, provider: 'workers_ai', fallbackUsed: true };
        }
        throw err;
      }
    }

    if (this.cfAccountId && this.cfToken) {
      const proposal = await this.callWorkersAi(systemPrompt, userPrompt);
      return { proposal, provider: 'workers_ai', fallbackUsed: true };
    }

    throw new Error(
      'No AI API key configured: set GEMINI_API_KEY (or CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_WORKERS_AI_TOKEN) in .env',
    );
  }
}
