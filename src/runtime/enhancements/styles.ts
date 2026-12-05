/* ==========================================================================
   Extension Runtime Enhancement Stylesheet (Zero-Diff Upstream Overlay)

   Injected once into `<head>` as `<style data-ns-ext-enhancements="1">`.
   Uses neutral semantic colors that harmonize with all 4 upstream themes
   (apple-ui, modern-board, tg, claude-code) in both light & dark modes.
   ========================================================================== */

import { THEME_FIXES_CSS } from './theme-fixes';

const STYLE_ATTR = 'data-ns-ext-enhancements';

export const ENHANCEMENT_CSS = `
/* ── 1. User Profile Joined Days (Luxury Metallic Nameplate + Supreme Platinum) ── */
.ns-ext-join-days-pill {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
  font-weight: 650;
  line-height: 1.3;
  padding: 1px 7px;
  border-radius: 0 999px 999px 0;
  background: linear-gradient(135deg, #f8fafc 0%, #e4e9f0 52%, #f1f5f9 100%);
  border: 1px solid rgba(148, 163, 184, 0.45);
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
}

.ns-ext-join-days-pill.is-standalone {
  border-radius: 999px;
  border-left: 1px solid rgba(148, 163, 184, 0.45);
  margin-left: 4px;
}

.ns-ext-join-days-pill.is-inline {
  font-size: 10.5px;
  font-weight: 650;
  line-height: 1.25;
  padding: 1px 6px;
  margin-left: 0;
  border-radius: 0 999px 999px 0;
  border-left: none;
}

.ns-user-lv-tag + .ns-ext-join-days-pill.is-inline,
.ns-claude-code-lv + .ns-ext-join-days-pill.is-inline {
  margin-left: -5px;
}

.ns-ext-native-lv-pill + .ns-ext-join-days-pill.is-inline {
  margin-left: 0;
}

/* ── Progressive Prestige Metallic Palette (Light Mode) ──────────────────── */
[data-ns-ext-lv-tier],
[data-ns-ext-days-tier] {
  position: relative;
  overflow: hidden;
}

[data-ns-ext-lv-tier="lv-0"],
[data-ns-ext-days-tier="d-0"] {
  background: linear-gradient(135deg, #f8fafc 0%, #e4e9f0 52%, #f1f5f9 100%) !important;
  color: #475569 !important;
  border: 1px solid rgba(148, 163, 184, 0.45) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

[data-ns-ext-days-tier="d-1"] {
  background: linear-gradient(135deg, #ecfeff 0%, #baeef8 50%, #dff9fd 100%) !important;
  color: #0e5a6d !important;
  border: 1px solid rgba(6, 182, 212, 0.42) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

[data-ns-ext-lv-tier="lv-2"],
[data-ns-ext-days-tier="d-2"] {
  background: linear-gradient(135deg, #ecfdf5 0%, #b4f4d7 48%, #d6fceb 100%) !important;
  color: #065f46 !important;
  border: 1px solid rgba(16, 185, 129, 0.44) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 1px 2px rgba(5, 150, 105, 0.09);
}

[data-ns-ext-lv-tier="lv-4"],
[data-ns-ext-days-tier="d-3"] {
  background: linear-gradient(135deg, #eef5ff 0%, #bdd9ff 46%, #dceaff 78%, #e4e9ff 100%) !important;
  color: #1e3a8a !important;
  border: 1px solid rgba(59, 130, 246, 0.45) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88), 0 1px 3px rgba(37, 99, 235, 0.12);
}

[data-ns-ext-lv-tier="lv-6"],
[data-ns-ext-days-tier="d-4"] {
  background: linear-gradient(135deg, #faf5ff 0%, #d8c7fe 44%, #ece0ff 74%, #f5eaff 100%) !important;
  color: #5b21b6 !important;
  border: 1px solid rgba(139, 92, 246, 0.5) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 1px 4px rgba(109, 40, 217, 0.16);
}

[data-ns-ext-lv-tier="lv-7"],
[data-ns-ext-days-tier="d-5"] {
  background: linear-gradient(130deg, #fff9e6 0%, #f8d774 36%, #fff1bf 62%, #eab308 118%) !important;
  color: #6b3406 !important;
  border: 1px solid rgba(217, 119, 6, 0.58) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 1px 6px rgba(217, 119, 6, 0.24);
  text-shadow: 0 0.5px 0 rgba(255, 255, 255, 0.55);
}

[data-ns-ext-lv-tier="lv-10"] {
  background: linear-gradient(125deg, #171c28 0%, #2d3852 28%, #4b5978 48%, #22283a 70%, #3a4460 100%) !important;
  color: #f8fafc !important;
  border: 1px solid rgba(203, 213, 225, 0.8) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.42), inset 0 -1px 0 rgba(15, 23, 42, 0.55), 0 1px 7px rgba(30, 41, 59, 0.32);
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.42);
}

[data-ns-ext-days-tier="d-6"] {
  background: linear-gradient(125deg, #f8fafc 0%, #dbe6f6 24%, #ffffff 46%, #e4dcf8 68%, #cbd8ee 100%) !important;
  color: #0f172a !important;
  border: 1px solid rgba(100, 116, 139, 0.65) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.98), inset 0 -1px 0 rgba(148, 163, 184, 0.42), 0 1px 7px rgba(99, 102, 241, 0.24);
  text-shadow: 0 0.5px 0 rgba(255, 255, 255, 0.85);
}

[data-ns-ext-days-tier] {
  border-left: none !important;
}

/* ── Dark Mode Progressive Prestige Overrides (Themes & Native dark-layout) ─ */
:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) :is([data-ns-ext-lv-tier="lv-0"], [data-ns-ext-days-tier="d-0"]) {
  background: linear-gradient(135deg, rgba(148, 163, 184, 0.22) 0%, rgba(71, 85, 105, 0.34) 55%, rgba(148, 163, 184, 0.18) 100%) !important;
  color: #cbd5e1 !important;
  border-color: rgba(148, 163, 184, 0.34) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) [data-ns-ext-days-tier="d-1"] {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.28) 0%, rgba(14, 116, 144, 0.36) 52%, rgba(34, 211, 238, 0.24) 100%) !important;
  color: #67e8f9 !important;
  border-color: rgba(34, 211, 238, 0.42) !important;
  box-shadow: inset 0 1px 0 rgba(165, 243, 252, 0.18);
}

:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) :is([data-ns-ext-lv-tier="lv-2"], [data-ns-ext-days-tier="d-2"]) {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.3) 0%, rgba(6, 95, 70, 0.4) 52%, rgba(52, 211, 153, 0.26) 100%) !important;
  color: #6ee7b7 !important;
  border-color: rgba(52, 211, 153, 0.44) !important;
  box-shadow: inset 0 1px 0 rgba(167, 243, 208, 0.2);
}

:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) :is([data-ns-ext-lv-tier="lv-4"], [data-ns-ext-days-tier="d-3"]) {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.36) 0%, rgba(30, 64, 175, 0.44) 52%, rgba(99, 102, 241, 0.34) 100%) !important;
  color: #bfdbfe !important;
  border-color: rgba(96, 165, 250, 0.5) !important;
  box-shadow: inset 0 1px 0 rgba(191, 219, 254, 0.22), 0 0 8px rgba(59, 130, 246, 0.16);
}

:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) :is([data-ns-ext-lv-tier="lv-6"], [data-ns-ext-days-tier="d-4"]) {
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.4) 0%, rgba(76, 29, 149, 0.52) 50%, rgba(192, 132, 252, 0.36) 100%) !important;
  color: #e9d5ff !important;
  border-color: rgba(192, 132, 252, 0.56) !important;
  box-shadow: inset 0 1px 0 rgba(233, 213, 255, 0.24), 0 0 10px rgba(139, 92, 246, 0.22);
}

:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) :is([data-ns-ext-lv-tier="lv-7"], [data-ns-ext-days-tier="d-5"]) {
  background: linear-gradient(128deg, #3b2d0e 0%, #6b4c12 36%, #2b2009 64%, #7c5914 100%) !important;
  color: #fde68a !important;
  border-color: rgba(251, 191, 36, 0.68) !important;
  box-shadow: inset 0 1px 0 rgba(254, 243, 199, 0.32), 0 0 10px rgba(245, 158, 11, 0.26);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) :is([data-ns-ext-lv-tier="lv-10"], [data-ns-ext-days-tier="d-6"]) {
  background: linear-gradient(125deg, #d8e2f0 0%, #ffffff 28%, #c7d4e8 52%, #e2dcfa 76%, #f8fafc 100%) !important;
  color: #0f172a !important;
  border-color: rgba(255, 255, 255, 0.88) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 1), inset 0 -1px 0 rgba(100, 116, 139, 0.45), 0 0 12px rgba(226, 232, 240, 0.38);
  text-shadow: 0 0.5px 0 rgba(255, 255, 255, 0.8);
}

@keyframes nsExtPrestigeGlint {
  0%, 72%, 100% { transform: translateX(-140%) skewX(-24deg); opacity: 0; }
  78% { opacity: 0.55; }
  92% { transform: translateX(220%) skewX(-24deg); opacity: 0; }
}

:is([data-ns-ext-lv-tier="lv-7"], [data-ns-ext-lv-tier="lv-10"], [data-ns-ext-days-tier="d-5"], [data-ns-ext-days-tier="d-6"])::after {
  content: '';
  position: absolute;
  inset: 0;
  width: 48%;
  background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.55) 50%, transparent 100%);
  pointer-events: none;
  animation: nsExtPrestigeGlint 5.6s ease-in-out infinite;
}

.is-low-memory :is([data-ns-ext-lv-tier], [data-ns-ext-days-tier])::after {
  animation: none !important;
  display: none !important;
}

@media (prefers-reduced-motion: reduce) {
  :is([data-ns-ext-lv-tier], [data-ns-ext-days-tier])::after {
    animation: none !important;
    display: none !important;
  }
}

html[data-ns-ext-hide-join-days="1"] .ns-join-days-tag {
  display: none !important;
}

html[data-ns-ext-hide-join-days="1"] .ns-badge-pair.has-days > [data-ns-lv-tier] {
  border-radius: 999px !important;
}

[data-ns-ext-lv-joined="inline"] {
  border-radius: 999px 0 0 999px !important;
  margin-right: 0 !important;
}

.ns-ext-native-lv-pill {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  margin-left: 5px;
  padding: 1px 6px;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.25;
  border-radius: 999px 0 0 999px;
  background: linear-gradient(135deg, #eef5ff 0%, #bdd9ff 50%, #dceaff 100%);
  color: #1e3a8a;
  border: 1px solid rgba(59, 130, 246, 0.45);
  vertical-align: middle;
}

[data-ns-ext-lv-joined="1"]:not(.ns-badge-pair) {
  display: inline-flex !important;
  align-items: center;
  padding: 1px 7px !important;
  border-radius: 999px 0 0 999px !important;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  border-right: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: color-mix(in srgb, currentColor 14%, transparent);
  line-height: 1.3;
}

/* Badge-pair is only a shell. A mistaken lv-tier here paints the lv-10 black plate behind the days tag. */
.ns-badge-pair[data-ns-ext-lv-tier],
.ns-badge-pair[data-ns-ext-lv-joined],
:is(html[data-ns-theme="dark"], [data-theme="dark"], html:not([data-ns-theme="light"]) body.dark-layout) .ns-badge-pair[data-ns-ext-lv-tier] {
  background: transparent !important;
  background-image: none !important;
  border: 0 !important;
  box-shadow: none !important;
  color: inherit !important;
  text-shadow: none !important;
  padding: 0 !important;
}

.ns-badge-pair:has(.ns-join-days-tag) + .ns-ext-join-days-pill,
.ns-join-days-tag + .ns-ext-join-days-pill,
section[aria-label="用户主页"] .ns-badge-pair ~ .ns-ext-join-days-pill {
  display: none !important;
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

/* ── 9. DM Inline Search & Filter Bar ────────────────────────────────────── */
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

/* ── 13. Native NodeSeek Reply Tree & Cross-Page Lazy Context Preview ─────── */
html[data-ns-ext-hide-reply-tree="1"] .ns-rt-toggle,
html[data-ns-ext-hide-reply-tree="1"] .ns-rt-parent-wrap,
html[data-ns-ext-hide-reply-tree="1"] .ns-rt-branch-wrap {
  display: none !important;
}

.ns-ext-rt-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin: 8px 0 10px;
  padding: 7px 12px;
  border-radius: 10px;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid rgba(148, 163, 184, 0.22);
  font-size: 12px;
  color: #475569;
}

body.dark-layout .ns-ext-rt-bar {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.12);
  color: #cbd5e1;
}

.ns-ext-rt-toggle {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
}

.ns-ext-rt-toggle-btn {
  border: none;
  background: transparent;
  color: inherit;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.ns-ext-rt-toggle-btn.is-active {
  background: #2563eb;
  color: #ffffff;
}

[data-ns-ext-rt-list="1"] {
  display: flex !important;
  flex-direction: column !important;
}

[data-ns-ext-rt-depth="1"] {
  margin-left: 22px !important;
  border-left: 2.5px solid rgba(37, 99, 235, 0.42) !important;
  padding-left: 12px !important;
}

[data-ns-ext-rt-depth="2"] {
  margin-left: 42px !important;
  border-left: 2.5px solid rgba(37, 99, 235, 0.3) !important;
  padding-left: 12px !important;
}

[data-ns-ext-rt-depth="3"] {
  margin-left: 58px !important;
  border-left: 2px dashed rgba(37, 99, 235, 0.28) !important;
  padding-left: 12px !important;
}

.ns-ext-rt-parent-wrap {
  margin: 4px 0 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ns-ext-rt-parent-btn {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 4px 10px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-left: 2.5px solid #2563eb;
  background: rgba(37, 99, 235, 0.06);
  color: #334155;
  font-size: 12px;
  line-height: 1.4;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

body.dark-layout .ns-ext-rt-parent-btn {
  background: rgba(59, 130, 246, 0.12);
  color: #e2e8f0;
  border-color: rgba(148, 163, 184, 0.24);
  border-left-color: #60a5fa;
}

.ns-ext-rt-parent-btn.is-missing {
  border-left-style: dashed;
}

.ns-ext-rt-preview-box {
  padding: 8px 11px;
  border-radius: 8px;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid rgba(148, 163, 184, 0.24);
  font-size: 12.5px;
  line-height: 1.5;
}

.ns-ext-rt-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
  font-size: 11.5px;
}

.ns-ext-rt-preview-link {
  color: #2563eb;
  font-weight: 600;
  text-decoration: none;
}

.ns-ext-rt-branch-wrap {
  margin: 8px 0 4px;
}

.ns-ext-rt-branch-pill {
  border: 1px solid rgba(37, 99, 235, 0.3);
  background: rgba(37, 99, 235, 0.08);
  color: #2563eb;
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

body.dark-layout .ns-ext-rt-branch-pill {
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.16);
  border-color: rgba(96, 165, 250, 0.35);
}

.ns-ext-rt-branch-list {
  margin-top: 6px;
  padding-left: 10px;
  border-left: 2px solid rgba(37, 99, 235, 0.32);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ns-ext-rt-branch-item {
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: transparent;
  color: inherit;
  border-radius: 7px;
  padding: 5px 9px;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ns-ext-rt-branch-item[data-rt-rel="2"] { margin-left: 12px; }
.ns-ext-rt-branch-item[data-rt-rel="3"] { margin-left: 24px; }

/* ── 14. Native "管理记录" Trigger Button & On-Demand Ruling Modal ─────────── */
.ns-ext-ruling-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 19px;
  padding: 0 7px;
  margin-left: 5px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.42);
  background: rgba(148, 163, 184, 0.12);
  color: #475569;
  font-size: 11px;
  font-weight: 550;
  line-height: 1;
  white-space: nowrap;
  vertical-align: middle;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.ns-ext-ruling-btn.is-inline {
  height: 17px;
  padding: 0 5.5px;
  margin-left: 4px;
  font-size: 10px;
}

.ns-ext-ruling-btn:hover {
  background: rgba(37, 99, 235, 0.12);
  border-color: rgba(37, 99, 235, 0.45);
  color: #2563eb;
}

body.dark-layout .ns-ext-ruling-btn,
html[data-ns-theme="dark"] .ns-ext-ruling-btn {
  background: rgba(148, 163, 184, 0.16);
  border-color: rgba(148, 163, 184, 0.32);
  color: #cbd5e1;
}

body.dark-layout .ns-ext-ruling-btn:hover,
html[data-ns-theme="dark"] .ns-ext-ruling-btn:hover {
  background: rgba(96, 165, 250, 0.2);
  border-color: rgba(96, 165, 250, 0.55);
  color: #93c5fd;
}

.ns-rm-bg { position: fixed; inset: 0; z-index: 2147483000; display: flex; align-items: center; justify-content: center; padding: 18px; background: rgba(15, 23, 42, 0.52); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; box-sizing: border-box; }
.ns-rm-bg * { box-sizing: border-box; }
.ns-rm-card { width: min(580px, 100%); max-height: min(82vh, 700px); display: flex; flex-direction: column; border-radius: 16px; background: #fff; color: #0f172a; border: 1px solid rgba(15, 23, 42, 0.12); box-shadow: 0 24px 64px rgba(15, 23, 42, 0.28); overflow: hidden; }
.ns-rm-bg[data-theme="dark"] .ns-rm-card { background: #181c24; color: #f1f5f9; border-color: rgba(255, 255, 255, 0.12); }
.ns-rm-head, .ns-rm-tabs, .ns-rm-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; flex-shrink: 0; }
.ns-rm-head { padding: 12px 16px; border-bottom: 1px solid rgba(148, 163, 184, 0.22); }
.ns-rm-tabs { padding: 8px 16px; border-bottom: 1px solid rgba(148, 163, 184, 0.16); background: rgba(148, 163, 184, 0.06); }
.ns-rm-foot { padding: 10px 16px; border-top: 1px solid rgba(148, 163, 184, 0.2); font-size: 12px; }
.ns-rm-user { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ns-rm-avatar { width: 34px; height: 34px; border-radius: 50%; object-fit: cover; background: rgba(148, 163, 184, 0.2); flex-shrink: 0; }
.ns-rm-title { font-size: 15px; font-weight: 650; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ns-rm-sub, .ns-rm-meta { font-size: 11.5px; color: #64748b; }
.ns-rm-bg[data-theme="dark"] :is(.ns-rm-sub, .ns-rm-meta, .ns-rm-empty) { color: #94a3b8; }
.ns-rm-close { width: 30px; height: 30px; border-radius: 999px; border: none; background: transparent; color: inherit; font-size: 18px; cursor: pointer; }
.ns-rm-close:hover { background: rgba(148, 163, 184, 0.2); }
.ns-rm-seg, .ns-rm-pager { display: inline-flex; align-items: center; gap: 6px; }
.ns-rm-tab, .ns-rm-btn { height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid rgba(148, 163, 184, 0.34); background: transparent; color: inherit; font-size: 12px; font-weight: 550; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; }
.ns-rm-tab.is-active { background: #2563eb; border-color: #2563eb; color: #fff; }
.ns-rm-btn:hover:not(:disabled) { border-color: #2563eb; color: #2563eb; }
.ns-rm-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ns-rm-body { flex: 1; min-height: 160px; overflow-y: auto; padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; }
.ns-rm-empty { padding: 34px 16px; text-align: center; font-size: 13.5px; color: #64748b; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.ns-rm-clean { padding: 6px 14px; border-radius: 999px; background: rgba(16, 185, 129, 0.14); color: #059669; font-size: 13px; font-weight: 600; }
.ns-rm-bg[data-theme="dark"] .ns-rm-clean { color: #34d399; }
.ns-rm-item { padding: 11px 13px; border-radius: 12px; border: 1px solid rgba(148, 163, 184, 0.24); background: rgba(148, 163, 184, 0.05); display: flex; flex-direction: column; gap: 7px; }
.ns-rm-top, .ns-rm-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.ns-rm-top { font-size: 12.5px; }
.ns-rm-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.ns-rm-pill { padding: 3px 9px; border-radius: 7px; font-size: 12.5px; font-weight: 550; background: rgba(148, 163, 184, 0.16); }
.ns-rm-pill.is-warn { background: rgba(239, 68, 68, 0.14); color: #dc2626; }
.ns-rm-bg[data-theme="dark"] .ns-rm-pill.is-warn { background: rgba(248, 113, 113, 0.2); color: #fca5a5; }
.ns-rm-link { color: #2563eb; text-decoration: none; font-size: 12px; font-weight: 550; }
.ns-rm-bg[data-theme="dark"] .ns-rm-link { color: #60a5fa; }
.ns-rm-link:hover { text-decoration: underline; }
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
