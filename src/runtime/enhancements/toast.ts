/* ==========================================================================
   Lightweight Floating Toast with Optional Undo Action
   ========================================================================== */

let activeToastEl: HTMLDivElement | null = null;
let dismissTimer: number | null = null;

export interface ExtToastOptions {
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export function showExtToast(options: ExtToastOptions): void {
  if (typeof document === 'undefined' || !document.body) return;

  if (dismissTimer !== null) {
    window.clearTimeout(dismissTimer);
    dismissTimer = null;
  }
  if (activeToastEl) {
    activeToastEl.remove();
    activeToastEl = null;
  }

  const el = document.createElement('div');
  el.className = 'ns-ext-toast';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  const span = document.createElement('span');
  span.textContent = options.text;
  el.appendChild(span);

  if (options.actionLabel && options.onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ns-ext-toast-action';
    btn.textContent = options.actionLabel;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      try {
        options.onAction?.();
      } finally {
        if (dismissTimer !== null) {
          window.clearTimeout(dismissTimer);
          dismissTimer = null;
        }
        el.remove();
        if (activeToastEl === el) activeToastEl = null;
      }
    });
    el.appendChild(btn);
  }

  document.body.appendChild(el);
  activeToastEl = el;

  const duration = options.durationMs ?? (options.onAction ? 4800 : 2600);
  dismissTimer = window.setTimeout(() => {
    dismissTimer = null;
    if (activeToastEl === el) {
      el.remove();
      activeToastEl = null;
    }
  }, duration);
}
