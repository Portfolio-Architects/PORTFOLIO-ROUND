import { z } from 'zod';
import {
  AdminBriefingCompanyTagSchema,
  CheckpointItemSchema,
  EditorialTrackSchema,
  FollowupLogItemSchema,
  isSafeSlugSegment,
  MarketScopeSchema,
  OptionalHttpUrlSchema,
  SafeImageUrlSchema,
  SectorCodeSchema,
  SignalTypeSchema,
  ThesisStatusSchema,
} from './schemas.js';

const optStr = (max: number) => z.string().trim().max(max).optional().default('');

/**
 * Official 1st-party source citation used by Engine A (`tools_faq`) auto-publish gate.
 */
export const OfficialSourceCitationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  url: OptionalHttpUrlSchema.refine(
    (v) => v.length > 0 && v.length <= 500 && !/\s/.test(v),
    '공식 출처 URL은 500자 이하의 올바른 http:// 또는 https:// 주소여야 합니다.',
  ),
  asOf: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, '출처 기준일은 YYYY-MM-DD 형식이어야 합니다.')
    .optional(),
});

export type OfficialSourceCitation = z.infer<typeof OfficialSourceCitationSchema>;

/**
 * Schema for evergreen editorial draft ingestion (`POST /api/ingest/editorial-draft`).
 * Deliberately omits `status` and `publishedAt` so callers can never inject `published` directly.
 * Engine A (`tools_faq`) may request `autoPublish: true`, which is only honored after strict
 * server-side official-source, density, uniqueness, and style verification gates pass.
 * Engine B (`industry` / `perspective`) remains hard-locked to `draft`-only regardless of flags.
 */
export const IngestEditorialDraftRequestSchema = z.object({
  slug: z.string().trim().min(3).max(160).refine(isSafeSlugSegment, '유효하지 않은 슬러그입니다.'),
  title: z.string().trim().min(6).max(180),
  summary: optStr(600),
  bodyMarkdown: z.string().trim().min(500).max(120_000),
  sectorCode: SectorCodeSchema,
  editorialTrack: EditorialTrackSchema.optional(),
  coverImageUrl: SafeImageUrlSchema.refine(
    (v) => v === '' || v.length <= 500,
    '커버 이미지 주소는 500자 이하의 올바른 경로 또는 http(s) URL이어야 합니다.',
  )
    .optional()
    .default(''),
  signalType: SignalTypeSchema.optional().default('regulation_policy'),
  marketScope: MarketScopeSchema.optional().default('KR'),
  thesisStatus: ThesisStatusSchema.optional().default('none'),
  sourceName: optStr(160),
  sourceUrl: OptionalHttpUrlSchema.refine(
    (v) => v === '' || (v.length <= 500 && !/\s/.test(v)),
    '출처 URL은 500자 이하의 올바른 http:// 또는 https:// 주소여야 합니다.',
  )
    .optional()
    .default(''),
  sourcePublishedAt: optStr(64),
  sourceFactSummary: optStr(1000),
  surfaceNews: optStr(1500),
  hiddenMechanism: optStr(1500),
  secondOrderImpact: optStr(1500),
  baseScenario: optStr(1200),
  counterScenario: optStr(1000),
  confidencePct: z.number().int().min(0).max(100).nullable().optional().default(null),
  biasNote: optStr(1000),
  editorNote: optStr(1000),
  checkpoints: z.array(CheckpointItemSchema).max(10).optional().default([]),
  followupLogs: z.array(FollowupLogItemSchema).max(50).optional().default([]),
  companyTags: z.array(AdminBriefingCompanyTagSchema).max(20).optional().default([]),
  overwriteDraft: z.boolean().optional().default(false),
  autoPublish: z.boolean().optional().default(false),
  asOfDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, '기준일은 YYYY-MM-DD 형식이어야 합니다.')
    .optional(),
  officialSources: z.array(OfficialSourceCitationSchema).max(10).optional().default([]),
  canonicalKey: optStr(120),
});

export type IngestEditorialDraftRequest = z.infer<typeof IngestEditorialDraftRequestSchema>;
