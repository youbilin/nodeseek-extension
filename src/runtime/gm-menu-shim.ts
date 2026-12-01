/* ==========================================================================
   `GM_registerMenuCommand` Collector Shim

   Captures menu commands registered by upstream `prepaint.ts` so the
   extension runtime can expose or invoke them without a userscript manager.
   ========================================================================== */

export interface RegisteredMenuCommand {
  caption: string;
  onClick: () => void;
}

const commands: RegisteredMenuCommand[] = [];

export function getRegisteredMenuCommands(): readonly RegisteredMenuCommand[] {
  return commands;
}

export function installGmMenuShim(): void {
  const g = globalThis as Record<string, unknown>;
  g.GM_registerMenuCommand = (caption: string, onClick: () => void): void => {
    commands.push({ caption, onClick });
  };
}
