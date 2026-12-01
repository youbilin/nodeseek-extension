/* ==========================================================================
   Live Color-Mode Bridge for Upstream `useThemeMode`

   Routed via Vite resolveId hook during extension build without modifying
   `../nodeseek-ui/shared/hooks/useThemeMode.ts`. Subscribes to Popup/command
   color-mode broadcasts so light/dark/auto switches happen in 0ms with zero
   page reload and keep in-page topbar sun/moon icons perfectly in sync.
   ========================================================================== */

import { useEffect } from 'preact/hooks';
import {
  useThemeMode as upstreamUseThemeMode,
  type UseThemeModeOptions,
} from '@ns-shared/hooks/useThemeMode';
import type { ExtColorMode } from '../shared/protocol';

export type { UseThemeModeOptions };

export const EXT_COLOR_MODE_EVENT = 'ns-ext:apply-color-mode';

export function useThemeMode(options: UseThemeModeOptions) {
  const result = upstreamUseThemeMode(options);
  const { mode, setMode } = result;

  useEffect(() => {
    const onExternalMode = (event: Event) => {
      const detail = (event as CustomEvent<{ mode?: ExtColorMode }>).detail;
      if (
        (detail?.mode === 'auto' || detail?.mode === 'light' || detail?.mode === 'dark') &&
        detail.mode !== mode
      ) {
        setMode(detail.mode);
      }
    };
    window.addEventListener(EXT_COLOR_MODE_EVENT, onExternalMode);
    return () => {
      window.removeEventListener(EXT_COLOR_MODE_EVENT, onExternalMode);
    };
  }, [mode, setMode]);

  return result;
}
