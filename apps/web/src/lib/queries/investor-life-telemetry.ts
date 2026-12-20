import { sha256Hex } from '../auth.js';
import { type DbClient, type DbPreparedStatement, runDbBatch } from '../db.js';
import {
  AGE_BUCKETS,
  toAgeBucket,
  type AgeBucket,
  type InvestorLifeTelemetryPayload,
  type TelemetryReactionCode,
} from '../investor-life/telemetry-schema.js';
import {
  normalizeNowIso,
  pruneExpiredDedupRows,
  rollbackDedupClaims,
} from './dedup-shared.js';

export const MAX_DAILY_TELEMETRY_PER_IP = 15;

let warnedMissingTelemetrySalt = false;

export interface SubmitInvestorLifeTelemetryParams {
  payload: InvestorLifeTelemetryPayload;
  clientIp: string | null;
  salt: string | null;
  fallbackOrigin?: string;
  isProduction?: boolean;
  nowIso?: string;
}

export interface SubmitInvestorLifeTelemetryResult {
  accepted: boolean;
  reason: 'recorded' | 'already_recorded' | 'ip_daily_limit';
  kind: InvestorLifeTelemetryPayload['kind'];
}

export async function submitInvestorLifeTelemetry(
  db: DbClient,
  params: SubmitInvestorLifeTelemetryParams,
): Promise<SubmitInvestorLifeTelemetryResult> {
  const { payload, clientIp } = params;
  const { nowIso, dayKey, nowMs } = normalizeNowIso(params.nowIso);

  let effectiveSalt = (params.salt ?? '').trim();
  if (!effectiveSalt) {
    if (params.isProduction && !warnedMissingTelemetrySalt) {
      warnedMissingTelemetrySalt = true;
      console.warn(
        '[investor-life/telemetry] RANKING_HASH_SALT is not configured in production; falling back to daily origin-derived salt.',
      );
    }
    effectiveSalt = `round-investor-life-telemetry:${params.fallbackOrigin ?? 'local'}:${dayKey}`;
  }

  const runDedupKey = `${payload.kind}:${await sha256Hex(
    `${payload.kind}:${payload.runId}:${dayKey}`,
  )}`;

  const existingRun = await db
    .prepare('SELECT dedup_key FROM investor_life_telemetry_dedup WHERE dedup_key = ?')
    .bind(runDedupKey)
    .first<{ dedup_key: string }>();

  if (existingRun) {
    return { accepted: false, reason: 'already_recorded', kind: payload.kind };
  }

  let ipDedupKey: string | null = null;
  const cleanIp = (clientIp ?? '').trim();
  if (cleanIp) {
    ipDedupKey = `ip:${await sha256Hex(`${effectiveSalt}:telemetry:${cleanIp}:${dayKey}`)}`;
    const existingIp = await db
      .prepare('SELECT hit_count FROM investor_life_telemetry_dedup WHERE dedup_key = ?')
      .bind(ipDedupKey)
      .first<{ hit_count: number }>();

    if (existingIp && Number(existingIp.hit_count) >= MAX_DAILY_TELEMETRY_PER_IP) {
      return { accepted: false, reason: 'ip_daily_limit', kind: payload.kind };
    }
  }

  // Step 1: Atomically claim runId dedup key (scoped by kind so run_batch + reaction can each record once)
  const claimRun = await db
    .prepare(
      `INSERT OR IGNORE INTO investor_life_telemetry_dedup (dedup_key, kind, hit_count, created_at)
       VALUES (?, ?, 1, ?)`,
    )
    .bind(runDedupKey, payload.kind, nowIso)
    .run();

  if ((claimRun.meta?.changes ?? 0) === 0) {
    return { accepted: false, reason: 'already_recorded', kind: payload.kind };
  }

  // Step 2 & 3: Reserve daily salted IP quota (15/day) and batch upsert counters; roll back Step 1/2 claims on error
  let ipReserved = false;
  try {
    if (ipDedupKey) {
      const reserveIp = await db
        .prepare(
          `INSERT INTO investor_life_telemetry_dedup (dedup_key, kind, hit_count, created_at)
           VALUES (?, 'ip_quota', 1, ?)
           ON CONFLICT(dedup_key) DO UPDATE SET hit_count = hit_count + 1
           WHERE hit_count < ?`,
        )
        .bind(ipDedupKey, nowIso, MAX_DAILY_TELEMETRY_PER_IP)
        .run();

      if ((reserveIp.meta?.changes ?? 0) === 0) {
        await rollbackDedupClaims(db, 'investor_life_telemetry_dedup', runDedupKey, null, false);
        return { accepted: false, reason: 'ip_daily_limit', kind: payload.kind };
      }
      ipReserved = true;
    }

    const statements: DbPreparedStatement[] = [];
    if (payload.kind === 'run_batch') {
      const ageBucket = toAgeBucket(payload.finalAge);
      statements.push(
        db
          .prepare(
            `INSERT INTO investor_life_funnel_telemetry (age_bucket, outcome_type, run_count, updated_at)
             VALUES (?, ?, 1, ?)
             ON CONFLICT(age_bucket, outcome_type)
             DO UPDATE SET run_count = run_count + 1, updated_at = excluded.updated_at`,
          )
          .bind(ageBucket, payload.outcomeType, nowIso),
      );
      for (const pick of payload.picks) {
        statements.push(
          db
            .prepare(
              `INSERT INTO investor_life_choice_telemetry (event_id, choice_id, pick_count, updated_at)
               VALUES (?, ?, 1, ?)
               ON CONFLICT(event_id, choice_id)
               DO UPDATE SET pick_count = pick_count + 1, updated_at = excluded.updated_at`,
            )
            .bind(pick.eventId, pick.choiceId, nowIso),
        );
      }
    } else {
      statements.push(
        db
          .prepare(
            `INSERT INTO investor_life_reaction_telemetry (ending_id, reaction_code, vote_count, updated_at)
             VALUES (?, ?, 1, ?)
             ON CONFLICT(ending_id, reaction_code)
             DO UPDATE SET vote_count = vote_count + 1, updated_at = excluded.updated_at`,
          )
          .bind(payload.endingId, payload.reactionCode, nowIso),
      );
    }

    await runDbBatch(db, statements);
  } catch (writeErr) {
    await rollbackDedupClaims(
      db,
      'investor_life_telemetry_dedup',
      runDedupKey,
      ipDedupKey,
      ipReserved,
    );
    throw writeErr;
  }

  await pruneExpiredDedupRows(db, 'investor_life_telemetry_dedup', nowMs);

  return { accepted: true, reason: 'recorded', kind: payload.kind };
}

