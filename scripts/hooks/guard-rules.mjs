import path from 'node:path';

/**
 * Shared declarative safety & quality guard rules (SSOT).
 * Consumed by:
 *   - `.agents/hooks.json` -> `scripts/hooks/agent-guard.mjs` (PreToolUse)
 *   - `.githooks/pre-commit` -> `scripts/hooks/git-pre-commit.mjs` (staged diff)
 *
 * When adding a rule from a postmortem incident, attach its `incidentId`
 * from `docs/incidents/LOG.md` so feedback loops remain traceable.
 */

export const SECRET_PATH_PATTERNS = [
  {
    id: 'secret-env-file',
    ruleRef: '.gitignore#Environment',
    incidentId: null,
    match: (relPath) =>
      /(?:^|\/)\.env(?:\..+)?$/i.test(relPath) && !/(?:^|\/)\.env\.example$/i.test(relPath),
    message: '환경변수 비밀 파일(.env / .env.*)은 에이전트 편집 및 커밋이 금지되어 있습니다.',
  },
  {
    id: 'secret-dev-vars',
    ruleRef: '.gitignore#Environment',
    incidentId: null,
    match: (relPath) => /(?:^|\/)\.dev\.vars(?:\..+)?$/i.test(relPath),
    message: 'Cloudflare 로컬 비밀 파일(.dev.vars)은 에이전트 편집 및 커밋이 금지되어 있습니다.',
  },
  {
    id: 'secret-directory',
    ruleRef: '.gitignore#Environment',
    incidentId: null,
    match: (relPath) => /(?:^|\/)\.secrets(?:\/|$)/i.test(relPath),
    message: '.secrets/ 디렉터리 하위 인증 파일은 편집 및 커밋이 금지되어 있습니다.',
  },
  {
    id: 'secret-service-account',
    ruleRef: '.gitignore#Environment',
    incidentId: null,
    match: (relPath) => /\.service-account\.json$/i.test(relPath),
    message: '서비스 계정 키 파일(*.service-account.json)은 편집 및 커밋이 금지되어 있습니다.',
  },
];

export const SECRET_CONTENT_PATTERNS = [
  {
    id: 'secret-google-api-key',
    ruleRef: 'GEMINI.md#secrets',
    incidentId: null,
    pattern: /\bAIzaSy[0-9A-Za-z_-]{33}\b/,
    message: 'Google API 키(AIzaSy...) 패턴이 감지되었습니다. 코드나 문서에 직접 넣지 마세요.',
  },
  {
    id: 'secret-github-token',
    ruleRef: 'GEMINI.md#secrets',
    incidentId: null,
    pattern: /\b(?:ghp_[0-9A-Za-z]{36}|github_pat_[0-9A-Za-z_]{40,})\b/,
    message: 'GitHub 개인 액세스 토큰 패턴이 감지되었습니다.',
  },
  {
    id: 'secret-private-key-header',
    ruleRef: 'GEMINI.md#secrets',
    incidentId: null,
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
    message: '개인키(PRIVATE KEY) 블록이 감지되었습니다.',
  },
];

