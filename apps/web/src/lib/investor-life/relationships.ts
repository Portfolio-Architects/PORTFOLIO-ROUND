import { nextRandom } from './birth.js';
import { deriveLifeCast, withParticle } from './story-immersion.js';
import type {
  BirthProfile,
  CareerId,
  LifeFeedEntry,
  RelationshipMember,
  RelationshipRole,
} from './types.js';

const SECOND_PARTNER_POOLS = {
  early: ['순옥', '말자', '봉수', '길남', '옥례', '춘식'],
  mid: ['영애', '선희', '병호', '정수', '미자', '태수'],
  modern: ['유리', '혜진', '승현', '민우', '나연', '동욱'],
  young: ['서윤', '하린', '지호', '수호', '다은', '시현'],
} as const;

export function deriveSecondPartnerTitle(
  profile: Pick<BirthProfile, 'seed' | 'birthYear'>,
  excludeName?: string,
): string {
  const pool =
    profile.birthYear < 1950
      ? SECOND_PARTNER_POOLS.early
      : profile.birthYear < 1975
        ? SECOND_PARTNER_POOLS.mid
        : profile.birthYear < 1995
          ? SECOND_PARTNER_POOLS.modern
          : SECOND_PARTNER_POOLS.young;
  const startIdx = hashRelUint(profile.seed, 0x9b4f) % pool.length;
  for (let i = 0; i < pool.length; i += 1) {
    const candidate = `${pool[(startIdx + i) % pool.length]!} 씨`;
    if (candidate !== excludeName) return candidate;
  }
  return `${pool[startIdx]!} 씨`;
}

export function hasLivingParent(
  relationships: readonly RelationshipMember[] | undefined,
): boolean {
  if (!relationships || relationships.length === 0) return true;
  return relationships.some(
    (m) => (m.id === 'mother' || m.id === 'father') && m.status === 'active',
  );
}

function clampCloseness(val: number): number {
  if (!Number.isFinite(val)) return 50;
  return Math.max(0, Math.min(100, Math.round(val)));
}

