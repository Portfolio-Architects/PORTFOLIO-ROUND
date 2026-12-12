import { AiBriefingOutputSchema, type AiBriefingOutput, type TriggerPattern } from '@second-order/shared';
import type { RawCollectedItem } from '../collectors/types.js';
import {
  buildReasoningUserPrompt,
  buildSecondOrderSystemPrompt,
  type OperatorTasteFeedback,
} from './prompts.js';
import type { EditorialTasteProfile } from './taste-profile.js';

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

export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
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
    this.geminiApiKey = config.geminiApiKey ?? process.env.GEMINI_API_KEY ?? '';
    this.geminiModel = config.geminiModel ?? process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
    this.cfAccountId = config.cloudflareAccountId ?? process.env.CLOUDFLARE_ACCOUNT_ID ?? '';
    this.cfToken =
      config.cloudflareWorkersAiToken ?? process.env.CLOUDFLARE_WORKERS_AI_TOKEN ?? '';
    this.cfModel =
      config.cloudflareWorkersAiModel ??
      process.env.CLOUDFLARE_WORKERS_AI_MODEL ??
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
    this.editorialRulesMarkdown = config.editorialRulesMarkdown;
    this.tasteProfile = config.tasteProfile;
    this.tasteAxisScope = config.tasteAxisScope ?? 'writing_only';
    this.defaultTasteFeedback = config.tasteFeedback;
    this.fetchFn = config.fetchFn ?? fetch;
    this.timeoutMs = config.timeoutMs ?? 25_000;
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
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.geminiModel)}:generateContent?key=${encodeURIComponent(this.geminiApiKey)}`;
    const res = await this.fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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

    if (res.status === 429 || res.status === 503 || res.status === 500) {
      throw new QuotaOrRateLimitError(`Gemini HTTP ${res.status}`, res.status);
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };
    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const nonThought = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text!)
      .join('');
    const rawText =
      nonThought ||
      parts
        .filter((p) => typeof p.text === 'string')
        .map((p) => p.text!)
        .join('');
    const parsedJson = JSON.parse(extractJsonString(rawText));
    return AiBriefingOutputSchema.parse(parsedJson);
  }

  private async callWorkersAi(systemPrompt: string, userPrompt: string): Promise<AiBriefingOutput> {
    if (!this.cfAccountId || !this.cfToken) {
      throw new Error(
        'Cloudflare Workers AI fallback credentials (CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_WORKERS_AI_TOKEN) not configured',
      );
    }
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.cfAccountId)}/ai/run/${this.cfModel}`;
    const res = await this.fetchFn(endpoint, {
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

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Cloudflare Workers AI error (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      result?: { response?: string | Record<string, unknown> };
    };
    const rawResp = json.result?.response;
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
        if (err instanceof QuotaOrRateLimitError && this.cfAccountId && this.cfToken) {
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
