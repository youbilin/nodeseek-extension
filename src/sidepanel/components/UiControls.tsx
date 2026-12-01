import type { ComponentChildren } from 'preact';

export function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ComponentChildren;
}) {
  return (
    <section class="sp-card">
      <div class="sp-card-head">
        <h2 class="sp-card-title">{title}</h2>
        {subtitle && <p class="sp-card-sub">{subtitle}</p>}
      </div>
      <div class="sp-card-body">{children}</div>
    </section>
  );
}

export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div class="sp-row">
      <div class="sp-row-text">
        <div class="sp-row-label">{label}</div>
        {hint && <div class="sp-row-hint">{hint}</div>}
      </div>
      <button
        type="button"
        class={`sp-switch ${checked ? 'is-on' : ''}`}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
      >
        <span class="sp-switch-thumb" />
      </button>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label?: string;
  hint?: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (next: T) => void;
}) {
  return (
    <div class="sp-field">
      {label && (
        <div class="sp-row-text">
          <div class="sp-row-label">{label}</div>
          {hint && <div class="sp-row-hint">{hint}</div>}
        </div>
      )}
      <div
        class="sp-segmented"
        style={{ gridTemplateColumns: `repeat(${Math.min(options.length, 5)}, minmax(0, 1fr))` }}
      >
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            class={`sp-seg-btn ${value === opt.id ? 'is-active' : ''}`}
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SliderRow({
  label,
  hint,
  value,
  min,
  max,
  step = 4,
  unit = 'px',
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (next: number) => void;
}) {
  return (
    <div class="sp-field">
      <div class="sp-slider-head">
        <div class="sp-row-text">
          <div class="sp-row-label">{label}</div>
          {hint && <div class="sp-row-hint">{hint}</div>}
        </div>
        <span class="sp-slider-val">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        class="sp-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))}
      />
    </div>
  );
}