export interface EventChoiceTelemetrySummary {
  eventId: string;
  totalPicks: number;
  choices: Array<{
    choiceId: string;
    pickCount: number;
    sharePct: number;
  }>;
}

export interface FunnelBucketTelemetrySummary {
  ageBucket: AgeBucket;
  completed: number;
  abandoned: number;
}

export interface EndingReactionTelemetrySummary {
  endingId: string;
  fun: number;
  moved: number;
  predictable: number;
  total: number;
}

export interface InvestorLifeTelemetrySummary {
  generatedAt: string;
  choices: EventChoiceTelemetrySummary[];
  funnel: {
    totalRuns: number;
    completedRuns: number;
    abandonedRuns: number;
    completionRatePct: number;
    buckets: FunnelBucketTelemetrySummary[];
  };
  reactions: {
    totalVotes: number;
    byCode: Record<TelemetryReactionCode, number>;
    byEnding: EndingReactionTelemetrySummary[];
  };
}

function toSafeNonNegativeCount(raw: unknown): number {
  if (typeof raw !== 'number' && typeof raw !== 'string') return 0;
  if (typeof raw === 'string' && raw.trim() === '') return 0;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
}

export async function fetchInvestorLifeTelemetrySummary(
  db: DbClient,
): Promise<InvestorLifeTelemetrySummary> {
  const [choiceRes, funnelRes, reactionRes] = await Promise.all([
    db
      .prepare(
        `SELECT event_id, choice_id, pick_count
         FROM investor_life_choice_telemetry
         ORDER BY event_id ASC, pick_count DESC`,
      )
      .all<{ event_id: string; choice_id: string; pick_count: number }>(),
    db
      .prepare(
        `SELECT age_bucket, outcome_type, run_count
         FROM investor_life_funnel_telemetry`,
      )
      .all<{ age_bucket: string; outcome_type: string; run_count: number }>(),
    db
      .prepare(
        `SELECT ending_id, reaction_code, vote_count
         FROM investor_life_reaction_telemetry`,
      )
      .all<{ ending_id: string; reaction_code: TelemetryReactionCode; vote_count: number }>(),
  ]);

  // 1. Aggregate choice picks per event
  const byEvent = new Map<string, Array<{ choiceId: string; pickCount: number }>>();
  for (const row of choiceRes.results ?? []) {
    if (typeof row?.event_id !== 'string' || typeof row?.choice_id !== 'string') continue;
    const count = toSafeNonNegativeCount(row.pick_count);
    if (count === 0) continue;
    const list = byEvent.get(row.event_id) ?? [];
    list.push({ choiceId: row.choice_id, pickCount: count });
    byEvent.set(row.event_id, list);
  }

  const choices: EventChoiceTelemetrySummary[] = [...byEvent.entries()]
    .map(([eventId, rows]) => {
      const totalPicks = rows.reduce((acc, r) => acc + r.pickCount, 0);
      return {
        eventId,
        totalPicks,
        choices: rows
          .sort((a, b) => b.pickCount - a.pickCount || a.choiceId.localeCompare(b.choiceId))
          .map((r) => ({
            choiceId: r.choiceId,
            pickCount: r.pickCount,
            sharePct: totalPicks > 0 ? Number(((r.pickCount / totalPicks) * 100).toFixed(1)) : 0,
          })),
      };
    })
    .sort((a, b) => b.totalPicks - a.totalPicks || a.eventId.localeCompare(b.eventId));

  // 2. Aggregate 5-year funnel buckets
  const bucketMap = new Map<AgeBucket, { completed: number; abandoned: number }>();
  for (const b of AGE_BUCKETS) {
    bucketMap.set(b, { completed: 0, abandoned: 0 });
  }
  let completedRuns = 0;
  let abandonedRuns = 0;
  for (const row of funnelRes.results ?? []) {
    const count = toSafeNonNegativeCount(row.run_count);
    if (count === 0) continue;
    const bucket = AGE_BUCKETS.includes(row.age_bucket as AgeBucket)
      ? (row.age_bucket as AgeBucket)
      : null;
    if (row.outcome_type === 'completed') {
      completedRuns += count;
      if (bucket) bucketMap.get(bucket)!.completed += count;
    } else if (row.outcome_type === 'abandoned') {
      abandonedRuns += count;
      if (bucket) bucketMap.get(bucket)!.abandoned += count;
    }
  }
  const totalRuns = completedRuns + abandonedRuns;
  const buckets: FunnelBucketTelemetrySummary[] = AGE_BUCKETS.map((ageBucket) => {
    const counts = bucketMap.get(ageBucket)!;
    return {
      ageBucket,
      completed: counts.completed,
      abandoned: counts.abandoned,
    };
  });

  // 3. Aggregate ending reactions
  const byCode: Record<TelemetryReactionCode, number> = {
    fun: 0,
    moved: 0,
    predictable: 0,
  };
  const endingMap = new Map<string, EndingReactionTelemetrySummary>();
  for (const row of reactionRes.results ?? []) {
    if (typeof row?.ending_id !== 'string') continue;
    const count = toSafeNonNegativeCount(row.vote_count);
    if (count === 0) continue;
    const code = row.reaction_code;
    if (code === 'fun' || code === 'moved' || code === 'predictable') {
      byCode[code] += count;
      const entry = endingMap.get(row.ending_id) ?? {
        endingId: row.ending_id,
        fun: 0,
        moved: 0,
        predictable: 0,
        total: 0,
      };
      entry[code] += count;
      entry.total += count;
      endingMap.set(row.ending_id, entry);
    }
  }
  const totalVotes = byCode.fun + byCode.moved + byCode.predictable;
  const byEnding = [...endingMap.values()].sort(
    (a, b) => b.total - a.total || a.endingId.localeCompare(b.endingId),
  );

  return {
    generatedAt: new Date().toISOString(),
    choices,
    funnel: {
      totalRuns,
      completedRuns,
      abandonedRuns,
      completionRatePct:
        totalRuns > 0 ? Number(((completedRuns / totalRuns) * 100).toFixed(1)) : 0,
      buckets,
    },
    reactions: {
      totalVotes,
      byCode,
      byEnding,
    },
  };
}
