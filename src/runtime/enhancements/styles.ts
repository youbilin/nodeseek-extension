/* ==========================================================================
   Extension Runtime Enhancement Stylesheet (Zero-Diff Upstream Overlay)

   Injected once into `<head>` as `<style data-ns-ext-enhancements="1">`.
   Uses neutral semantic colors that harmonize with all 4 upstream themes
   (apple-ui, modern-board, tg, claude-code) in both light & dark modes.
   ========================================================================== */

import { THEME_FIXES_CSS } from './theme-fixes';

const STYLE_ATTR = 'data-ns-ext-enhancements';

export const ENHANCEMENT_CSS = `
/* ── 1. User Profile Joined Days (Attached right next to Level badge) ────── */
.ns-ext-join-days-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.3;
  padding: 1px 7px;
  border-radius: 0 999px 999px 0;
  background: color-mix(in srgb, currentColor 10%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  border-left: none;
  color: inherit;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  vertical-align: middle;
  margin-left: -10px;
}

.ns-ext-join-days-pill.is-cc {
  font-size: 11px;
  padding: 1px 7px;
  margin-left: -6px;
  background: rgba(217, 119, 87, 0.13);
  border-color: rgba(217, 119, 87, 0.28);
  color: var(--cc-accent, #d97757);
}

.ns-ext-join-days-pill.is-standalone {
  border-radius: 999px;
  border-left: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  margin-left: 4px;
}

.ns-ext-join-days-pill.is-inline {
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.25;
  padding: 1px 5px;
  margin-left: 0;
  border-radius: 0 999px 999px 0;
  background: color-mix(in srgb, currentColor 9%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  border-left: none;
  opacity: 0.92;
}

.ns-user-lv-tag + .ns-ext-join-days-pill.is-inline,
.ns-claude-code-lv + .ns-ext-join-days-pill.is-inline {
  margin-left: -5px;
}

.ns-ext-native-lv-pill + .ns-ext-join-days-pill.is-inline {
  margin-left: 0;
}

/* ── Level Tier Color Palette (Light & Dark) ─────────────────────────────── */
[data-ns-ext-lv-tier="lv-0"] {
  background: #f1f5f9 !important;
  color: #475569 !important;
  border: 1px solid #cbd5e1 !important;
}
[data-ns-ext-lv-tier="lv-2"] {
  background: #ecfdf5 !important;
  color: #047857 !important;
  border: 1px solid #a7f3d0 !important;
}
[data-ns-ext-lv-tier="lv-4"] {
  background: #eff6ff !important;
  color: #1d4ed8 !important;
  border: 1px solid #bfdbfe !important;
}
[data-ns-ext-lv-tier="lv-6"] {
  background: #f5f3ff !important;
  color: #6d28d9 !important;
  border: 1px solid #ddd6fe !important;
}
[data-ns-ext-lv-tier="lv-7"] {
  background: #fffbeb !important;
  color: #b45309 !important;
  border: 1px solid #fde68a !important;
}
[data-ns-ext-lv-tier="lv-10"] {
  background: #fff1f2 !important;
  color: #be123c !important;
  border: 1px solid #fecdd3 !important;
}

/* ── Registration Days Color Palette (200-day buckets, Light) ────────────── */
[data-ns-ext-days-tier="d-0"] {
  background: #f1f5f9 !important;
  color: #475569 !important;
  border: 1px solid #cbd5e1 !important;
  border-left: none !important;
}
[data-ns-ext-days-tier="d-1"] {
  background: #ecfeff !important;
  color: #0e7490 !important;
  border: 1px solid #a5f3fc !important;
  border-left: none !important;
}
[data-ns-ext-days-tier="d-2"] {
  background: #ecfdf5 !important;
  color: #047857 !important;
  border: 1px solid #a7f3d0 !important;
  border-left: none !important;
}
[data-ns-ext-days-tier="d-3"] {
  background: #eff6ff !important;
  color: #1d4ed8 !important;
  border: 1px solid #bfdbfe !important;
  border-left: none !important;
}
[data-ns-ext-days-tier="d-4"] {
  background: #f5f3ff !important;
  color: #6d28d9 !important;
  border: 1px solid #ddd6fe !important;
  border-left: none !important;
}
[data-ns-ext-days-tier="d-5"] {
  background: #fffbeb !important;
  color: #b45309 !important;
  border: 1px solid #fde68a !important;
  border-left: none !important;
}
[data-ns-ext-days-tier="d-6"] {
  background: #fff1f2 !important;
  color: #be123c !important;
  border: 1px solid #fecdd3 !important;
  border-left: none !important;
}

/* ── Dark Mode Palette Overrides (Themes & Native dark-layout) ───────────── */
html[data-ns-theme="dark"] [data-ns-ext-lv-tier="lv-0"],
[data-theme="dark"] [data-ns-ext-lv-tier="lv-0"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-lv-tier="lv-0"] {
  background: rgba(148, 163, 184, 0.16) !important;
  color: #cbd5e1 !important;
  border-color: rgba(148, 163, 184, 0.30) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-lv-tier="lv-2"],
[data-theme="dark"] [data-ns-ext-lv-tier="lv-2"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-lv-tier="lv-2"] {
  background: rgba(16, 185, 129, 0.18) !important;
  color: #6ee7b7 !important;
  border-color: rgba(16, 185, 129, 0.34) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-lv-tier="lv-4"],
[data-theme="dark"] [data-ns-ext-lv-tier="lv-4"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-lv-tier="lv-4"] {
  background: rgba(59, 130, 246, 0.20) !important;
  color: #93c5fd !important;
  border-color: rgba(59, 130, 246, 0.36) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-lv-tier="lv-6"],
[data-theme="dark"] [data-ns-ext-lv-tier="lv-6"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-lv-tier="lv-6"] {
  background: rgba(139, 92, 246, 0.22) !important;
  color: #c4b5fd !important;
  border-color: rgba(139, 92, 246, 0.38) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-lv-tier="lv-7"],
[data-theme="dark"] [data-ns-ext-lv-tier="lv-7"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-lv-tier="lv-7"] {
  background: rgba(245, 158, 11, 0.22) !important;
  color: #fcd34d !important;
  border-color: rgba(245, 158, 11, 0.38) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-lv-tier="lv-10"],
[data-theme="dark"] [data-ns-ext-lv-tier="lv-10"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-lv-tier="lv-10"] {
  background: rgba(244, 63, 94, 0.22) !important;
  color: #fda4af !important;
  border-color: rgba(244, 63, 94, 0.38) !important;
}

html[data-ns-theme="dark"] [data-ns-ext-days-tier="d-0"],
[data-theme="dark"] [data-ns-ext-days-tier="d-0"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-days-tier="d-0"] {
  background: rgba(148, 163, 184, 0.14) !important;
  color: #cbd5e1 !important;
  border-color: rgba(148, 163, 184, 0.28) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-days-tier="d-1"],
[data-theme="dark"] [data-ns-ext-days-tier="d-1"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-days-tier="d-1"] {
  background: rgba(6, 182, 212, 0.18) !important;
  color: #67e8f9 !important;
  border-color: rgba(6, 182, 212, 0.34) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-days-tier="d-2"],
[data-theme="dark"] [data-ns-ext-days-tier="d-2"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-days-tier="d-2"] {
  background: rgba(16, 185, 129, 0.18) !important;
  color: #6ee7b7 !important;
  border-color: rgba(16, 185, 129, 0.34) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-days-tier="d-3"],
[data-theme="dark"] [data-ns-ext-days-tier="d-3"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-days-tier="d-3"] {
  background: rgba(59, 130, 246, 0.20) !important;
  color: #93c5fd !important;
  border-color: rgba(59, 130, 246, 0.36) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-days-tier="d-4"],
[data-theme="dark"] [data-ns-ext-days-tier="d-4"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-days-tier="d-4"] {
  background: rgba(139, 92, 246, 0.22) !important;
  color: #c4b5fd !important;
  border-color: rgba(139, 92, 246, 0.38) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-days-tier="d-5"],
[data-theme="dark"] [data-ns-ext-days-tier="d-5"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-days-tier="d-5"] {
  background: rgba(245, 158, 11, 0.22) !important;
  color: #fcd34d !important;
  border-color: rgba(245, 158, 11, 0.38) !important;
}
html[data-ns-theme="dark"] [data-ns-ext-days-tier="d-6"],
[data-theme="dark"] [data-ns-ext-days-tier="d-6"],
html:not([data-ns-theme="light"]) body.dark-layout [data-ns-ext-days-tier="d-6"] {
  background: rgba(244, 63, 94, 0.22) !important;
  color: #fda4af !important;
  border-color: rgba(244, 63, 94, 0.38) !important;
}

[data-ns-ext-lv-joined="inline"] {
  border-radius: 999px 0 0 999px !important;
  margin-right: 0 !important;
}

.ns-ext-native-lv-pill {
  display: inline-flex;
  align-items: center;
  margin-left: 4px;
  padding: 1px 5px;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.25;
  border-radius: 999px 0 0 999px;
  background: rgba(37, 99, 235, 0.12);
  color: #2563eb;
  border: 1px solid rgba(37, 99, 235, 0.24);
  vertical-align: middle;
}

[data-ns-ext-lv-joined="1"] {
  display: inline-flex !important;
  align-items: center;
  padding: 1px 7px !important;
  border-radius: 999px 0 0 999px !important;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  border-right: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: color-mix(in srgb, currentColor 14%, transparent);
  line-height: 1.3;
}

.ns-claude-code-lv[data-ns-ext-lv-joined="1"] {
  border-radius: 999px 0 0 999px !important;
  border-color: rgba(217, 119, 87, 0.28);
}

[data-ns-ext-replaced-days="1"] {
  display: none !important;
}

/* ── 2. Keyword Highlighting (CSS Custom Highlight API + Row Accent) ─────── */
::highlight(ns-ext-hl-amber) {
  background-color: rgba(245, 158, 11, 0.34);
  color: inherit;
}

::highlight(ns-ext-hl-sky) {
  background-color: rgba(14, 165, 233, 0.30);
  color: inherit;
}

::highlight(ns-ext-hl-rose) {
  background-color: rgba(244, 63, 94, 0.30);
  color: inherit;
}

::highlight(ns-ext-hl-emerald) {
  background-color: rgba(16, 185, 129, 0.30);
  color: inherit;
}

::highlight(ns-ext-hl-violet) {
  background-color: rgba(139, 92, 246, 0.30);
  color: inherit;
}

[data-ns-ext-hl-row] {
  position: relative;
}

[data-ns-ext-hl-row="amber"] {
  box-shadow: inset 3px 0 0 #f59e0b !important;
  background-color: rgba(245, 158, 11, 0.065) !important;
}

[data-ns-ext-hl-row="sky"] {
  box-shadow: inset 3px 0 0 #0ea5e9 !important;
  background-color: rgba(14, 165, 233, 0.065) !important;
}

[data-ns-ext-hl-row="rose"] {
  box-shadow: inset 3px 0 0 #f43f5e !important;
  background-color: rgba(244, 63, 94, 0.065) !important;
}

[data-ns-ext-hl-row="emerald"] {
  box-shadow: inset 3px 0 0 #10b981 !important;
  background-color: rgba(16, 185, 129, 0.065) !important;
}

[data-ns-ext-hl-row="violet"] {
  box-shadow: inset 3px 0 0 #8b5cf6 !important;
  background-color: rgba(139, 92, 246, 0.065) !important;
}

/* ── 3. In-Floor Quick Block User & Folded Blocked Floor Placeholder ─────── */
.ns-ext-block-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  cursor: pointer;
  transition: color 0.14s ease, background 0.14s ease, opacity 0.14s ease;
}

.ns-ext-block-btn:hover {
  color: #ef4444 !important;
}

.ns-ext-block-btn.is-tg {
  padding: 2px 5px;
  opacity: 0.72;
}

.ns-ext-block-btn.is-tg:hover {
  opacity: 1;
}

.ns-ext-block-btn.is-cc-op {
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: transparent;
  color: inherit;
  border-radius: 999px;
  font-size: 11px;
  padding: 1px 8px;
  opacity: 0.75;
}

.ns-ext-block-btn.is-cc-op:hover {
  opacity: 1;
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.08);
}

[data-ns-ext-blocked-floor="1"] > :not(.ns-ext-blocked-floor-bar) {
  display: none !important;
}

.ns-ext-blocked-floor-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px dashed rgba(148, 163, 184, 0.35);
  background: rgba(148, 163, 184, 0.08);
  color: var(--ns-text-tertiary, var(--cc-ink-3, #888));
  font-size: 12px;
  line-height: 1.4;
  box-sizing: border-box;
}

.ns-ext-blocked-floor-info {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ns-ext-blocked-floor-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ns-ext-mini-btn {
  border: 1px solid rgba(148, 163, 184, 0.32);
  background: transparent;
  color: inherit;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 11.5px;
  cursor: pointer;
  line-height: 1.4;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.ns-ext-mini-btn:hover {
  background: rgba(148, 163, 184, 0.16);
  color: var(--ns-text-primary, var(--cc-ink-1, #222));
}

.ns-ext-mini-btn.is-unblock:hover {
  border-color: rgba(59, 130, 246, 0.45);
  color: #3b82f6;
}

/* ── 4. DM Conversation Pinning (Preact-Safe Flex Order) ─────────────────── */
[data-ns-ext-dm-list="1"] {
  display: flex !important;
  flex-direction: column !important;
}

[data-ns-ext-dm-item="1"] {
  position: relative;
}

[data-ns-ext-dm-pinned="1"] {
  background: color-mix(in srgb, var(--ns-accent, var(--cc-accent, #0071e3)) 9%, transparent) !important;
  box-shadow: inset 2.5px 0 0 var(--ns-accent, var(--cc-accent, #0071e3)) !important;
}

.ns-ext-dm-pin-btn {
  position: absolute;
  right: 6px;
  bottom: 6px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: color-mix(in srgb, var(--ns-bg-elevated, var(--cc-surface, #ffffff)) 86%, transparent);
  color: var(--ns-text-tertiary, var(--cc-ink-3, #888));
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.14s ease, color 0.14s ease, background 0.14s ease, transform 0.14s ease;
  box-sizing: border-box;
}

[data-ns-ext-dm-item="1"]:hover .ns-ext-dm-pin-btn,
[data-ns-ext-dm-item="1"]:focus-within .ns-ext-dm-pin-btn,
.ns-ext-dm-pin-btn.is-pinned {
  opacity: 1;
}

.ns-ext-dm-pin-btn:hover {
  background: color-mix(in srgb, var(--ns-accent, var(--cc-accent, #0071e3)) 15%, transparent);
  color: var(--ns-accent, var(--cc-accent, #0071e3));
}

.ns-ext-dm-pin-btn.is-pinned {
  color: var(--ns-accent, var(--cc-accent, #0071e3));
  background: color-mix(in srgb, var(--ns-accent, var(--cc-accent, #0071e3)) 14%, transparent);
  border-color: color-mix(in srgb, var(--ns-accent, var(--cc-accent, #0071e3)) 28%, transparent);
}

/* ── 5. Extension Floating Toast (With Optional Undo Action) ─────────────── */
.ns-ext-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 2147483600;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.92);
  color: #f8fafc;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  animation: ns-ext-toast-in 0.18s ease-out;
}

.ns-ext-toast-action {
  border: none;
  background: rgba(255, 255, 255, 0.16);
  color: #93c5fd;
  border-radius: 7px;
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ns-ext-toast-action:hover {
  background: rgba(255, 255, 255, 0.25);
  color: #ffffff;
}

@keyframes ns-ext-toast-in {
  from {
    opacity: 0;
    transform: translate(-50%, 8px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0);
  }
}

/* ── 6. Highlight Navigator Dock & "Highlights Only" Filter ──────────────── */
[data-ns-ext-hl-hidden="1"] {
  display: none !important;
}

.ns-ext-hl-pulse {
  outline: 2px solid #f59e0b !important;
  outline-offset: 2px;
  border-radius: 6px;
  transition: outline-color 0.3s ease;
}

.ns-ext-hl-dock {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 2147483500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px 5px 11px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.88);
  color: #f8fafc;
  font-size: 12px;
  font-weight: 550;
  line-height: 1.3;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.ns-ext-hl-dock-count {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  padding-right: 2px;
}

.ns-ext-hl-dock-btn,
.ns-ext-hl-dock-filter {
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.1);
  color: #f8fafc;
  border-radius: 999px;
  cursor: pointer;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  transition: background 0.14s ease, border-color 0.14s ease;
}

.ns-ext-hl-dock-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  display: inline-grid;
  place-items: center;
}

.ns-ext-hl-dock-filter {
  height: 24px;
  padding: 0 9px;
  white-space: nowrap;
}

.ns-ext-hl-dock-btn:hover:not(:disabled),
.ns-ext-hl-dock-filter:hover {
  background: rgba(255, 255, 255, 0.22);
}

.ns-ext-hl-dock-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.ns-ext-hl-dock-filter.is-active {
  background: #f59e0b;
  border-color: #f59e0b;
  color: #0f172a;
}

/* ── 7. Local User Notes & Trade Reputation Badges ───────────────────────── */
.ns-ext-user-note-tag {
  display: inline-flex;
  align-items: center;
  max-width: 150px;
  padding: 1px 6px;
  margin-left: 4px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  vertical-align: middle;
  cursor: pointer;
  border: 1px solid transparent;
  transition: filter 0.14s ease, transform 0.12s ease;
}

.ns-ext-user-note-tag:hover {
  filter: brightness(1.08);
}

.ns-ext-user-note-tag.is-neutral {
  background: rgba(100, 116, 139, 0.16);
  border-color: rgba(100, 116, 139, 0.3);
  color: inherit;
}

.ns-ext-user-note-tag.is-good {
  background: rgba(16, 185, 129, 0.16);
  border-color: rgba(16, 185, 129, 0.34);
  color: #10b981;
}

.ns-ext-user-note-tag.is-info {
  background: rgba(14, 165, 233, 0.16);
  border-color: rgba(14, 165, 233, 0.34);
  color: #0ea5e9;
}

.ns-ext-user-note-tag.is-warn {
  background: rgba(245, 158, 11, 0.18);
  border-color: rgba(245, 158, 11, 0.38);
  color: #d97706;
}

.ns-ext-user-note-tag.is-danger {
  background: rgba(239, 68, 68, 0.16);
  border-color: rgba(239, 68, 68, 0.36);
  color: #ef4444;
}

.ns-ext-user-note-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin-left: 4px;
  border-radius: 6px;
  color: var(--ns-text-tertiary, var(--cc-ink-3, #888));
  opacity: 0.52;
  cursor: pointer;
  vertical-align: middle;
  flex-shrink: 0;
  transition: opacity 0.14s ease, color 0.14s ease, background 0.14s ease;
}

*:hover > .ns-ext-user-note-add,
.ns-ext-user-note-add:hover,
.ns-ext-user-note-add:focus {
  opacity: 1;
  color: var(--ns-accent, var(--cc-accent, #0071e3));
  background: color-mix(in srgb, var(--ns-accent, var(--cc-accent, #0071e3)) 12%, transparent);
}

.ns-ext-note-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483620;
  background: rgba(15, 23, 42, 0.48);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  padding: 16px;
}

.ns-ext-note-modal {
  width: min(360px, 100%);
  border-radius: 14px;
  padding: 16px;
  background: #ffffff;
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.28);
  display: flex;
  flex-direction: column;
  gap: 11px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
}

.ns-ext-note-modal-title {
  font-size: 14px;
  font-weight: 650;
}

.ns-ext-note-input {
  width: 100%;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: transparent;
  color: inherit;
  font-size: 13px;
  outline: none;
  box-sizing: border-box;
}

.ns-ext-note-input:focus {
  border-color: #3b82f6;
}

.ns-ext-note-tones,
.ns-ext-note-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ns-ext-note-tone-btn,
.ns-ext-note-preset-chip {
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  padding: 4px 10px;
  cursor: pointer;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: transparent;
  color: inherit;
}

.ns-ext-note-tone-btn.is-active {
  border-color: currentColor;
  background: color-mix(in srgb, currentColor 14%, transparent);
}

.ns-ext-note-tone-btn.is-good { color: #10b981; }
.ns-ext-note-tone-btn.is-info { color: #0ea5e9; }
.ns-ext-note-tone-btn.is-warn { color: #d97706; }
.ns-ext-note-tone-btn.is-danger { color: #ef4444; }

.ns-ext-note-preset-chip {
  font-weight: 500;
  opacity: 0.85;
}

.ns-ext-note-preset-chip:hover {
  opacity: 1;
  border-color: #3b82f6;
}

.ns-ext-note-modal-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
}

.ns-ext-note-modal-actions {
  display: inline-flex;
  gap: 6px;
}

.ns-ext-note-btn {
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid rgba(148, 163, 184, 0.32);
  background: transparent;
  color: inherit;
}

.ns-ext-note-btn.is-primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
}

.ns-ext-note-btn.is-danger {
  color: #ef4444;
  border-color: rgba(239, 68, 68, 0.35);
}

/* ── 8. New Account Warning Badge ────────────────────────────────────────── */
.ns-ext-new-acc-warn {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 5px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 650;
  line-height: 1.35;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(245, 158, 11, 0.38);
  color: #d97706;
  white-space: nowrap;
  vertical-align: middle;
}

/* ── 9. Quick Reply Snippets Bar ─────────────────────────────────────────── */
.ns-ext-qr-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 6px;
  padding: 2px 0;
}

.ns-ext-qr-label {
  font-size: 11px;
  color: var(--ns-text-tertiary, var(--cc-ink-3, #888));
  user-select: none;
}

.ns-ext-qr-chip {
  border: 1px solid rgba(148, 163, 184, 0.32);
  background: rgba(148, 163, 184, 0.08);
  color: var(--ns-text-secondary, var(--cc-ink-2, inherit));
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 550;
  line-height: 1.4;
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease, color 0.14s ease;
}

.ns-ext-qr-chip:hover {
  border-color: var(--ns-accent, var(--cc-accent, #0071e3));
  background: color-mix(in srgb, var(--ns-accent, var(--cc-accent, #0071e3)) 12%, transparent);
  color: var(--ns-accent, var(--cc-accent, #0071e3));
}

/* ── 10. DM Inline Search & Filter Bar ───────────────────────────────────── */
[data-ns-ext-dm-filtered="1"] {
  display: none !important;
}

.ns-ext-dm-search-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 6px 8px;
  margin-bottom: 4px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
}

.ns-ext-dm-search-input {
  flex: 1;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: transparent;
  color: inherit;
  font-size: 11.5px;
  outline: none;
  box-sizing: border-box;
}

.ns-ext-dm-search-input:focus {
  border-color: var(--ns-accent, var(--cc-accent, #0071e3));
}

.ns-ext-dm-filter-tabs {
  display: inline-flex;
  gap: 2px;
  flex-shrink: 0;
}

.ns-ext-dm-filter-btn {
  width: 22px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: transparent;
  color: var(--ns-text-tertiary, var(--cc-ink-3, #888));
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
}

.ns-ext-dm-filter-btn.is-active {
  background: var(--ns-accent, var(--cc-accent, #0071e3));
  border-color: var(--ns-accent, var(--cc-accent, #0071e3));
  color: #ffffff;
}

/* ── 11. Claude Code Rich Signature, Sponsor Strip & Native Full Suite ───── */
.ns-claude-code-sig.is-ext-rich-sig {
  font-size: 12px !important;
  line-height: 1.55 !important;
  color: var(--cc-ink-3, #837f76);
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--cc-border, rgba(31, 30, 29, 0.1));
  overflow: hidden;
}

.ns-claude-code-sig.is-ext-rich-sig p {
  margin: 2px 0;
}

.ns-claude-code-sig.is-ext-rich-sig img {
  max-height: 84px;
  max-width: 100%;
  height: auto;
  border-radius: 6px;
  vertical-align: middle;
}

.ns-claude-code-sig.is-ext-rich-sig a {
  color: var(--cc-accent, #d97757);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.ns-ext-sponsor-strip {
  margin: 8px 0 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--ns-bg-surface, var(--cc-surface, #ffffff));
  border: 1px solid var(--ns-border-hairline, var(--cc-border, rgba(15, 23, 42, 0.09)));
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ns-ext-sponsor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ns-text-tertiary, var(--cc-ink-3, #64748b));
}

.ns-ext-sponsor-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 8px;
}

.ns-ext-sponsor-item {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--ns-border-hairline, var(--cc-border, rgba(15, 23, 42, 0.08)));
  background: var(--ns-bg-elevated, var(--cc-surface-2, #f8fafc));
  min-height: 44px;
  padding: 2px;
  font-size: 12px;
  color: inherit;
  text-decoration: none;
}

.ns-ext-sponsor-item img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 76px;
  object-fit: cover;
  border-radius: 6px;
}

[data-ns-ext-native-hidden="1"] {
  display: none !important;
}

.ns-ext-native-filter-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 8px 0 10px;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(59, 130, 246, 0.08);
  border: 1px solid rgba(59, 130, 246, 0.22);
  font-size: 12.5px;
}

[data-ns-ext-code-folded="folded"] {
  max-height: 240px !important;
  overflow: hidden !important;
  position: relative;
}

.ns-ext-code-toggle {
  margin: 4px 0 10px;
}

.ns-ext-native-restore-bar {
  position: fixed;
  left: 16px;
  bottom: 18px;
  z-index: 2147483500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(15, 23, 42, 0.14);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14);
  backdrop-filter: blur(10px);
}

body.dark-layout .ns-ext-native-restore-bar {
  background: rgba(24, 28, 36, 0.92);
  border-color: rgba(255, 255, 255, 0.14);
}

.ns-ext-restore-btn {
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: transparent;
  color: #334155;
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  line-height: 1.3;
  transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

body.dark-layout .ns-ext-restore-btn {
  color: #e2e8f0;
}

.ns-ext-restore-btn:hover {
  background: rgba(148, 163, 184, 0.18);
}

.ns-ext-restore-btn.is-accent {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
}

.ns-ext-restore-btn.is-accent:hover {
  background: #1d4ed8;
}

/* ── 12. Native Post Tools, Feed Quick-Block & Sticker/Upload Editor Suite ─ */
[data-ns-ext-only-op-hidden="1"] {
  display: none !important;
}

.floor-link-wrapper {
  display: inline-flex !important;
  align-items: center;
  gap: 8px;
}

.floor-link-wrapper .ns-ext-block-btn {
  border: 1px solid rgba(148, 163, 184, 0.32);
  background: transparent;
  color: #64748b;
  border-radius: 6px;
  padding: 2px 7px;
  font-size: 11.5px;
  line-height: 1.3;
  order: -1;
}

.floor-link-wrapper .ns-ext-block-btn:hover {
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.08);
}

.ns-ext-block-btn.is-native-feed {
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: transparent;
  color: #64748b;
  border-radius: 5px;
  padding: 1px 6px;
  margin-left: 6px;
  font-size: 11px;
  opacity: 0;
  transition: opacity 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.post-list-item:hover .ns-ext-block-btn.is-native-feed,
.ns-ext-block-btn.is-native-feed:focus {
  opacity: 1;
}

.ns-ext-native-post-tools,
.ns-ext-native-ed-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 8px 0 10px;
}

.ns-ext-native-ed-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(255, 255, 255, 0.9);
  color: #334155;
  border-radius: 7px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  line-height: 1.3;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

body.dark-layout .ns-ext-native-ed-btn {
  background: #232730;
  color: #e2e8f0;
  border-color: rgba(255, 255, 255, 0.14);
}

.ns-ext-native-ed-btn:hover {
  border-color: #2563eb;
  color: #2563eb;
}

.ns-ext-native-ed-btn.is-primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
}

.ns-ext-native-ed-btn.is-primary:hover {
  background: #1d4ed8;
  color: #ffffff;
}

.ns-ext-native-spk-pop {
  position: fixed;
  z-index: 2147483610;
  max-height: 320px;
  display: flex;
  flex-direction: column;
  border-radius: 14px;
  background: #ffffff;
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.14);
  box-shadow: 0 18px 46px rgba(15, 23, 42, 0.22);
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
}

body.dark-layout .ns-ext-native-spk-pop {
  background: #1b1f28;
  color: #f1f5f9;
  border-color: rgba(255, 255, 255, 0.14);
}

.ns-ext-native-spk-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 7px 8px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.2);
  overflow-x: auto;
  flex-shrink: 0;
}

.ns-ext-native-spk-tab {
  border: none;
  background: transparent;
  color: #64748b;
  padding: 4px 8px;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.ns-ext-native-spk-tab.is-active {
  background: rgba(37, 99, 235, 0.14);
  color: #2563eb;
}

.ns-ext-native-spk-close {
  margin-left: auto;
  border: none;
  background: transparent;
  color: #64748b;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
}

.ns-ext-native-spk-close:hover {
  background: rgba(148, 163, 184, 0.2);
}

.ns-ext-native-spk-grid {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
  gap: 5px;
}

.ns-ext-native-spk-grid.is-large {
  grid-template-columns: repeat(auto-fill, minmax(60px, 1fr));
}

.ns-ext-native-spk-cell {
  border: 1px solid transparent;
  background: rgba(148, 163, 184, 0.08);
  border-radius: 8px;
  padding: 4px;
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: border-color 0.12s ease, transform 0.12s ease;
}

.ns-ext-native-spk-cell:hover {
  border-color: #2563eb;
  transform: scale(1.06);
}

.ns-ext-native-spk-cell img {
  max-width: 48px;
  max-height: 48px;
  object-fit: contain;
  display: block;
}

.ns-ext-native-spk-empty {
  grid-column: 1 / -1;
  padding: 24px 12px;
  text-align: center;
  font-size: 12px;
  color: #64748b;
}
`;

export function ensureEnhancementStyles(): void {
  const existing = document.querySelector<HTMLStyleElement>(`style[${STYLE_ATTR}="1"]`);
  if (existing) {
    if (document.head && existing.parentNode !== document.head) {
      document.head.appendChild(existing);
    }
    return;
  }
  const target = document.head || document.documentElement;
  if (!target) return;
  const style = document.createElement('style');
  style.setAttribute(STYLE_ATTR, '1');
  style.textContent = ENHANCEMENT_CSS + '\n' + THEME_FIXES_CSS;
  target.appendChild(style);
}