export const CODE_GUARD_RULES = [
  {
    id: 'no-type-lint-suppressions',
    ruleRef: 'editorial/app-engineering-budgets.json#maxSuppressionCount',
    incidentId: null,
    include: /^(?:apps\/web\/src|packages\/[^/]+\/src|scripts)\/.*\.(?:ts|tsx|astro|mjs|js)$/i,
    exclude: /(?:^|\/)(?:tests?|e2e)\/|static-audit\.ts$|guard-rules\.mjs$/i,
    checkLine: (line) =>
      /(?:\/\/+|\/\*+)\s*(?:@ts-(?:ignore|nocheck|expect-error)|eslint-disable(?:-next-line|-line)?)\b/.test(
        line,
      ),
    message:
      '타입/린트 억제 주석(@ts-ignore, @ts-expect-error, eslint-disable) 추가는 Anti-Goodhart 예산(0건) 위반입니다.',
  },
  {
    id: 'no-focused-tests',
    ruleRef: 'editorial/app-engineering-budgets.json#maxSkippedTests',
    incidentId: null,
    include: /\.(?:test|spec)\.(?:ts|tsx|mjs|js)$/i,
    exclude: /hooks-and-writing-kit\.test\.ts$/i,
    checkLine: (line) => /\b(?:describe|it|test|suite)\.only\s*\(/.test(line),
    message: '포커스 테스트(.only)는 전체 테스트 회귀 검증을 무력화하므로 금지되어 있습니다.',
  },
  {
    id: 'no-glassmorphism',
    ruleRef: 'editorial/app-rsi-taste.json#rule-app-warm-editorial-tokens',
    incidentId: null,
    include: /^apps\/web\/src\/.*\.(?:astro|tsx)$/i,
    exclude: /(?:^|\/)(?:tests?|e2e)\//i,
    checkLine: (line) => /\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b/.test(line),
    message: '글래스모피즘(backdrop-blur) 클래스는 라운드 디자인 시스템에서 금지되어 있습니다.',
  },
  {
    id: 'no-ai-slop-callout',
    ruleRef: 'GEMINI.md#UI·컴포넌트 정보 밀도 규칙',
    incidentId: null,
    include: /^apps\/web\/src\/.*\.(?:astro|tsx)$/i,
    exclude: /(?:^|\/)(?:tests?|e2e)\//i,
    checkLine: (line) =>
      /\bborder-l-\[3px\]|\bborder-l-4\b/.test(line) && /rounded|bg-/.test(line),
    message:
      'AI 슬롭 콜아웃 박스(border-l-[3px]/border-l-4 + rounded/bg- 조합)는 금지되어 있습니다. 헤어라인 구분선을 사용하세요.',
  },
];

export const DANGEROUS_COMMAND_RULES = [
  {
    id: 'no-force-push',
    ruleRef: 'GEMINI.md#커밋·푸시 완료 기준',
    incidentId: null,
    pattern: /\bgit\s+push\b[^\r\n;|&]*(?:\s--force(?:-with-lease)?\b|\s-f\b)/i,
    decision: 'deny',
    message: '원격 히스토리를 덮어쓰는 강제 푸시(git push --force / -f)는 차단되어 있습니다.',
  },
  {
    id: 'no-hard-reset',
    ruleRef: 'GEMINI.md#안전 작업 기준',
    incidentId: null,
    pattern: /\bgit\s+reset\s+--hard\b/i,
    decision: 'ask',
    message: '작업 트리를 파괴하는 git reset --hard 실행 전 사용자 확인이 필요합니다.',
  },
  {
    id: 'no-verify-bypass',
    ruleRef: 'editorial/app-engineering-budgets.json#anti-goodhart',
    incidentId: 'INC-20261224-01',
    pattern: /\bgit\s+(?:commit|push)\b[^\r\n;|&]*(?:\s--no-verify\b|\s-n\b)/i,
    decision: 'deny',
    message: '로컬 검증 훅을 우회하는 --no-verify 플래그는 사용할 수 없습니다.',
  },
  {
    id: 'no-stage-secrets',
    ruleRef: '.gitignore#Environment',
    incidentId: null,
    pattern: /\bgit\s+add\b[^\r\n;|&]*(?:^|\s)(?:-f\s+)?(?:\.env(?:\.local)?|\.dev\.vars|\.secrets(?:\/|\b))/i,
    decision: 'deny',
    message: '비밀 파일(.env, .dev.vars, .secrets)을 Git 스테이징에 추가할 수 없습니다.',
  },
];

const SQL_WRITE_KEYWORD_RE =
  /\b(?:INSERT|UPDATE|DELETE|REPLACE|ALTER|CREATE|DROP|ATTACH|DETACH|VACUUM|REINDEX|BEGIN|COMMIT|ROLLBACK)\b/i;
const SQL_READONLY_START_RE = /^\s*(?:--[^\r\n]*\r?\n\s*)*(?:SELECT|WITH|PRAGMA|EXPLAIN)\b/i;

function extractWranglerSqlCommand(segment) {
  const match = /--command(?:=|\s+)(?:"([^"]*)"|'([^']*)'|(\S+))/i.exec(segment);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? null;
}

export function isRemoteD1WriteCommand(commandLine) {
  if (typeof commandLine !== 'string' || !/\bwrangler\s+d1\b/i.test(commandLine)) {
    return false;
  }

  const segments = commandLine.split(/(?:&&|\|\||;|\r?\n)/);
  for (const segment of segments) {
    if (!/\bwrangler\s+d1\b/i.test(segment)) continue;
    if (!/--remote\b/i.test(segment)) continue;

    if (/\bmigrations\s+apply\b/i.test(segment)) {
      return true;
    }
    if (/\bexecute\b/i.test(segment)) {
      if (/--file(?:=|\s+)/i.test(segment)) {
        return true;
      }
      const sql = extractWranglerSqlCommand(segment);
      if (!sql) return true;
      if (SQL_WRITE_KEYWORD_RE.test(sql) || !SQL_READONLY_START_RE.test(sql)) {
        return true;
      }
      continue;
    }
    if (/\bwrangler\s+d1\s+(?:info|list|migrations\s+list)\b/i.test(segment)) {
      continue;
    }
    if (/\bwrangler\s+d1\s+(?:delete|create|time-travel\s+restore)\b/i.test(segment)) {
      return true;
    }
  }

  return false;
}

