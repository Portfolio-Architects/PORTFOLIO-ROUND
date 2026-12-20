import { AiBriefingOutputSchema, type AiBriefingOutput, type TriggerPattern } from '@second-order/shared';
import type { RawCollectedItem } from '../collectors/types.js';
import { readResponseTextBounded } from '../filter/robots.js';
import {
  isValidGeminiModelName,
  redactSecrets,
  resolvePositiveTimeoutMs,
  sliceUtf16Safe,
} from '../filter/url-safety.js';
import {
  buildReasoningUserPrompt,
  buildSecondOrderSystemPrompt,
  type OperatorTasteFeedback,
} from './prompts.js';
import type { EditorialTasteProfile } from './taste-profile.js';

const MAX_LLM_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_LLM_ERROR_BYTES = 4096;
const NON_PRINTABLE_TOKEN_RE = /[^\x21-\x7e]/;
const CF_ACCOUNT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export type LlmProviderUsed = 'gemini' | 'workers_ai' | 'mock';

export interface ReasoningResult {
  output: AiBriefingOutput;
  provider: LlmProviderUsed;
  fallbackUsed: boolean;
}

export interface LlmClientConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  cloudflareAccountId?: string;
  cloudflareWorkersAiToken?: string;
  cloudflareWorkersAiModel?: string;
  editorialRulesMarkdown?: string;
  tasteProfile?: EditorialTasteProfile | null;
  tasteAxisScope?: 'writing_only' | 'writing_first' | 'all';
  tasteFeedback?: OperatorTasteFeedback;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

function extractBalancedJsonObject(input: string, startIdx: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIdx; i < input.length; i++) {
    const ch = input[i]!;
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return input.slice(startIdx, i + 1);
      }
    }
  }
  return null;
}

function extractFirstValidJsonObject(input: string): string | null {
  let firstBalanced: string | null = null;
  let searchFrom = 0;
  while (searchFrom < input.length) {
    const startIdx = input.indexOf('{', searchFrom);
    if (startIdx < 0) break;
    const balanced = extractBalancedJsonObject(input, startIdx);
    if (balanced) {
      if (!firstBalanced) firstBalanced = balanced;
      try {
        JSON.parse(balanced);
        return balanced;
      } catch {
        // Skip non-JSON brace prose like "{note}" and continue scanning for the real JSON payload
      }
      searchFrom = startIdx + 1;
    } else {
      break;
    }
  }
  return firstBalanced;
}

