#!/usr/bin/env node
/**
 * Read-only upstream discovery module.
 *
 * Scans `../nodeseek-ui` (or `process.env.NODESEEK_UI_DIR`) without modifying
 * anything in the upstream repository. Extracts:
 *   - Registered themes (`themes/<id>/theme.json`)
 *   - Route exclusion & origin contracts (`shared/router/paths.ts`)
 *   - Default `@connect` hosts (`build/theme-vite.ts` fallback + theme manifests)
 *   - Local sticker asset directory (`assets/stickers`)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const extRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_UPSTREAM_ORIGINS = [
  'https://www.nodeseek.com',
  'https://nodeseek.com',
];

export const DEFAULT_UPSTREAM_CONNECT = [
  'api.nodeimage.com',
  'www.nodeimage.com',
  'nodeimage.com',
  'nsrule.bulo.top',
];

export const FALLBACK_EXCLUDED_PATHS = [
  '/signIn.html',
  '/register.html',
  '/emailSignIn.html',
  '/smsSignIn.html',
  '/forgetPassword.html',
];

/** Resolves the read-only upstream `nodeseek-ui` directory. */
export function resolveUpstreamRoot() {
  const envDir = process.env.NODESEEK_UI_DIR?.trim();
  const candidate = envDir ? resolve(extRoot, envDir) : resolve(extRoot, '..', 'nodeseek-ui');

  if (!existsSync(candidate) || !existsSync(join(candidate, 'themes'))) {
    throw new Error(
      `[discover-upstream] 找不到上游仓库 nodeseek-ui: ${candidate}\n` +
        `请确认 ../nodeseek-ui 存在，或通过环境变量 NODESEEK_UI_DIR 指定上游路径。`
    );
  }
  return candidate;
}

/**
 * Extracts a string array literal exported as `export const <name> = [...] as const`
 * from a pure TypeScript module without executing or mutating upstream files.
 */
function parseConstStringArray(source, exportName) {
  const re = new RegExp(`export\\s+const\\s+${exportName}\\s*=\\s*\\[([\\s\\S]*?)\\]`);
  const match = source.match(re);
  if (!match) return null;
  const values = [];
  const itemRe = /['"]([^'"]+)['"]/g;
  let m;
  while ((m = itemRe.exec(match[1])) !== null) {
    values.push(m[1]);
  }
  return values.length > 0 ? values : null;
}

/** Reads route exclusion and origin contracts directly from upstream `shared/router/paths.ts`. */
export function readUpstreamRouteContracts(upstreamRoot = resolveUpstreamRoot()) {
  const pathsFile = join(upstreamRoot, 'shared', 'router', 'paths.ts');
  if (!existsSync(pathsFile)) {
    return {
      origins: [...DEFAULT_UPSTREAM_ORIGINS],
      excludedPaths: [...FALLBACK_EXCLUDED_PATHS],
    };
  }
  const source = readFileSync(pathsFile, 'utf8');
  const origins = parseConstStringArray(source, 'DEFAULT_ORIGINS') ?? [...DEFAULT_UPSTREAM_ORIGINS];
  const excludedPaths =
    parseConstStringArray(source, 'EXCLUDED_PATHS') ?? [...FALLBACK_EXCLUDED_PATHS];
  return { origins, excludedPaths };
}

/** Discovers all valid themes under `<upstream>/themes/<id>/theme.json`. */
export function discoverUpstreamThemes(upstreamRoot = resolveUpstreamRoot()) {
  const themesDir = join(upstreamRoot, 'themes');
  const themes = [];

  for (const entry of readdirSync(themesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('__')) {
      continue;
    }
    const themeRoot = join(themesDir, entry.name);
    const manifestPath = join(themeRoot, 'theme.json');
    if (!existsSync(manifestPath)) continue;

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const entryRel = manifest.entry || 'src/main.tsx';
    const entryAbs = resolve(themeRoot, entryRel);
    if (!existsSync(entryAbs)) {
      throw new Error(`[discover-upstream] 主题 "${entry.name}" 入口文件不存在: ${entryAbs}`);
    }

    const classPrefix = manifest.runtime?.classPrefix || `ns-${entry.name}`;
    const storagePrefix = manifest.runtime?.storagePrefix || classPrefix.replace(/-/g, '_');

    themes.push({
      id: manifest.id || entry.name,
      name: manifest.name || `nodeseek-${entry.name}`,
      displayName: manifest.displayName || manifest.name || entry.name,
      version: manifest.version || '0.0.0',
      description: manifest.description || '',
      author: manifest.author || '',
      tags: Array.isArray(manifest.tags) ? manifest.tags : [],
      colors: {
        light: manifest.runtime?.colors?.light || '#f5f5f7',
        dark: manifest.runtime?.colors?.dark || '#0e0e10',
      },
      classPrefix,
      mountId: manifest.runtime?.mountId || `${classPrefix}-mount`,
      storagePrefix,
      origins:
        Array.isArray(manifest.userscript?.origins) && manifest.userscript.origins.length > 0
          ? manifest.userscript.origins
          : null,
      connect: Array.isArray(manifest.userscript?.connect) ? manifest.userscript.connect : [],
      themeRoot,
      entryAbs,
      bundleRelPath: `themes/${manifest.id || entry.name}.js`,
    });
  }

  // Keep apple-ui first if present (flagship default), then alphabetical
  return themes.sort((a, b) => {
    if (a.id === 'apple-ui') return -1;
    if (b.id === 'apple-ui') return 1;
    return a.id.localeCompare(b.id);
  });
}

/** Aggregates complete read-only upstream snapshot for build scripts. */
export function inspectUpstream() {
  const upstreamRoot = resolveUpstreamRoot();
  const routes = readUpstreamRouteContracts(upstreamRoot);
  const themes = discoverUpstreamThemes(upstreamRoot);

  const originSet = new Set(routes.origins);
  const connectSet = new Set(DEFAULT_UPSTREAM_CONNECT);

  for (const t of themes) {
    if (t.origins) {
      for (const o of t.origins) originSet.add(o);
    }
    for (const host of t.connect) connectSet.add(host);
  }

  const stickersDir = join(upstreamRoot, 'assets', 'stickers');

  return {
    upstreamRoot,
    themes,
    origins: [...originSet],
    excludedPaths: routes.excludedPaths,
    connectHosts: [...connectSet],
    stickersDir: existsSync(stickersDir) ? stickersDir : null,
  };
}

// CLI entry
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] || 'list';
  const info = inspectUpstream();

  if (mode === 'json') {
    console.log(
      JSON.stringify(
        {
          upstreamRoot: info.upstreamRoot,
          origins: info.origins,
          excludedPaths: info.excludedPaths,
          connectHosts: info.connectHosts,
          hasStickers: Boolean(info.stickersDir),
          themes: info.themes.map(({ themeRoot, entryAbs, ...pub }) => pub),
        },
        null,
        2
      )
    );
  } else {
    console.log(`Upstream: ${info.upstreamRoot}`);
    console.log(`Origins : ${info.origins.join(', ')}`);
    console.log(`Excluded: ${info.excludedPaths.join(', ')}`);
    console.log(`Connect : ${info.connectHosts.join(', ')}`);
    console.log(`Themes (${info.themes.length}):`);
    for (const t of info.themes) {
      console.log(
        `  - ${t.id.padEnd(14)} v${t.version.padEnd(8)} ${t.displayName.padEnd(24)} light=${t.colors.light} dark=${t.colors.dark}`
      );
    }
  }
}
