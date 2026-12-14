import { useRef } from 'react';
import {
  AVATAR_GENDER_OPTIONS,
  MAX_CUSTOM_NAME_LENGTH,
  sanitizeCustomCharacterName,
  UNIFORM_BABY_FACE,
  UNIFORM_BABY_HAIR,
  type AvatarCustomization,
  type AvatarGenderId,
} from '../../lib/investor-life/avatar-diorama.js';
import { InvestorLifeMakerPreviewSvg } from './InvestorLifePortraitSvg.tsx';

export type AvatarUpdater =
  | AvatarCustomization
  | ((prev: AvatarCustomization) => AvatarCustomization);

export interface InvestorLifeAvatarMakerProps {
  avatar: AvatarCustomization;
  customName: string;
  autoNameHint?: string;
  mode?: 'entry' | 'inline';
  onChangeAvatar: (next: AvatarUpdater) => void;
  onChangeCustomName: (next: string) => void;
}

export function InvestorLifeAvatarMaker({
  avatar,
  customName,
  autoNameHint,
  mode = 'entry',
  onChangeAvatar,
  onChangeCustomName,
}: InvestorLifeAvatarMakerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const handleSelectGender = (gender: AvatarGenderId) => {
    onChangeAvatar((prev) => ({
      ...prev,
      gender,
      hair: UNIFORM_BABY_HAIR,
      faceDetail: UNIFORM_BABY_FACE,
    }));
  };

  const sanitizedPreviewName = sanitizeCustomCharacterName(customName);
  const clearNameButton = customName.length > 0 && (
    <button
      type="button"
      data-testid="il-name-clear-btn"
      aria-label="이름 지우기"
      onClick={() => {
        onChangeCustomName('');
        inputRef.current?.focus({ preventScroll: true });
      }}
      className="absolute top-1/2 right-0.5 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-[14px] leading-none text-[var(--ink-muted)] transition-colors hover:bg-[var(--il-dio-wall)] hover:text-[var(--ink-primary)]"
    >
      ×
    </button>
  );

  if (mode === 'inline') {
    return (
      <div
        id="il-avatar-maker-inline-panel"
        data-testid="il-avatar-maker-inline"
        className="border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-2.5 py-2 text-left sm:px-4 sm:py-2.5"
      >
        <div className="flex items-center gap-2 sm:gap-5">
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden shrink-0 text-[11px] font-semibold text-[var(--ink-secondary)] sm:inline">
              성별
            </span>
            <div
              role="group"
              aria-label="캐릭터 성별 선택"
              className="grid w-[104px] grid-cols-2 gap-0.5 rounded-sm border border-[var(--il-dio-floor-line)] bg-[var(--surface-content)] p-0.5 sm:w-38"
            >
              {AVATAR_GENDER_OPTIONS.map((opt) => {
                const active = avatar.gender === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`il-gender-opt-${opt.id}`}
                    aria-pressed={active}
                    onClick={() => handleSelectGender(opt.id)}
                    className={`min-h-8 cursor-pointer rounded-[2px] px-1.5 py-1 text-[11.5px] font-semibold leading-tight transition-colors sm:min-h-7 sm:px-2 ${
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--il-dio-wall)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <label
              htmlFor="il-inline-name-input"
              className="sr-only sm:not-sr-only sm:shrink-0 sm:text-[11px] sm:font-semibold sm:text-[var(--ink-secondary)]"
            >
              이름 선택
            </label>
            <div className="relative min-w-0 flex-1">
              <input
                ref={inputRef}
                id="il-inline-name-input"
                type="text"
                data-testid="il-name-input"
                maxLength={MAX_CUSTOM_NAME_LENGTH}
                value={customName}
                onChange={(e) => onChangeCustomName(e.target.value)}
                placeholder={
                  autoNameHint
                    ? `이름 (비우면 ${autoNameHint})`
                    : '비우면 시대에 맞는 이름 자동 작명'
                }
                className={`min-h-9 w-full rounded-sm border border-[var(--il-dio-floor-line)] bg-[var(--surface-content)] py-1 pl-2.5 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors focus:border-[var(--ink-primary)] sm:min-h-8 sm:py-1.5 sm:text-xs ${
                  customName.length > 0 ? 'pr-9' : 'pr-2.5'
                }`}
              />
              {clearNameButton}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="il-avatar-maker"
      data-il-avatar-maker
      className="mx-auto w-full max-w-[760px] text-left"
    >
      {/* Full-Width Panoramic Sunlit Nursery Hero Stage */}
      <div
        data-il-maker-stage
        className="relative w-full overflow-hidden border border-[var(--il-dio-floor-line)] bg-[var(--il-dio-wall)]"
      >
        <InvestorLifeMakerPreviewSvg avatar={avatar} />
      </div>

      {/* Integrated Engraved Nameplate + Quiet Single-Row Studio Controls */}
      <div
        data-il-maker-controls
        className="border-x border-b border-[var(--il-dio-floor-line)] bg-[var(--surface-content)] px-3 py-2.5 sm:px-5 sm:py-3"
      >
        <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2 sm:mb-2.5">
          <span
            data-testid="il-maker-name-preview"
            className={`font-editorial-serif truncate text-[14px] font-bold tracking-[-0.02em] sm:text-base ${
              sanitizedPreviewName ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            {sanitizedPreviewName || '시대 자동 작명'}
          </span>
          <span className="shrink-0 text-[11px] font-medium text-[var(--ink-muted)] sm:text-xs">
            <span className="font-mono-num">0</span>세 아기 출발
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            data-il-gender-toggle
            role="group"
            aria-label="캐릭터 성별 선택"
            className="grid w-[104px] shrink-0 grid-cols-2 gap-0.5 rounded-sm border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] p-0.5 sm:w-38"
          >
            {AVATAR_GENDER_OPTIONS.map((opt) => {
              const active = avatar.gender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`il-gender-opt-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => handleSelectGender(opt.id)}
                  className={`min-h-9 cursor-pointer rounded-[2px] px-1.5 py-1.5 text-[11.5px] font-semibold leading-tight transition-colors sm:min-h-8 sm:px-2.5 sm:text-xs ${
                    active
                      ? 'bg-[var(--ink-primary)] text-[var(--surface-content)]'
                      : 'bg-transparent text-[var(--ink-secondary)] hover:bg-[var(--surface-content)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-0 flex-1">
            <label htmlFor="il-entry-name-input" className="sr-only">
              캐릭터 이름 (선택)
            </label>
            <input
              ref={inputRef}
              id="il-entry-name-input"
              type="text"
              data-testid="il-name-input"
              maxLength={MAX_CUSTOM_NAME_LENGTH}
              value={customName}
              onChange={(e) => onChangeCustomName(e.target.value)}
              placeholder="이름 (비우면 자동 작명)"
              className={`min-h-9 w-full rounded-sm border border-[var(--il-dio-floor-line)] bg-[var(--il-tint-soft)] py-1.5 pl-2.5 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors focus:border-[var(--ink-primary)] focus:bg-[var(--surface-content)] sm:pl-3 sm:text-xs ${
                customName.length > 0 ? 'pr-9' : 'pr-2.5 sm:pr-3'
              }`}
            />
            {clearNameButton}
          </div>
        </div>
      </div>
    </div>
  );
}
