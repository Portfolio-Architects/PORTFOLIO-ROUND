import type { LifeArchiveStorage } from '../../lib/investor-life/archive-storage.js';
import {
  derivePortraitSpec,
  deriveSeedAvatar,
  sanitizeAvatarCustomization,
} from '../../lib/investor-life/avatar-diorama.js';
import { BIRTH_TIER_META, formatKrwMan } from '../../lib/investor-life/birth.js';
import { InvestorLifeAvatarPortrait } from './InvestorLifePortraitSvg.tsx';

interface InvestorLifeArchiveDrawerProps {
  archive: LifeArchiveStorage;
  open: boolean;
  onToggle: () => void;
}

export function InvestorLifeArchiveDrawer({
  archive,
  open,
  onToggle,
}: InvestorLifeArchiveDrawerProps) {
  return (
    <div data-il-archive-drawer className="border-t border-[var(--border-hairline)] pt-3.5 sm:pt-5">
      <button
        type="button"
        data-testid="il-archive-toggle"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left"
      >
        <span className="font-editorial-serif text-[16px] font-bold text-[var(--ink-primary)]">
          내 인생 아카이브
        </span>
        <span className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
          <span
            data-testid="il-archive-count"
            className="font-bold text-[var(--ink-primary)]"
          >
            <span className="font-mono-num">{archive.records.length}</span>편
          </span>
          <span aria-hidden="true">{open ? '접기' : '펼치기'}</span>
        </span>
      </button>

      {open && (
        <div data-testid="il-archive-list" className="mt-4 space-y-3">
          {archive.records.length === 0 ? (
            <p className="py-3 text-[13px] text-[var(--ink-muted)]">
              아직 완주한 생애 기록이 없습니다. 한 평생을 마치면 고유한 생애 기록이 이곳에 차곡차곡 쌓입니다.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              {archive.records.slice(0, 40).map((rec) => {
                const avatar = rec.avatar
                  ? sanitizeAvatarCustomization(rec.avatar)
                  : deriveSeedAvatar(rec.seed || rec.id);
                const portraitSpec = derivePortraitSpec({
                  avatar,
                  age: rec.finalAge,
                  year: rec.finalYear,
                  career: rec.finalCareer,
                  bioAugmentLevel: rec.bioAugmentLevel,
                  lifeAxis: rec.lifeAxis,
                });

                return (
                  <div
                    key={rec.id}
                    data-testid={`il-archive-item-${rec.id}`}
                    className="flex items-start gap-3 py-3"
                  >
                    <InvestorLifeAvatarPortrait
                      spec={portraitSpec}
                      size={44}
                      testId={`il-archive-portrait-${rec.id}`}
                      label={`${rec.characterName ?? rec.title} 최종 초상`}
                      className="mt-0.5 h-[42px] w-[42px] sm:h-[46px] sm:w-[46px]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <span className="break-keep text-[14px] font-bold text-[var(--ink-primary)]">
                            {rec.title}
                          </span>
                          <span className="ml-2 text-[11.5px] font-semibold text-[var(--accent-ink)]">
                            {rec.lifeAxisLabel}
                          </span>
                        </div>
                        <span className="shrink-0 tabular-num text-xs font-bold text-[var(--ink-secondary)]">
                          {formatKrwMan(rec.finalNetWorthMan)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[11.5px] text-[var(--ink-muted)]">
                        {rec.characterName && (
                          <span className="font-semibold text-[var(--ink-secondary)]">
                            {rec.characterName}
                          </span>
                        )}
                        <span>
                          <span className="font-mono-num">{rec.birthYear}</span>~
                          <span className="font-mono-num">{rec.finalYear}</span> (
                          <span className="font-mono-num">{rec.finalAge}</span>세)
                        </span>
                        <span>{rec.birthCityName}</span>
                        <span>{BIRTH_TIER_META[rec.birthTier]?.shortLabel ?? rec.birthTier}</span>
                        <span>
                          <span className="font-mono-num">{rec.turnCount}</span>회 선택
                        </span>
                      </div>
                      {rec.legacyLine && (
                        <p className="mt-1 break-keep text-[12.5px] leading-[1.55] text-[var(--ink-secondary)]">
                          {rec.legacyLine}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
