import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectUpstream } from '../scripts/discover-upstream.mjs';

test('upstream discovery resolves read-only nodeseek-ui themes & route contracts', () => {
  const info = inspectUpstream();
  assert.ok(info.themes.length >= 1, 'should discover at least one upstream theme');
  assert.ok(info.origins.includes('https://www.nodeseek.com'), 'should include www.nodeseek.com origin');
  assert.ok(info.excludedPaths.includes('/signIn.html'), 'should exclude /signIn.html auth route');

  for (const theme of info.themes) {
    assert.ok(theme.id && typeof theme.id === 'string');
    assert.ok(theme.bundleRelPath === `themes/${theme.id}.js`);
    assert.ok(theme.colors?.light && theme.colors?.dark);
  }
});
