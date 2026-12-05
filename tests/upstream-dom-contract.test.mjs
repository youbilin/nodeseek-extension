import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveUpstreamRoot } from '../scripts/discover-upstream.mjs';

function readAllSources(dir) {
  let combined = '';
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      combined += readAllSources(full);
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      combined += '\n' + readFileSync(full, 'utf8');
    }
  }
  return combined;
}

const upstreamRoot = resolveUpstreamRoot();

const CONTRACTS = [
  {
    theme: 'apple-ui',
    tokens: [
      'aria-label="用户主页"',
      'ns-space-avatar',
      'ns-comment-item',
      'data-floor',
      'ns-reaction-bar',
      'ns-author-name',
      'ns-post-title',
      'ns-post-row',
      'ns-dm-list',
      'ns-prose',
      'ns-sheet-stage',
      'ns-sheet-quickjump',
      'ns-ruling-trigger-btn',
    ],
  },
  {
    theme: 'modern-board',
    tokens: [
      'aria-label="用户主页"',
      'ns-space-avatar',
      'ns-comment-item',
      'data-floor',
      'ns-reaction-bar',
      'ns-author-name',
      'wb-thread-row',
      'wb-row-title',
      'ns-dm-list',
      'ns-prose',
      'ns-sheet-stage',
      'ns-sheet-quickjump',
      'ns-ruling-trigger-btn',
    ],
  },
  {
    theme: 'tg',
    tokens: [
      'aria-label="用户主页"',
      'ns-space-avatar',
      'tg-msg-row',
      'data-floor',
      'tg-peer-name',
      'tg-bubble-acts',
      'tg-chat-rows',
      'tg-chat-row',
      'tg-chat-title',
      'ns-prose',
      'tg-chat-stage',
      'tg-quickjump',
      'ns-ruling-trigger-btn',
    ],
  },
  {
    theme: 'claude-code',
    tokens: [
      'ns-claude-code-lv',
      'ns-claude-code-floor',
      'data-floor',
      'ns-claude-code-floor-actions',
      'ns-claude-code-author-trigger',
      'ns-claude-code-thread-meta',
      'ns-claude-code-dm-peers',
      'ns-claude-code-dm-peer',
      'ns-claude-code-feed-row',
      'ns-claude-code-row-title',
      'ns-prose',
      'ns-claude-code-thread-stage',
      'ns-claude-code-quickjump',
      'ns-ruling-trigger-btn',
    ],
  },
];

for (const contract of CONTRACTS) {
  test(`upstream DOM selector contract holds for theme "${contract.theme}"`, () => {
    const srcDir = join(upstreamRoot, 'themes', contract.theme, 'src');
    const corpus = readAllSources(srcDir);
    const missing = contract.tokens.filter((token) => !corpus.includes(token));
    assert.deepEqual(
      missing,
      [],
      `Upstream theme "${contract.theme}" changed/removed required DOM selectors: ${missing.join(', ')}`
    );
  });
}