export function extractJsonString(raw: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // 1. Raw JSON object (or JSON followed by trailing notes): extract balanced object first
  //    so embedded markdown fences (e.g. ```chart) inside string values are NEVER mistaken
  //    for an outer JSON fence, while trailing `{...}` footnotes don't corrupt JSON.parse.
  if (trimmed.startsWith('{')) {
    const balanced = extractFirstValidJsonObject(trimmed);
    if (balanced) return balanced;
    if (trimmed.endsWith('}')) return trimmed;
  }

  // 2. Outer markdown fence wrapping JSON: strip only the outermost opening and closing fence
  //    (supporting 3+ backticks) so inner ```chart ... ``` blocks inside JSON strings remain intact.
  const openFenceMatch = trimmed.match(/^(`{3,})(?:json)?[ \t]*(?:\r\n?|\n)?/i);
  if (openFenceMatch) {
    const fenceMarker = openFenceMatch[1]!;
    const withoutOpen = trimmed.slice(openFenceMatch[0].length);
    const closingIdx = withoutOpen.lastIndexOf(fenceMarker);
    const inner = (closingIdx >= 0 ? withoutOpen.slice(0, closingIdx) : withoutOpen).trim();
    const balanced = extractFirstValidJsonObject(inner);
    if (balanced) return balanced;
    const firstBrace = inner.indexOf('{');
    const lastBrace = inner.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) return inner.slice(firstBrace, lastBrace + 1);
    return inner;
  }

  // 3. Prose surrounding a JSON object (with or without leading/trailing `{...}` notes or nested fences)
  const balanced = extractFirstValidJsonObject(trimmed);
  if (balanced) return balanced;
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export class QuotaOrRateLimitError extends Error {
  public readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'QuotaOrRateLimitError';
    this.status = status;
  }
}

export function isFallbackEligibleGeminiError(err: unknown): boolean {
  if (err instanceof QuotaOrRateLimitError) return true;
  if (!(err instanceof Error)) return false;
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return true;
  // Network fetch failure (DNS/socket reset/offline) throws TypeError in Web Fetch / undici
  if (err instanceof TypeError) return true;
  return false;
}

export interface ReasoningEngine {
  analyzeSecondOrder(
    item: RawCollectedItem,
    triggerPattern: TriggerPattern,
    transientText: string,
    tasteFeedback?: OperatorTasteFeedback,
  ): Promise<ReasoningResult>;
}

export class GeminiWithWorkersAiFallbackClient implements ReasoningEngine {
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;
  private readonly cfAccountId: string;
  private readonly cfToken: string;
  private readonly cfModel: string;
  private readonly editorialRulesMarkdown?: string;
  private readonly tasteProfile?: EditorialTasteProfile | null;
  private readonly tasteAxisScope: 'writing_only' | 'writing_first' | 'all';
  private readonly defaultTasteFeedback?: OperatorTasteFeedback;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(config: LlmClientConfig = {}) {
    const safeConfig: LlmClientConfig = config && typeof config === 'object' ? config : {};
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
    this.editorialRulesMarkdown = safeConfig.editorialRulesMarkdown;
    this.tasteProfile = safeConfig.tasteProfile;
    this.tasteAxisScope = safeConfig.tasteAxisScope ?? 'writing_only';
    this.defaultTasteFeedback = safeConfig.tasteFeedback;
    this.fetchFn = safeConfig.fetchFn ?? fetch;
    this.timeoutMs = resolvePositiveTimeoutMs(safeConfig.timeoutMs, 25_000);
  }

  private resolveSystemPrompt(tasteFeedback?: OperatorTasteFeedback): string {
    return buildSecondOrderSystemPrompt({
      editorialRulesMarkdown: this.editorialRulesMarkdown,
      tasteProfile: this.tasteProfile,
      tasteAxisScope: this.tasteAxisScope,
      tasteFeedback: tasteFeedback ?? this.defaultTasteFeedback,
    });
  }

  private async callGemini(systemPrompt: string, userPrompt: string): Promise<AiBriefingOutput> {
    if (!this.geminiApiKey || NON_PRINTABLE_TOKEN_RE.test(this.geminiApiKey)) {
      throw new Error('Invalid Gemini API key');
    }
    if (!isValidGeminiModelName(this.geminiModel)) {
      throw new Error('Invalid Gemini model identifier');
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.geminiModel)}:generateContent`;
    let res: Response | undefined;
    let fetchErr: Error | undefined;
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
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const redacted = redactSecrets(rawMsg, [this.geminiApiKey]);
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        const safeErr = new Error(redacted);
        safeErr.name = err.name;
        fetchErr = safeErr;
      } else if (err instanceof TypeError) {
        fetchErr = new TypeError(redacted);
      } else {
        fetchErr = new Error(redacted);
      }
    }
    if (fetchErr || !res) {
      throw fetchErr ?? new Error('Gemini request failed');
    }

    if (
      res.status === 429 ||
      res.status === 500 ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504
    ) {
      await res.body?.cancel().catch(() => undefined);
      throw new QuotaOrRateLimitError(`Gemini HTTP ${res.status}`, res.status);
    }
    if (!res.ok) {
      const body = await readResponseTextBounded(res, MAX_LLM_ERROR_BYTES).catch(() => '');
      throw new Error(
        `Gemini API error (${res.status}): ${sliceUtf16Safe(redactSecrets(body, [this.geminiApiKey]), 300)}`,
      );
    }

    const rawBody = await readResponseTextBounded(res, MAX_LLM_RESPONSE_BYTES);
    const json = JSON.parse(rawBody) as {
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
    const parsedJson = JSON.parse(extractJsonString(rawText));
    return AiBriefingOutputSchema.parse(parsedJson);
  }

  private async callWorkersAi(systemPrompt: string, userPrompt: string): Promise<AiBriefingOutput> {
    if (
      !this.cfAccountId ||
      !CF_ACCOUNT_ID_RE.test(this.cfAccountId) ||
      !this.cfToken ||
      NON_PRINTABLE_TOKEN_RE.test(this.cfToken)
    ) {
      throw new Error(
        'Cloudflare Workers AI fallback credentials (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_WORKERS_AI_TOKEN) not configured or invalid',
      );
    }
    const normalizedModel = this.cfModel.trim();
    if (!normalizedModel || /[\s?#\\%]|^\//u.test(normalizedModel) || /\p{Cc}/u.test(normalizedModel) || /\.\./.test(normalizedModel)) {
      throw new Error('Invalid Cloudflare Workers AI model identifier');
    }
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.cfAccountId)}/ai/run/${normalizedModel}`;
    let res: Response | undefined;
    let fetchErr: Error | undefined;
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
      const rawMsg = err instanceof Error ? err.message : String(err);
      fetchErr = new Error(redactSecrets(rawMsg, [this.cfToken]));
    }
    if (fetchErr || !res) {
      throw fetchErr ?? new Error('Cloudflare Workers AI request failed');
    }

    if (!res.ok) {
      const body = await readResponseTextBounded(res, MAX_LLM_ERROR_BYTES).catch(() => '');
      throw new Error(
        `Cloudflare Workers AI error (${res.status}): ${sliceUtf16Safe(redactSecrets(body, [this.cfToken]), 300)}`,
      );
    }

    const rawBody = await readResponseTextBounded(res, MAX_LLM_RESPONSE_BYTES);
    const json = JSON.parse(rawBody) as {
      result?: { response?: string | Record<string, unknown> };
    } | null;
    const rawResp = json?.result?.response;
    if (rawResp === undefined || rawResp === null || (typeof rawResp === 'string' && !rawResp.trim())) {
      throw new Error('Cloudflare Workers AI returned empty response payload');
    }
    const parsedJson =
      typeof rawResp === 'string' ? JSON.parse(extractJsonString(rawResp)) : rawResp;
    return AiBriefingOutputSchema.parse(parsedJson);
  }

  async analyzeSecondOrder(
    item: RawCollectedItem,
    triggerPattern: TriggerPattern,
    transientText: string,
    tasteFeedback?: OperatorTasteFeedback,
  ): Promise<ReasoningResult> {
    const systemPrompt = this.resolveSystemPrompt(tasteFeedback);
    const userPrompt = buildReasoningUserPrompt(item, triggerPattern, transientText);

    if (this.geminiApiKey) {
      try {
        const output = await this.callGemini(systemPrompt, userPrompt);
        return { output, provider: 'gemini', fallbackUsed: false };
      } catch (err) {
        if (isFallbackEligibleGeminiError(err) && this.cfAccountId && this.cfToken) {
          const fallbackOutput = await this.callWorkersAi(systemPrompt, userPrompt);
          return { output: fallbackOutput, provider: 'workers_ai', fallbackUsed: true };
        }
        throw err;
      }
    }

    if (this.cfAccountId && this.cfToken) {
      const output = await this.callWorkersAi(systemPrompt, userPrompt);
      return { output, provider: 'workers_ai', fallbackUsed: true };
    }

    throw new Error(
      'No AI API key configured: set GEMINI_API_KEY (or Cloudflare Workers AI fallback credentials) in .env',
    );
  }
}
