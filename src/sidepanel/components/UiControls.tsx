import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export function SectionCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ComponentChildren;
  children: ComponentChildren;
}) {
  return (
    <section class="sp-card">
      <div class="sp-card-head">
        <div class="sp-card-head-row">
          <h2 class="sp-card-title">{title}</h2>
          {action}
        </div>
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
  debounceMs = 120,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  debounceMs?: number;
  onChange: (next: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  const timerRef = useRef<number | null>(null);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleCommit = (nextVal: number, immediate = false) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (immediate || debounceMs <= 0) {
      latestOnChange.current(nextVal);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      latestOnChange.current(nextVal);
    }, debounceMs);
  };

  return (
    <div class="sp-field">
      <div class="sp-slider-head">
        <div class="sp-row-text">
          <div class="sp-row-label">{label}</div>
          {hint && <div class="sp-row-hint">{hint}</div>}
        </div>
        <span class="sp-slider-val">
          {draft}
          {unit}
        </span>
      </div>
      <input
        type="range"
        class="sp-range"
        min={min}
        max={max}
        step={step}
        value={draft}
        onInput={(e) => {
          const nextVal = Number((e.target as HTMLInputElement).value);
          setDraft(nextVal);
          scheduleCommit(nextVal, false);
        }}
        onChange={(e) => {
          const nextVal = Number((e.target as HTMLInputElement).value);
          setDraft(nextVal);
          scheduleCommit(nextVal, true);
        }}
      />
    </div>
  );
}
