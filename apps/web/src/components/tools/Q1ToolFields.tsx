import { parseManInput, TOOL_NUMERIC_INPUT_CLASS } from './ToolSharedUi.js';

export function ToolManField({
  id,
  name,
  testId,
  label,
  value,
  onChange,
  unit = '만 원',
  maxVal = 100_000,
  minVal = 0,
  allowBlankZero = true,
}: {
  id: string;
  name?: string;
  testId?: string;
  label: string;
  value: number;
  onChange: (next: number) => void;
  unit?: string;
  maxVal?: number;
  minVal?: number;
  allowBlankZero?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          data-testid={testId}
          data-q1-numeric={name ? '1' : undefined}
          data-q1-min={name ? String(minVal) : undefined}
          data-q1-max={name ? String(maxVal) : undefined}
          data-q1-allow-blank={name ? (allowBlankZero ? '1' : '0') : undefined}
          type="text"
          inputMode="numeric"
          value={allowBlankZero && value === 0 ? '' : value.toLocaleString('ko-KR')}
          placeholder="0"
          onChange={(e) => {
            const parsed = parseManInput(e.target.value, maxVal);
            onChange(minVal > 0 ? Math.max(minVal, parsed || minVal) : parsed);
          }}
          className={`${TOOL_NUMERIC_INPUT_CLASS} ${unit.length > 2 ? 'pr-11' : 'pr-9'}`}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[var(--ink-muted)]">
          {unit}
        </span>
      </div>
    </div>
  );
}

export function ToolRangeField({
  id,
  name,
  testId,
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
  accentValue = false,
  mirrorField,
  labelTemplate,
  valueLabelSyncKey,
}: {
  id: string;
  name?: string;
  testId?: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
  accentValue?: boolean;
  mirrorField?: string;
  labelTemplate?: string;
  valueLabelSyncKey?: string;
}) {
  return (
    <div className="space-y-1.5" data-q1-range-wrap={labelTemplate ? '1' : undefined}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-bold text-[var(--ink-primary)]">
          {label}
        </label>
        <span
          data-q1-range-label={labelTemplate ? '1' : undefined}
          data-q1-sync={valueLabelSyncKey}
          className={`font-mono-num text-xs font-semibold ${
            accentValue ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-primary)]'
          }`}
        >
          {valueLabel}
        </span>
      </div>
      <input
        id={id}
        name={name}
        data-testid={testId}
        data-q1-mirror={mirrorField}
        data-q1-label-template={labelTemplate}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--brand-coral)]"
      />
    </div>
  );
}

export function ToolSegButtons<T extends string>({
  options,
  value,
  onSelect,
  testIdPrefix,
  ariaLabel,
  optionAttrs,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onSelect: (next: T) => void;
  testIdPrefix: string;
  ariaLabel?: string;
  optionAttrs?: (opt: { value: T; label: string }) => Record<string, string>;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="grid grid-cols-3 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-1"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        const extraAttrs = optionAttrs ? optionAttrs(opt) : undefined;
        return (
          <button
            key={opt.value}
            type="button"
            data-testid={`${testIdPrefix}${opt.value}`}
            aria-pressed={active}
            onClick={() => onSelect(opt.value)}
            {...extraAttrs}
            className={`cursor-pointer truncate rounded-[4px] px-2 py-2 text-center text-xs transition-colors duration-150 ${
              active
                ? 'bg-[var(--ink-primary)] font-bold text-[var(--surface-content)]'
                : 'font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
