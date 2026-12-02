/* ==========================================================================
   Cross-Theme Visual Polish & Light/Dark Contrast Hardening Layer

   Fixes real-world theme detail issues across all 4 upstream themes without
   mutating `../nodeseek-ui`:
     1. Eliminates NodeSeek native `body.dark-layout` / `body.light-layout` CSS
        variable bleed (`--body-bg`, `--tabs-bg`, `--tab-active-bg`, etc.) into
        `.nsk-magic-tabs` / `.nsk-magic-tab-body` (which caused dark background +
        dark text in light mode, and white background + light text in dark mode).
     2. Hardens `.ns-prose table`, `pre:not(.ns-ansi-pre)`, `code`, and
        `blockquote` against native `body.dark-layout` surface overrides.
     3. Fixes low-contrast `.tg-unread-pill.is-muted` in TG light mode.
     4. Harmonizes `.ns-magic-tab-btn` / `.ns-report-dock-tab` / `.ns-claude-code-pill`
        states for crisp contrast in both light and dark modes.
   ========================================================================== */

export const THEME_FIXES_CSS = `
/* ── 1. Neutralize NodeSeek native body.dark-layout / :root magic-tabs bleed ─ */
#ns-apple-root,
#ns-board-root,
#ns-tg-root {
  --tabs-bg: var(--ns-bg-elevated) !important;
  --tabs-border: var(--ns-border-hairline) !important;
  --tab-text: var(--ns-text-secondary) !important;
  --tab-text-hover: var(--ns-text-primary) !important;
  --tab-hover-bg: var(--ns-bg-hover) !important;
  --tab-active-bg: var(--ns-bg-seg-thumb) !important;
  --tab-active-text: var(--ns-text-primary) !important;
  --body-bg: transparent !important;
  --body-text: var(--ns-text-primary) !important;
  --disabled-text: var(--ns-text-tertiary) !important;
}

#ns-claude-code-root {
  --tabs-bg: var(--cc-surface-2) !important;
  --tabs-border: var(--cc-border) !important;
  --tab-text: var(--cc-ink-2) !important;
  --tab-text-hover: var(--cc-ink) !important;
  --tab-hover-bg: var(--cc-hover) !important;
  --tab-active-bg: var(--cc-surface) !important;
  --tab-active-text: var(--cc-ink) !important;
  --body-bg: transparent !important;
  --body-text: var(--cc-ink) !important;
  --disabled-text: var(--cc-ink-3) !important;
}

/* Guarantee enhanced & unenhanced magic-tab surfaces always follow active theme */
#ns-apple-root .ns-magic-tabs,
#ns-apple-root .nsk-magic-tabs,
#ns-board-root .ns-magic-tabs,
#ns-board-root .nsk-magic-tabs,
#ns-tg-root .ns-magic-tabs,
#ns-tg-root .nsk-magic-tabs {
  background: var(--ns-bg-elevated) !important;
  background-color: var(--ns-bg-elevated) !important;
  color: var(--ns-text-primary) !important;
  border: 1px solid var(--ns-border-hairline) !important;
}

#ns-claude-code-root .ns-magic-tabs,
#ns-claude-code-root .nsk-magic-tabs {
  background: var(--cc-surface) !important;
  background-color: var(--cc-surface) !important;
  color: var(--cc-ink) !important;
  border: 1px solid var(--cc-border) !important;
}

#ns-apple-root .nsk-magic-tab-body,
#ns-board-root .nsk-magic-tab-body,
#ns-tg-root .nsk-magic-tab-body {
  background: transparent !important;
  background-color: transparent !important;
  color: var(--ns-text-primary) !important;
  border: none !important;
  padding: 6px 2px 2px !important;
  margin-top: 0 !important;
}

#ns-claude-code-root .nsk-magic-tab-body {
  background: var(--cc-surface) !important;
  background-color: var(--cc-surface) !important;
  color: var(--cc-ink) !important;
  border: none !important;
}

/* Crisp segmented tab bar & active pill contrast in light and dark modes */
#ns-apple-root .ns-magic-tabbar,
#ns-board-root .ns-magic-tabbar,
#ns-tg-root .ns-magic-tabbar {
  background: var(--ns-bg-seg-track) !important;
  border: 1px solid var(--ns-border-hairline) !important;
}

#ns-apple-root .ns-magic-tab-btn,
#ns-board-root .ns-magic-tab-btn,
#ns-tg-root .ns-magic-tab-btn {
  background: transparent !important;
  color: var(--ns-text-secondary) !important;
}

#ns-apple-root .ns-magic-tab-btn:hover,
#ns-board-root .ns-magic-tab-btn:hover,
#ns-tg-root .ns-magic-tab-btn:hover {
  color: var(--ns-text-primary) !important;
  background: var(--ns-bg-hover) !important;
}

#ns-apple-root .ns-magic-tab-btn.is-active,
#ns-board-root .ns-magic-tab-btn.is-active,
#ns-tg-root .ns-magic-tab-btn.is-active {
  background: var(--ns-bg-seg-thumb) !important;
  color: var(--ns-text-primary) !important;
  box-shadow: var(--ns-shadow-pill), inset 0 0 0 0.5px var(--ns-border-hairline) !important;
}

#ns-claude-code-root .ns-magic-tabbar {
  background: var(--cc-surface-2) !important;
}

#ns-claude-code-root .ns-magic-tab-btn {
  background: transparent !important;
  color: var(--cc-ink-2) !important;
}

#ns-claude-code-root .ns-magic-tab-btn.is-active {
  background: var(--cc-surface) !important;
  color: var(--cc-ink) !important;
  border-color: var(--cc-border-strong) !important;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06) !important;
}

/* ReportDock tabs contrast hardening */
#ns-apple-root .ns-report-dock-tab,
#ns-board-root .ns-report-dock-tab,
#ns-tg-root .ns-report-dock-tab {
  background: var(--ns-bg-elevated) !important;
  color: var(--ns-text-secondary) !important;
  border: 1px solid var(--ns-border-hairline);
}

#ns-apple-root .ns-report-dock-tab.is-active,
#ns-board-root .ns-report-dock-tab.is-active,
#ns-tg-root .ns-report-dock-tab.is-active {
  background: var(--ns-accent) !important;
  color: var(--ns-accent-text, #ffffff) !important;
  border-color: transparent;
}

/* ── 2. Prevent native dark-layout table / code / blockquote leaks ────────── */
#ns-apple-root .ns-prose table,
#ns-board-root .ns-prose table,
#ns-tg-root .ns-prose table {
  background: var(--ns-bg-surface) !important;
  color: var(--ns-text-primary) !important;
  border-color: var(--ns-border-subtle) !important;
}

#ns-apple-root .ns-prose table th,
#ns-board-root .ns-prose table th,
#ns-tg-root .ns-prose table th {
  background: var(--ns-bg-elevated) !important;
  color: var(--ns-text-primary) !important;
}

#ns-apple-root .ns-prose table td,
#ns-board-root .ns-prose table td,
#ns-tg-root .ns-prose table td {
  background: transparent !important;
  color: var(--ns-text-primary) !important;
}

#ns-claude-code-root .ns-prose table {
  background: var(--cc-surface) !important;
  color: var(--cc-ink) !important;
  border-color: var(--cc-border) !important;
}

#ns-claude-code-root .ns-prose table th {
  background: var(--cc-surface-2) !important;
  color: var(--cc-ink) !important;
}

#ns-claude-code-root .ns-prose table td {
  background: transparent !important;
  color: var(--cc-ink) !important;
}

/* Ensure non-ANSI code blocks & inline code inside tabs stay readable in light mode */
#ns-apple-root .ns-prose pre:not(.ns-ansi-pre),
#ns-board-root .ns-prose pre:not(.ns-ansi-pre),
#ns-tg-root .ns-prose pre:not(.ns-ansi-pre) {
  background: var(--ns-bg-elevated) !important;
  color: var(--ns-text-primary) !important;
}

#ns-claude-code-root .ns-prose pre:not(.ns-ansi-pre) {
  background: var(--cc-code-bg) !important;
  color: var(--cc-ink) !important;
}

#ns-apple-root .ns-prose :not(pre) > code,
#ns-board-root .ns-prose :not(pre) > code,
#ns-tg-root .ns-prose :not(pre) > code {
  background: var(--ns-bg-elevated) !important;
  color: var(--ns-text-primary) !important;
  -webkit-text-fill-color: var(--ns-text-primary) !important;
}

#ns-claude-code-root .ns-prose :not(pre) > code {
  background: var(--cc-code-bg) !important;
  color: var(--cc-ink) !important;
  -webkit-text-fill-color: var(--cc-ink) !important;
}

/* ── 3. TG Light Mode Muted Counter Badge Contrast Fix (1.7:1 -> 5.4:1) ──── */
#ns-tg-root:not([data-theme="dark"]) .tg-unread-pill.is-muted {
  background: #e2e6ea !important;
  color: #475569 !important;
}

/* ── 4. Harmonize Extension Floating Highlight Dock & Note Modal with Light Mode ── */
html:not([data-ns-theme="dark"]) .ns-ext-hl-dock {
  background: rgba(255, 255, 255, 0.94);
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 8px 26px rgba(15, 23, 42, 0.14);
}

html:not([data-ns-theme="dark"]) .ns-ext-hl-dock-btn,
html:not([data-ns-theme="dark"]) .ns-ext-hl-dock-filter {
  background: #f1f5f9;
  color: #334155;
  border-color: rgba(15, 23, 42, 0.1);
}

html:not([data-ns-theme="dark"]) .ns-ext-hl-dock-btn:hover:not(:disabled),
html:not([data-ns-theme="dark"]) .ns-ext-hl-dock-filter:hover {
  background: #e2e8f0;
  color: #0f172a;
}

html:not([data-ns-theme="dark"]) .ns-ext-hl-dock-filter.is-active {
  background: #f59e0b;
  border-color: #f59e0b;
  color: #ffffff;
}

html[data-ns-theme="dark"] .ns-ext-note-modal {
  background: #181c24;
  color: #f1f5f9;
  border-color: rgba(255, 255, 255, 0.12);
}

html:not([data-ns-theme="dark"]) .ns-ext-note-modal {
  background: #ffffff;
  color: #0f172a;
  border-color: rgba(15, 23, 42, 0.12);
}
`;
