import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..', '..');

const ROUND_DOMAIN_LEAK_PATTERNS = [
  { label: 'roundfolio.net', pattern: /roundfolio\.net/i },
  { label: 'portfolio-round', pattern: /portfolio-round/i },
  { label: '삼성전기', pattern: /삼성전기/ },
  { label: '한화에어로스페이스', pattern: /한화에어로스페이스/ },
  { label: '한화오션', pattern: /한화오션/ },
  { label: "ROUND's", pattern: /ROUND's/ },
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoDayMs(value) {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

export function runWritingKitSyncCheck(options = {}) {
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const strict = Boolean(options.strict);
  const maxLagDays =
    typeof options.maxLagDays === 'number' && Number.isFinite(options.maxLagDays)
      ? options.maxLagDays
      : 14;

  const errors = [];
  const warnings = [];

  const kitDir = path.join(repoRoot, 'docs', 'writing-kit');
  const kitFiles = ['AGENTS.md', 'taste-profile.json', 'single-prompt.md', 'README.md'];

  for (const name of kitFiles) {
    const full = path.join(kitDir, name);
    if (!fs.existsSync(full)) {
      errors.push(`docs/writing-kit/${name} 파일이 존재하지 않습니다.`);
    }
  }

  // 1. Check domain leakage in starter-pack template files
  for (const name of ['AGENTS.md', 'taste-profile.json', 'single-prompt.md']) {
    const full = path.join(kitDir, name);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, 'utf-8');
    for (const leak of ROUND_DOMAIN_LEAK_PATTERNS) {
      if (leak.pattern.test(text)) {
        errors.push(
          `docs/writing-kit/${name}에 라운드 전용 고유명사(${leak.label})가 섞여 있습니다. 범용 예시로 교체하세요.`,
        );
      }
    }
  }

  // 2. Validate docs/writing-kit/taste-profile.json schema & starter-pack cleanliness
  const kitProfilePath = path.join(kitDir, 'taste-profile.json');
  let kitUpdatedMs = null;
  let kitUpdatedAt = null;
  if (fs.existsSync(kitProfilePath)) {
    try {
      const kitProfile = JSON.parse(fs.readFileSync(kitProfilePath, 'utf-8'));
      if (!kitProfile || typeof kitProfile !== 'object' || Array.isArray(kitProfile)) {
        errors.push('docs/writing-kit/taste-profile.json 루트는 JSON 객체여야 합니다.');
      } else {
        if (typeof kitProfile.version !== 'number') {
          errors.push('docs/writing-kit/taste-profile.json: version(number)이 누락되었습니다.');
        }
        kitUpdatedAt = kitProfile.updatedAt;
        kitUpdatedMs = parseIsoDayMs(kitUpdatedAt);
        if (kitUpdatedMs === null) {
          errors.push(
            'docs/writing-kit/taste-profile.json: updatedAt은 YYYY-MM-DD 형식이어야 합니다.',
          );
        }
        if (
          typeof kitProfile.promotionThreshold !== 'number' ||
          kitProfile.promotionThreshold < 1
        ) {
          errors.push(
            'docs/writing-kit/taste-profile.json: promotionThreshold는 1 이상의 숫자여야 합니다.',
          );
        }
        if (!Array.isArray(kitProfile.confirmedRules) || kitProfile.confirmedRules.length === 0) {
          errors.push(
            'docs/writing-kit/taste-profile.json: confirmedRules는 1개 이상의 규칙 배열이어야 합니다.',
          );
        } else {
          const seenIds = new Set();
          for (const item of kitProfile.confirmedRules) {
            if (!item || typeof item.id !== 'string' || typeof item.rule !== 'string') {
              errors.push(
                'docs/writing-kit/taste-profile.json: confirmedRules 항목에 id/rule 문자열이 필요합니다.',
              );
              continue;
            }
            if (seenIds.has(item.id)) {
              errors.push(`docs/writing-kit/taste-profile.json: 중복 규칙 ID(${item.id})`);
            }
            seenIds.add(item.id);
          }
        }
        if (!Array.isArray(kitProfile.activeHypotheses) || kitProfile.activeHypotheses.length > 0) {
          errors.push(
            'docs/writing-kit/taste-profile.json: 배포용 스타터팩의 activeHypotheses는 빈 배열([])이어야 합니다.',
          );
        }
        if (!Array.isArray(kitProfile.choiceLog) || kitProfile.choiceLog.length > 0) {
          errors.push(
            'docs/writing-kit/taste-profile.json: 배포용 스타터팩의 choiceLog는 빈 배열([])이어야 합니다.',
          );
        }
      }
    } catch (err) {
      errors.push(
        `docs/writing-kit/taste-profile.json 파싱 실패: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 3. Compare updatedAt lag against operational editorial/taste-profile.json
  const opProfilePath = path.join(repoRoot, 'editorial', 'taste-profile.json');
  let lagDays = null;
  if (fs.existsSync(opProfilePath) && kitUpdatedMs !== null) {
    try {
      const opProfile = JSON.parse(fs.readFileSync(opProfilePath, 'utf-8'));
      const opUpdatedMs = parseIsoDayMs(opProfile?.updatedAt);
      if (opUpdatedMs !== null) {
        lagDays = Math.max(0, Math.round((opUpdatedMs - kitUpdatedMs) / 86_400_000));
        if (lagDays > maxLagDays) {
          const msg = `docs/writing-kit/taste-profile.json(${kitUpdatedAt})이 운영본 editorial/taste-profile.json(${opProfile.updatedAt})보다 ${lagDays}일 뒤처져 있습니다(허용 ${maxLagDays}일). 범용 규칙 백포트 여부를 점검하세요.`;
          if (strict) {
            errors.push(msg);
          } else {
            warnings.push(msg);
          }
        }
      }
    } catch (err) {
      errors.push(
        `editorial/taste-profile.json 파싱 실패: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    lagDays,
  };
}

function main() {
  const strict = process.argv.includes('--strict');
  const rootFlagIdx = process.argv.indexOf('--repo-root');
  const repoRoot =
    rootFlagIdx !== -1 && typeof process.argv[rootFlagIdx + 1] === 'string'
      ? path.resolve(process.argv[rootFlagIdx + 1])
      : DEFAULT_REPO_ROOT;
  const result = runWritingKitSyncCheck({ repoRoot, strict });

  for (const warn of result.warnings) {
    process.stderr.write(`[writing-kit 경고] ${warn}\n`);
  }
  if (!result.ok) {
    process.stderr.write('[writing-kit 검증 실패]\n');
    for (const err of result.errors) {
      process.stderr.write(`  - ${err}\n`);
    }
    process.exit(1);
  }

  const lagLabel = result.lagDays === null ? 'n/a' : `${result.lagDays}d`;
  process.stdout.write(
    `[writing-kit] 검증 통과 (스키마 정상, 도메인 누출 0건, 운영본 대비 드리프트 ${lagLabel})\n`,
  );
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