function hashRelUint(seed: number, salt: number): number {
  let x = (seed ^ salt) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

const CHILD_NAME_POOLS = {
  early: ['영민', '순희', '철호', '정임', '성수', '옥자'],
  mid: ['준영', '미영', '현수', '은영', '진호', '선미'],
  modern: ['민재', '서현', '지호', '수빈', '예린', '도훈'],
  young: ['이준', '아린', '유찬', '하린', '시윤', '채아'],
} as const;

export function deriveChildName(profile: Pick<BirthProfile, 'seed' | 'birthYear'>): string {
  const childBirthApprox = profile.birthYear + 30;
  const pool =
    childBirthApprox < 1965
      ? CHILD_NAME_POOLS.early
      : childBirthApprox < 1995
        ? CHILD_NAME_POOLS.mid
        : childBirthApprox < 2020
          ? CHILD_NAME_POOLS.modern
          : CHILD_NAME_POOLS.young;
  return pool[hashRelUint(profile.seed, 0x8e2d) % pool.length]!;
}

function describeClosenessNote(
  id: RelationshipRole,
  closeness: number,
  age: number,
  metAge: number,
  flags: readonly string[],
): string {
  if (id === 'mother' || id === 'father') {
    if (age < 20) return closeness >= 72 ? '곁에서 든든히 챙겨 주는 중' : '바쁜 살림 속에서도 마음을 써 주는 중';
    if (closeness >= 75) return '자주 안부를 나누며 든든히 의지하는 사이';
    if (closeness >= 50) return '명절과 가끔 안부로 정을 이어 가는 사이';
    return '연락이 뜸해져 마음 한쪽이 쓰이는 사이';
  }
  if (id === 'friend') {
    if (age < 20) return '학교와 동네를 함께 누비는 단짝';
    if (closeness >= 75) return '속마음과 진로 고민까지 터놓는 오랜 단짝';
    if (closeness >= 50) return '가끔 만나 서로 근황을 나누는 친구';
    return '사는 게 바빠져 연락이 뜸해진 옛 친구';
  }
  if (id === 'mentor') {
    if (closeness >= 75) return '이직과 커리어 갈림길마다 조언을 아끼지 않는 멘토';
    if (closeness >= 50) return '일터에서 종종 조언을 구하는 선배';
    return '바쁜 업무 속에 거리가 조금 생긴 선배';
  }
  if (id === 'partner') {
    if (flags.includes('jolhon_living')) return '서로의 공간을 존중하며 지내는 사이';
    if (flags.includes('married')) {
      if (closeness >= 75) return '살림과 미래를 한마음으로 꾸려 가는 배우자';
      if (closeness >= 50) return '일상과 가계를 함께 나누는 배우자';
      return '대화가 줄어들어 마음을 다시 맞출 필요가 있는 사이';
    }
    if (flags.includes('cohabiting_partner')) {
      return closeness >= 68 ? '함께 살림을 나누며 든든히 기대는 동반자' : '함께 지내며 호흡을 맞춰 가는 동반자';
    }
    if (closeness >= 72) return '미래를 함께 그려 보며 깊어지는 연인';
    if (closeness >= 48) return '바쁜 일상 속에서 정을 쌓아 가는 연인';
    return '만남이 뜸해져 마음을 챙겨야 할 연인';
  }
  // child
  const childAge = Math.max(0, age - metAge);
  if (childAge < 8) return '하루가 다르게 자라며 집안에 웃음을 채우는 중';
  if (childAge < 19) return '한창 배우고 성장하며 대화가 필요한 시기';
  if (childAge < 28) return '사회 첫발을 준비하며 응원하는 시기';
  return closeness >= 68 ? '독립한 뒤에도 자주 찾아오는 든든한 자녀' : '각자 바쁘게 살며 가끔 안부를 나누는 자녀';
}

export function createInitialRelationships(profile: BirthProfile): RelationshipMember[] {
  const cast = deriveLifeCast(profile);
  const childName = deriveChildName(profile);
  const socialBoost = profile.trait === 'social' ? 6 : 0;
  const motherBase = clampCloseness(72 + (hashRelUint(profile.seed, 0x101) % 11) + socialBoost);
  const fatherBase = clampCloseness(66 + (hashRelUint(profile.seed, 0x202) % 13) + socialBoost);

  return [
    {
      id: 'mother',
      roleLabel: '어머니',
      name: '어머니',
      closeness: motherBase,
      status: 'active',
      metAge: 0,
      note: '곁에서 첫걸음을 돌보는 중',
      lastInteractedAge: 0,
    },
    {
      id: 'father',
      roleLabel: '아버지',
      name: '아버지',
      closeness: fatherBase,
      status: 'active',
      metAge: 0,
      note: '가족 살림을 꾸려 가는 중',
      lastInteractedAge: 0,
    },
    {
      id: 'friend',
      roleLabel: '단짝 친구',
      name: cast.friend,
      closeness: 0,
      status: 'not_met',
      metAge: 7,
      note: '학교에 들어가며 만날 단짝',
      lastInteractedAge: null,
    },
    {
      id: 'mentor',
      roleLabel: profile.birthYear + 23 < 1975 ? '일터 선배' : '직장 멘토',
      name: cast.mentor,
      closeness: 0,
      status: 'not_met',
      metAge: 23,
      note: '사회에 나간 뒤 만날 선배',
      lastInteractedAge: null,
    },
    {
      id: 'partner',
      roleLabel: '연인',
      name: cast.partnerTitle,
      closeness: 0,
      status: 'not_met',
      metAge: 25,
      note: '성인이 된 뒤 만날 인연',
      lastInteractedAge: null,
    },
    {
      id: 'child',
      roleLabel: '자녀',
      name: childName,
      closeness: 0,
      status: 'not_met',
      metAge: 32,
      note: '가정을 꾸린 뒤 맞이할 새 식구',
      lastInteractedAge: null,
    },
  ];
}

export function getRelationshipById(
  relationships: readonly RelationshipMember[],
  id: RelationshipRole,
): RelationshipMember | undefined {
  return relationships.find((m) => m.id === id);
}

export function getActiveRelationships(
  relationships: readonly RelationshipMember[],
): RelationshipMember[] {
  return relationships.filter((m) => m.status === 'active');
}

export function getRelationCloseness(
  relationships: readonly RelationshipMember[],
  id: RelationshipRole,
): number {
  const member = relationships.find((m) => m.id === id);
  if (!member || member.status !== 'active') return 0;
  return member.closeness;
}

export function applyRelationshipDeltas(
  relationships: readonly RelationshipMember[],
  deltas: Partial<Record<RelationshipRole, number>> | undefined,
  age: number,
  flags: readonly string[],
): RelationshipMember[] {
  if (!deltas) return [...relationships];
  return relationships.map((member) => {
    const delta = deltas[member.id];
    if (!delta) return member;
    if (member.status !== 'active') return member;
    const nextCloseness = clampCloseness(member.closeness + delta);
    return {
      ...member,
      closeness: nextCloseness,
      lastInteractedAge: delta > 0 ? age : member.lastInteractedAge,
      note: describeClosenessNote(member.id, nextCloseness, age, member.metAge, flags),
    };
  });
}

export function activateRelationshipMember(
  relationships: readonly RelationshipMember[],
  id: RelationshipRole,
  age: number,
  initialCloseness: number,
  flags: readonly string[],
  customRoleLabel?: string,
  customName?: string,
): RelationshipMember[] {
  return relationships.map((member) => {
    if (member.id !== id) return member;
    if (member.status === 'passed') return member;
    const closeness = clampCloseness(
      member.status === 'active' ? Math.max(member.closeness, initialCloseness) : initialCloseness,
    );
    const metAge = member.status === 'not_met' || member.status === 'estranged' ? age : member.metAge;
    return {
      ...member,
      name: customName ?? member.name,
      roleLabel: customRoleLabel ?? member.roleLabel,
      status: 'active',
      closeness,
      metAge,
      lastInteractedAge: age,
      note: describeClosenessNote(id, closeness, age, metAge, flags),
    };
  });
}

export function syncRelationshipsWithState(params: {
  relationships: readonly RelationshipMember[];
  age: number;
  career: CareerId;
  flags: readonly string[];
  eventId?: string;
  choiceId?: string;
}): RelationshipMember[] {
  const { age, career, flags, eventId } = params;
  const has = (f: string) => flags.includes(f);

  return params.relationships.map((member) => {
    if (member.status === 'passed') return member;

    // 1. Childhood friend activates from age 7
    if (member.id === 'friend' && member.status === 'not_met' && age >= 7) {
      const closeness = 68;
      return {
        ...member,
        status: 'active',
        closeness,
        metAge: age,
        lastInteractedAge: age,
        note: describeClosenessNote('friend', closeness, age, age, flags),
      };
    }

    // 2. Workplace mentor activates when starting work or reaching age 23+ adult job
    if (
      member.id === 'mentor' &&
      member.status === 'not_met' &&
      age >= 20 &&
      career !== 'infant' &&
      career !== 'student' &&
      career !== 'retired'
    ) {
      const closeness = 58;
      return {
        ...member,
        status: 'active',
        closeness,
        metAge: age,
        lastInteractedAge: age,
        note: describeClosenessNote('mentor', closeness, age, age, flags),
      };
    }

    // 3. Partner / Spouse sync from marriage, cohabitation, divorce, remarriage
    if (member.id === 'partner') {
      if (has('married')) {
        const nextCloseness =
          member.status === 'active'
            ? clampCloseness(
                member.roleLabel !== '배우자' ? Math.max(member.closeness + 10, 76) : member.closeness,
              )
            : 76;
        const metAge = member.status === 'not_met' ? age : member.metAge;
        return {
          ...member,
          status: 'active',
          roleLabel: '배우자',
          closeness: nextCloseness,
          metAge,
          lastInteractedAge: member.roleLabel !== '배우자' ? age : member.lastInteractedAge,
          note: describeClosenessNote('partner', nextCloseness, age, metAge, flags),
        };
      }
      if (has('cohabiting_partner')) {
        const nextCloseness =
          member.status === 'active' ? Math.max(member.closeness, 70) : 70;
        const metAge = member.status === 'not_met' ? age : member.metAge;
        return {
          ...member,
          status: 'active',
          roleLabel: '동반자',
          closeness: nextCloseness,
          metAge,
          lastInteractedAge: age,
          note: describeClosenessNote('partner', nextCloseness, age, metAge, flags),
        };
      }
      if (
        (has('divorced') || has('twilight_divorce')) &&
        member.status === 'active' &&
        (member.roleLabel === '배우자' ||
          eventId === 'life_40_midlife_divorce_crossroad' ||
          eventId === 'senior_65_twilight_divorce_jolhon')
      ) {
        return {
          ...member,
          status: 'estranged',
          roleLabel: '전 배우자',
          closeness: Math.min(member.closeness, 24),
          note: '각자의 길을 걷기로 정리한 사이',
        };
      }
      if (eventId === 'life_23_dating_budget' && member.status === 'not_met') {
        const closeness = 64;
        return {
          ...member,
          status: 'active',
          roleLabel: '연인',
          closeness,
          metAge: age,
          lastInteractedAge: age,
          note: describeClosenessNote('partner', closeness, age, age, flags),
        };
      }
    }

    // 4. Child activates when has_child flag is set
    if (member.id === 'child' && member.status === 'not_met' && has('has_child')) {
      const closeness = 84;
      return {
        ...member,
        status: 'active',
        closeness,
        metAge: age,
        lastInteractedAge: age,
        note: describeClosenessNote('child', closeness, age, age, flags),
      };
    }

    // Refresh contextual note for active members
    if (member.status === 'active') {
      return {
        ...member,
        note: describeClosenessNote(member.id, member.closeness, age, member.metAge, flags),
      };
    }

    return member;
  });
}

export function settleRelationshipsOneYear(params: {
  relationships: readonly RelationshipMember[];
  age: number;
  year: number;
  flags: readonly string[];
  rngState: number;
}): {
  relationships: RelationshipMember[];
  rngState: number;
  feedEntries: LifeFeedEntry[];
} {
  let rng = params.rngState;
  const feedEntries: LifeFeedEntry[] = [];
  const nextAge = params.age + 1;
  const nextYear = params.year + 1;

  const updated = params.relationships.map((member) => {
    if (member.status !== 'active') return member;

    // Realistic parental aging & natural passing (parents roughly 27~30 years older than player)
    if ((member.id === 'mother' || member.id === 'father') && nextAge >= 48) {
      const parentApproxAge = nextAge + (member.id === 'father' ? 29 : 27);
      const eraFactor = nextYear < 1965 ? 1.45 : nextYear < 2000 ? 1.05 : nextYear >= 2056 ? 0.55 : 0.85;
      const baseHazard =
        parentApproxAge >= 102
          ? 0.45
          : parentApproxAge >= 92
            ? 0.22
            : parentApproxAge >= 84
              ? 0.11
              : parentApproxAge >= 76
                ? 0.045
                : 0.012;
      const step = nextRandom(rng);
      rng = step.nextState;
      if (step.value < Math.min(0.8, baseHazard * eraFactor)) {
        feedEntries.push({
          id: `rel_pass_${member.id}_${nextAge}`,
          age: nextAge,
          year: nextYear,
          kind: 'relation',
          title: `${withParticle(member.roleLabel, 'waGwa')}의 이별`,
          text:
            member.closeness >= 68
              ? `${member.roleLabel}께서 평온히 눈을 감으셨습니다. 함께 나눈 세월이 오래 마음에 남습니다.`
              : `${member.roleLabel}께서 별세하셨습니다. 바쁘다는 핑계로 자주 뵙지 못한 아쉬움이 남습니다.`,
          tone: 'neutral',
        });
        return {
          ...member,
          status: 'passed' as const,
          note: `${nextAge}세에 평온히 영면`,
        };
      }
    }

    // Gentle closeness drift if uncontacted for 7+ years during adulthood (floor 28)
    let closeness = member.closeness;
    const yearsSinceContact =
      member.lastInteractedAge !== null ? nextAge - member.lastInteractedAge : nextAge - member.metAge;
    if (
      nextAge >= 22 &&
      yearsSinceContact >= 7 &&
      closeness > 28 &&
      member.id !== 'child'
    ) {
      closeness = clampCloseness(closeness - 1);
    }

    return {
      ...member,
      closeness,
      note: describeClosenessNote(member.id, closeness, nextAge, member.metAge, params.flags),
    };
  });

  return {
    relationships: updated,
    rngState: rng,
    feedEntries,
  };
}
