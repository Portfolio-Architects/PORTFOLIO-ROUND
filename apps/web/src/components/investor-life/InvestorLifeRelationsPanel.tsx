import type { HubActionView, RelationshipMember, RelationshipRole } from '../../lib/investor-life/types.js';
import { getStatToneClass } from './investor-life-ui-helpers.js';

export interface InvestorLifeRelationsPanelProps {
  mode: 'hub' | 'sidebar';
  relationships: readonly RelationshipMember[];
  relationActions?: readonly HubActionView[];
  actionsRemaining?: number;
  onRunAction?: (actionId: string) => void;
  onOpenRelationsTab?: () => void;
}

export function InvestorLifeRelationsPanel({
  mode,
  relationships,
  relationActions = [],
  actionsRemaining = 0,
  onRunAction,
  onOpenRelationsTab,
}: InvestorLifeRelationsPanelProps) {
  const activeMembers = relationships.filter((m) => m.status === 'active');
  const passedMembers = relationships.filter((m) => m.status === 'passed');
  const findPartnerAction = relationActions.find((a) => a.id === 'rel_find_partner');

  const actionsByTarget = new Map<RelationshipRole, HubActionView[]>();
  for (const act of relationActions) {
    if (!act.targetRelationId || act.id === 'rel_find_partner') continue;
    const list = actionsByTarget.get(act.targetRelationId) ?? [];
    list.push(act);
    actionsByTarget.set(act.targetRelationId, list);
  }

  if (mode === 'sidebar') {
    if (activeMembers.length === 0) {
      return (
        <section data-testid="il-relations-sidebar" className="py-2">
          <p className="text-[12.5px] text-[var(--ink-muted)]">
            현재 가까이 교류하는 인물이 없습니다. 성인 활동 허브에서 새 인연을 만들 수 있습니다.
          </p>
        </section>
      );
    }
    return (
      <section data-testid="il-relations-sidebar" className="py-0.5">
        <div className="flex items-baseline justify-between gap-2 pb-2.5">
          <div className="flex items-baseline gap-2">
            <h3 className="font-editorial-serif text-[15px] font-bold text-[var(--ink-primary)]">
              곁을 지키는 사람들
            </h3>
            <span className="font-mono-num text-[11px] font-semibold text-[var(--ink-muted)]">
              {activeMembers.length}
            </span>
          </div>
          {onOpenRelationsTab && (
            <button
              type="button"
              onClick={onOpenRelationsTab}
              className="-my-2 inline-flex min-h-9 cursor-pointer items-center px-1 py-1.5 text-xs font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 hover:decoration-current lg:my-0 lg:min-h-0 lg:px-0 lg:py-0"
            >
              만나러 가기
            </button>
          )}
        </div>
        <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-3">
          {activeMembers.map((member) => (
            <div key={member.id} className="min-w-0 py-2.5">
              <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                <span className="min-w-0 truncate">
                  {member.roleLabel === member.name ? (
                    <span className="font-bold text-[var(--ink-primary)]">{member.name}</span>
                  ) : (
                    <>
                      <span className="mr-1.5 text-[11.5px] font-semibold text-[var(--ink-muted)]">
                        {member.roleLabel}
                      </span>
                      <span className="font-bold text-[var(--ink-primary)]">{member.name}</span>
                    </>
                  )}
                </span>
                <span className="font-mono-num shrink-0 text-xs font-bold text-[var(--ink-primary)]">
                  {member.closeness}
                </span>
              </div>
              <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]">
                <div
                  className={`h-full rounded-[2px] transition-[width] duration-200 ${getStatToneClass(member.closeness)}`}
                  style={{ width: `${member.closeness}%` }}
                />
              </div>
              {member.note && (
                <p className="mt-1 break-keep text-[11.5px] leading-normal text-[var(--ink-secondary)]">
                  {member.note}
                </p>
              )}
            </div>
          ))}
        </div>
        {passedMembers.length > 0 && (
          <div className="mt-3 border-t border-[var(--border-hairline)] pt-2 text-[11px] text-[var(--ink-muted)]">
            {passedMembers.map((m) => `${m.roleLabel} (${m.note})`).join(' / ')}
          </div>
        )}
      </section>
    );
  }

  return (
    <div data-testid="il-relations-hub" className="space-y-1.5">
      {findPartnerAction && (() => {
        const isPartnerBlocked =
          actionsRemaining <= 0 || findPartnerAction.disabled || findPartnerAction.alreadyUsed;
        return (
          <button
            type="button"
            data-testid={`il-hub-action-${findPartnerAction.id}`}
            disabled={isPartnerBlocked}
            onClick={() => onRunAction?.(findPartnerAction.id)}
            className={`flex w-full items-center justify-between gap-2.5 rounded-[2px] border px-2.5 py-2 text-left transition-colors lg:px-3 lg:py-2.5 ${
              isPartnerBlocked
                ? 'cursor-not-allowed border-[var(--border-hairline)] bg-[var(--il-tint-soft)]'
                : 'cursor-pointer border-[var(--accent-border)] border-t-2 border-t-[var(--brand-coral)] bg-[var(--il-accent-tint)] hover:border-[var(--brand-coral)] hover:bg-[var(--il-accent-hover)]'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div
                className={`break-keep text-[13px] font-bold lg:text-sm ${
                  isPartnerBlocked ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                }`}
              >
                {findPartnerAction.label}
              </div>
              <p
                className={`mt-0.5 truncate text-[11px] lg:text-xs ${
                  isPartnerBlocked ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-secondary)]'
                }`}
              >
                {findPartnerAction.subtitle}
              </p>
            </div>
            <span
              className={`tabular-num shrink-0 text-[11px] font-bold ${
                isPartnerBlocked ? 'text-[var(--ink-muted)]' : 'text-[var(--accent-ink)]'
              }`}
            >
              {findPartnerAction.alreadyUsed
                ? '완료'
                : findPartnerAction.costLabel ?? '만남'}
            </span>
          </button>
        );
      })()}

      <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] px-2.5">
        {activeMembers.map((member) => {
          const memberActions = actionsByTarget.get(member.id) ?? [];
          const displayName =
            member.roleLabel === member.name
              ? member.name
              : `${member.roleLabel} ${member.name}`;
          return (
            <div
              key={member.id}
              data-testid={`il-relation-row-${member.id}`}
              className="py-2 lg:py-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                <div
                  data-testid={`il-relation-info-${member.id}`}
                  className="flex-1"
                  style={{ minWidth: 152 }}
                >
                  <div className="flex items-baseline gap-2">
                    <span
                      data-testid={`il-relation-name-${member.id}`}
                      className="truncate text-[13px] font-bold text-[var(--ink-primary)] lg:text-sm"
                    >
                      {displayName}
                    </span>
                    <span className="font-mono-num shrink-0 text-[11.5px] font-bold text-[var(--ink-secondary)]">
                      {member.closeness}
                    </span>
                  </div>
                  <div className="mt-1 h-[3px] w-24 overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)] lg:w-28">
                    <div
                      className={`h-full rounded-[2px] ${getStatToneClass(member.closeness)}`}
                      style={{ width: `${member.closeness}%` }}
                    />
                  </div>
                  {member.note && (
                    <p className="mt-1 break-keep text-[11px] leading-[1.4] text-[var(--ink-secondary)] lg:text-xs">
                      {member.note}
                    </p>
                  )}
                </div>

                {memberActions.length > 0 && (
                  <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {memberActions.map((act) => {
                      const isBlocked =
                        actionsRemaining <= 0 || Boolean(act.disabled) || Boolean(act.alreadyUsed);
                      const shortBtnLabel =
                        act.id === 'rel_propose_marriage'
                          ? '결혼 제안'
                          : act.id === 'rel_plan_child'
                            ? '자녀 계획'
                            : act.id === 'rel_date_partner'
                              ? '함께 보내기'
                              : act.id === 'rel_meet_mentor'
                                ? '조언 구하기'
                                : act.id === 'rel_hangout_friend'
                                  ? '만나기'
                                  : act.id === 'rel_care_child'
                                    ? act.label.includes('식사')
                                      ? '식사하기'
                                      : '놀아 주기'
                                    : '안부 챙기기';
                      const paidCost =
                        !act.alreadyUsed && !act.disabled && act.costLabel?.startsWith('-')
                          ? act.costLabel
                          : null;
                      return (
                        <button
                          key={act.id}
                          type="button"
                          data-testid={`il-hub-action-${act.id}`}
                          disabled={isBlocked}
                          title={act.disabledReason ?? act.subtitle}
                          onClick={() => onRunAction?.(act.id)}
                          className={`inline-flex min-h-9 cursor-pointer items-center justify-center rounded-[2px] border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors lg:min-h-0 lg:px-3 lg:text-xs ${
                            act.id === 'rel_propose_marriage' || act.id === 'rel_plan_child'
                              ? 'border-[var(--accent-border)] bg-[var(--il-accent-tint)] text-[var(--accent-ink)] hover:border-[var(--brand-coral)] hover:bg-[var(--il-accent-hover)]'
                              : 'border-[var(--il-dio-floor-line)] bg-[var(--surface-content)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--il-dio-wall-alt)]'
                          } disabled:cursor-not-allowed disabled:border-[var(--border-hairline)] disabled:bg-[var(--il-tint-soft)] disabled:text-[var(--ink-muted)]`}
                        >
                          {act.alreadyUsed ? (
                            '완료'
                          ) : (
                            <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
                              <span>{shortBtnLabel}</span>
                              {paidCost && (
                                <span className="tabular-num text-[10.5px] font-medium text-[var(--ink-secondary)]">
                                  {paidCost}
                                </span>
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {passedMembers.length > 0 && (
        <div className="border-t border-[var(--border-hairline)] pt-1.5 text-[11px] text-[var(--ink-muted)]">
          {passedMembers.map((m) => `${m.roleLabel} (${m.note})`).join(' / ')}
        </div>
      )}
    </div>
  );
}