function isMainRefspec(token) {
  const cleaned = token.replace(/^['"]|['"]$/g, '');
  if (cleaned === 'main' || cleaned === 'refs/heads/main') return true;
  if (cleaned.includes(':')) {
    const dest = cleaned.split(':').pop() ?? '';
    return dest === 'main' || dest === 'refs/heads/main';
  }
  return false;
}

export function checkRemoteMainPushCommand(commandLine, context = {}) {
  if (context.workEnv !== 'remote') return null;
  if (typeof commandLine !== 'string' || !/\bgit\s+push\b/i.test(commandLine)) return null;

  const segments = commandLine.split(/(?:&&|\|\||;|\r?\n)/);
  for (const segment of segments) {
    const match = /\bgit\s+push\b(.*)$/i.exec(segment);
    if (!match) continue;

    const rawTail = match[1].trim();
    const tokens = rawTail ? rawTail.split(/\s+/).filter(Boolean) : [];
    const positional = [];

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (tok === '--repo' || tok === '-o' || tok === '--push-option' || tok === '--receive-pack') {
        i += 1;
        continue;
      }
      if (tok.startsWith('-')) continue;
      positional.push(tok);
    }

    const refspecs = positional.slice(1);
    const explicitlyTargetsMain =
      refspecs.some((ref) => isMainRefspec(ref)) ||
      (positional.length === 1 && isMainRefspec(positional[0]));
    const implicitlyTargetsMain = refspecs.length === 0 && context.currentBranch === 'main';

    if (explicitlyTargetsMain || implicitlyTargetsMain) {
      return {
        id: 'remote-direct-main-push',
        ruleRef: 'GEMINI.md#로컬·Remote 병행 작업 규칙',
        incidentId: null,
        decision: 'ask',
        message:
          'Remote 환경에서 main 브랜치 직접 푸시는 로컬 작업과 충돌할 수 있습니다. npm run branch:start -- feat <주제>로 브랜치를 분리해 PR 병합하는 것이 원칙입니다.',
      };
    }
  }

  return null;
}

export const PROTECTED_CONFIRM_PATHS = [
  {
    id: 'confirm-budget-edit',
    ruleRef: 'editorial/app-rsi-taste.json#rule-app-anti-goodhart-constraints',
    incidentId: null,
    match: (relPath) => relPath === 'editorial/app-engineering-budgets.json',
    message:
      '엔지니어링 예산 파일(editorial/app-engineering-budgets.json) 수정입니다. 기준 완화(Goodhart)가 아닌지 확인해 주세요.',
  },
];

export function normalizeRepoRelativePath(targetPath, repoRoot) {
  if (typeof targetPath !== 'string' || targetPath.trim() === '') return '';
  const cleaned = targetPath.trim();
  const resolved = path.isAbsolute(cleaned)
    ? path.resolve(cleaned)
    : path.resolve(repoRoot, cleaned);
  const rel = path.relative(repoRoot, resolved).replace(/\\/g, '/');
  if (rel.startsWith('..')) {
    return cleaned.replace(/\\/g, '/');
  }
  return rel;
}

export function checkSecretPath(relPath) {
  for (const rule of SECRET_PATH_PATTERNS) {
    if (rule.match(relPath)) {
      return rule;
    }
  }
  return null;
}

export function checkConfirmPath(relPath) {
  for (const rule of PROTECTED_CONFIRM_PATHS) {
    if (rule.match(relPath)) {
      return rule;
    }
  }
  return null;
}

export function scanContentViolations(relPath, content) {
  const violations = [];
  if (typeof content !== 'string' || content.length === 0) return violations;

  const isGuardRuleSelf = /scripts\/hooks\/guard-rules\.mjs$/i.test(relPath);
  if (!isGuardRuleSelf) {
    for (const rule of SECRET_CONTENT_PATTERNS) {
      if (rule.pattern.test(content)) {
        violations.push({
          ruleId: rule.id,
          ruleRef: rule.ruleRef,
          incidentId: rule.incidentId,
          line: null,
          message: rule.message,
        });
      }
    }
  }

  const lines = content.split(/\r\n?|\n/);
  for (const rule of CODE_GUARD_RULES) {
    if (rule.include && !rule.include.test(relPath)) continue;
    if (rule.exclude && rule.exclude.test(relPath)) continue;

    for (let i = 0; i < lines.length; i += 1) {
      if (rule.checkLine(lines[i])) {
        violations.push({
          ruleId: rule.id,
          ruleRef: rule.ruleRef,
          incidentId: rule.incidentId,
          line: i + 1,
          message: rule.message,
        });
        break;
      }
    }
  }

  return violations;
}

export function checkCommandSafety(commandLine, context = {}) {
  if (typeof commandLine !== 'string' || commandLine.trim() === '') return null;
  for (const rule of DANGEROUS_COMMAND_RULES) {
    if (rule.pattern.test(commandLine)) {
      return rule;
    }
  }
  if (isRemoteD1WriteCommand(commandLine)) {
    return {
      id: 'confirm-remote-d1-write',
      ruleRef: 'GEMINI.md#로컬·Remote 병행 작업 규칙',
      incidentId: null,
      decision: 'ask',
      message:
        '원격 D1(second-order-db) 쓰기·마이그레이션은 한 번에 한 환경에서만 실행해야 합니다. npm run sync:check로 origin/main 동기화 및 브랜치 충돌 여부를 확인한 뒤 승인해 주세요.',
    };
  }
  const remotePushRule = checkRemoteMainPushCommand(commandLine, context);
  if (remotePushRule) {
    return remotePushRule;
  }
  return null;
}
