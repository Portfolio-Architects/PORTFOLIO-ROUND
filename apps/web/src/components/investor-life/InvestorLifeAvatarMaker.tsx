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
  const handleSelectGender = (gender: AvatarGenderId) => {
    onChangeAvatar((prev) => ({
      ...prev,
      gender,
      hair: UNIFORM_BABY_HAIR,
      faceDetail: UNIFORM_BABY_FACE,
    }));
  };

  const sanitizedPreviewName = sanitizeCustomCharacterName(customName);

  if (mode === 'inline') {
    return (
      <div
        data-testid="il-avatar-maker-inline"
        className="space-y-2 border-y border-[var(--border-hairline)] bg-[var(--surface-recessed)]/35 px-3 py-2.5 text-left sm:px-4 sm:py-3"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center sm:gap-3">
          <span className="text-[11px] font-semibold text-[var(--ink-secondary)] sm:col-span-2">
            성별
          </span>
          <div className="grid grid-cols-2 gap-1.5 sm:col-span-4">
            {AVATAR_GENDER_OPTIONS.map((opt) => {
              const active = avatar.gender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`il-gender-opt-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => handleSelectGender(opt.id)}
                  className={`cursor-pointer rounded-sm border px-2 py-1 text-[11.5px] font-semibold transition-colors ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <label
            htmlFor="il-inline-name-input"
            className="text-[11px] font-semibold text-[var(--ink-secondary)] sm:col-span-2 sm:text-right"
          >
            이름 선택
          </label>
          <div className="sm:col-span-4">
            <input
              id="il-inline-name-input"
              type="text"
              data-testid="il-name-input"
              maxLength={MAX_CUSTOM_NAME_LENGTH}
              value={customName}
              onChange={(e) => onChangeCustomName(e.target.value)}
              placeholder={
                autoNameHint
                  ? `비우면 자동 작명 (${autoNameHint})`
                  : '비우면 시대에 맞는 이름 자동 작명'
              }
              className="w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-1.5 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink-primary)] focus:outline-none"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="il-avatar-maker"
      data-il-avatar-maker
      className="mx-auto w-full max-w-[620px] border-y border-[var(--border-hairline)] py-3 text-left sm:py-4"
    >
      <div className="flex items-stretch gap-3.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-5">
        {/* Single Uniform 0-Year-Old Baby Preview */}
        <div className="shrink-0 sm:col-span-5">
          <div
            data-il-maker-stage
            className="relative h-[96px] w-[112px] overflow-hidden border border-[var(--border-hairline)] bg-[var(--il-dio-wall,#F5F1E7)] sm:h-[152px] sm:w-full"
          >
            <InvestorLifeMakerPreviewSvg avatar={avatar} />
          </div>
        </div>

        {/* Clean Gender Toggle + Optional Name Input */}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 sm:col-span-7 sm:gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <span
              data-testid="il-maker-name-preview"
              className="truncate text-[13px] font-bold text-[var(--ink-primary)] sm:text-[14.5px]"
            >
              {sanitizedPreviewName || '시대 자동 작명'}
            </span>
            <span className="shrink-0 text-[11px] text-[var(--ink-muted)]">
              <span className="font-mono-num">0</span>세 아기 출발
            </span>
          </div>

          <div>
            <div className="mb-1 text-[11px] font-semibold text-[var(--ink-muted)]">성별</div>
            <div
              data-il-gender-toggle
              role="group"
              aria-label="캐릭터 성별 선택"
              className="grid grid-cols-2 gap-1.5"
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
                    className={`cursor-pointer rounded-sm border px-2 py-1.5 text-[12px] font-semibold leading-tight transition-colors ${
                      active
                        ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--surface-content)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-content)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="il-entry-name-input"
              className="mb-1 hidden text-[11px] font-semibold text-[var(--ink-muted)] sm:block"
            >
              이름 (선택)
            </label>
            <input
              id="il-entry-name-input"
              type="text"
              data-testid="il-name-input"
              maxLength={MAX_CUSTOM_NAME_LENGTH}
              value={customName}
              onChange={(e) => onChangeCustomName(e.target.value)}
              placeholder="이름 (비우면 시대에 맞춰 자동 작명)"
              className="w-full rounded-sm border border-[var(--border-strong)] bg-[var(--surface-content)] px-2.5 py-1.5 text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink-primary)] focus:outline-none"
            />
          </div>

          <p
            data-il-evolution-note
            className="hidden break-keep text-[11.5px] leading-[1.5] text-[var(--ink-muted)] sm:block"
          >
            머리 모양과 인상, 집 안 풍경은 살아가는 선택에 따라 7단계로 자연스럽게 바뀝니다.
          </p>
        </div>
      </div>
    </div>
  );
}
