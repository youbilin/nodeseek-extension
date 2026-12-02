/* ==========================================================================
   Auto-Close StickerPicker Bridge (Zero-Diff Upstream)

   Wraps upstream `@ns-shared/components/StickerPicker` so selecting any
   official, theme, or custom sticker automatically closes the sticker panel
   after insertion across all 4 themes.
   ========================================================================== */

import {
  StickerPicker as UpstreamStickerPicker,
  type StickerPickerProps,
} from '@ns-shared/components/StickerPicker';

export type { StickerPickerProps };

export function StickerPicker(props: StickerPickerProps) {
  const { onSelect, onClose, ...rest } = props;
  return (
    <UpstreamStickerPicker
      {...rest}
      onClose={onClose}
      onSelect={(markdown) => {
        onSelect(markdown);
        onClose?.();
      }}
    />
  );
}
