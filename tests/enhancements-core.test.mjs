import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const buildDir = process.env.NS_EXT_TEST_BUILD_DIR;
assert.ok(buildDir, 'NS_EXT_TEST_BUILD_DIR must be provided by scripts/run-tests.mjs');

const mod = await import(pathToFileURL(join(buildDir, 'ext-enhancements.mjs')).href);
const syncMod = await import(pathToFileURL(join(buildDir, 'cloud-sync.mjs')).href);
const tradeMod = await import(pathToFileURL(join(buildDir, 'trade-calc.mjs')).href);
const mergeMod = await import(pathToFileURL(join(buildDir, 'backup-merge.mjs')).href);
const radarMod = await import(pathToFileURL(join(buildDir, 'radar-parser.mjs')).href);
const replyTreeMod = await import(pathToFileURL(join(buildDir, 'reply-tree.mjs')).href);
const replyComposerMod = await import(pathToFileURL(join(buildDir, 'reply-composer.mjs')).href);
const paginationMod = await import(pathToFileURL(join(buildDir, 'post-pagination.mjs')).href);
const rulingMod = await import(pathToFileURL(join(buildDir, 'ruling.mjs')).href);

test('computeJoinDays calculates registration days accurately across date formats', () => {
  const now = Date.UTC(2026, 11, 2, 12, 0, 0);
  // Same day -> 1 day
  assert.equal(mod.computeJoinDays('2026-12-02T01:00:00Z', now), 1);
  // Exactly 10 days ago -> 11th day
  assert.equal(mod.computeJoinDays('2026-11-22T12:00:00Z', now), 11);
  // Space-separated date string
  assert.equal(mod.computeJoinDays('2026-11-30 12:00:00', now) >= 2, true);
  // Epoch seconds
  const tenDaysAgoSec = Math.floor((now - 10 * 86_400_000) / 1000);
  assert.equal(mod.computeJoinDays(tenDaysAgoSec, now), 11);
  // Invalid inputs
  assert.equal(mod.computeJoinDays('', now), null);
  assert.equal(mod.computeJoinDays(null, now), null);
  assert.equal(mod.computeJoinDays('not-a-date', now), null);
});

test('resolveLevelTier and resolveDaysTier classify levels and 200-day buckets accurately', () => {
  assert.equal(mod.resolveLevelTier(0), 'lv-0');
  assert.equal(mod.resolveLevelTier(1), 'lv-0');
  assert.equal(mod.resolveLevelTier(2), 'lv-2');
  assert.equal(mod.resolveLevelTier(3), 'lv-2');
  assert.equal(mod.resolveLevelTier(4), 'lv-4');
  assert.equal(mod.resolveLevelTier(5), 'lv-4');
  assert.equal(mod.resolveLevelTier(6), 'lv-6');
  assert.equal(mod.resolveLevelTier(7), 'lv-7');
  assert.equal(mod.resolveLevelTier(9), 'lv-7');
  assert.equal(mod.resolveLevelTier(10), 'lv-10');
  assert.equal(mod.resolveLevelTier(13), 'lv-10');

  assert.equal(mod.resolveDaysTier(1), 'd-0');
  assert.equal(mod.resolveDaysTier(199), 'd-0');
  assert.equal(mod.resolveDaysTier(200), 'd-1');
  assert.equal(mod.resolveDaysTier(399), 'd-1');
  assert.equal(mod.resolveDaysTier(400), 'd-2');
  assert.equal(mod.resolveDaysTier(600), 'd-3');
  assert.equal(mod.resolveDaysTier(800), 'd-4');
  assert.equal(mod.resolveDaysTier(1000), 'd-5');
  assert.equal(mod.resolveDaysTier(1200), 'd-6');
  assert.equal(mod.resolveDaysTier(1600), 'd-6');
});

test('keyword highlight compilation and matching supports literal, regex & zero-width guard', () => {
  const rules = [
    { id: 'r1', pattern: 'CN2 GIA', target: 'title', color: 'amber', enabled: true },
    { id: 'r2', pattern: '\\bVPS\\d+\\b', isRegex: true, target: 'both', color: 'sky', enabled: true },
    { id: 'r3', pattern: 'disabled', target: 'both', color: 'rose', enabled: false },
    // Zero-width regex should never hang
    { id: 'r4', pattern: '^', isRegex: true, target: 'both', color: 'violet', enabled: true },
    // Malformed regex should be ignored safely
    { id: 'r5', pattern: '[unclosed', isRegex: true, target: 'both', color: 'emerald', enabled: true },
  ];

  const titleRules = mod.compileHighlightRules(rules, 'title');
  assert.equal(titleRules.length, 3); // r1, r2, r4

  const contentRules = mod.compileHighlightRules(rules, 'content');
  assert.equal(contentRules.length, 2); // r2, r4 (r1 is title-only)

  const matches = mod.findHighlightMatches('出瓦工 cn2 gia 和 VPS99 机器', titleRules);
  assert.equal(matches.length, 2);
  assert.equal(matches[0].color, 'amber');
  assert.equal(matches[1].color, 'sky');
});

test('pinned DM user matching supports dual UID + case-insensitive name & ordering', () => {
  let list = [];
  let res = mod.togglePinnedDmUser(list, { uid: 1001, name: 'Alice' });
  assert.equal(res.pinned, true);
  list = res.next;

  res = mod.togglePinnedDmUser(list, { name: 'Bob' });
  assert.equal(res.pinned, true);
  list = res.next;

  // Bob was pinned most recently so index 0
  assert.equal(mod.findPinnedDmIndex(list, { name: 'bob' }), 0);
  assert.equal(mod.findPinnedDmIndex(list, { uid: 1001, name: 'AliceRenamed' }), 1);

  // Move Bob down
  list = mod.movePinnedDmUser(list, 0, 1);
  assert.equal(mod.findPinnedDmIndex(list, { uid: 1001, name: 'Alice' }), 0);
  assert.equal(mod.findPinnedDmIndex(list, { name: 'Bob' }), 1);

  // Unpin Alice by UID
  res = mod.togglePinnedDmUser(list, { uid: 1001, name: 'Alice' });
  assert.equal(res.pinned, false);
  assert.equal(res.next.length, 1);
});

test('local blocked user helpers deduplicate case-insensitively and remove cleanly', () => {
  let list = [];
  list = mod.addBlockedUserName(list, 'Spammer');
  list = mod.addBlockedUserName(list, 'spammer');
  list = mod.addBlockedUserName(list, '  OtherUser ');
  assert.deepEqual(list, ['Spammer', 'OtherUser']);
  assert.equal(mod.isBlockedUserName(list, 'SPAMMER'), true);
  list = mod.removeBlockedUserName(list, 'SPAMMER');
  assert.deepEqual(list, ['OtherUser']);
});

test('normalizeExtEnhancements sanitizes malformed payloads safely', () => {
  const norm = mod.normalizeExtEnhancements({
    showProfileJoinDays: false,
    keywordHighlights: [
      { id: 'k1', pattern: '  抽奖  ', color: 'rose', target: 'title' },
      { id: 'k1', pattern: 'duplicate-id' },
      { pattern: '   ' },
      { id: 'k2', pattern: '优惠', color: 'invalid-color', target: 'bad' },
    ],
    pinnedDmUsers: [
      { uid: 42, name: 'Admin' },
      { uid: 42, name: 'AdminDup' },
      { name: '' },
    ],
  });

  assert.equal(norm.showProfileJoinDays, false);
  assert.equal(norm.floorQuickBlockEnabled, true);
  assert.equal(norm.dmPinEnabled, true);
  assert.equal(norm.keywordHighlights.length, 2);
  assert.equal(norm.keywordHighlights[0].pattern, '抽奖');
  assert.equal(norm.keywordHighlights[1].color, 'amber');
  assert.equal(norm.keywordHighlights[1].target, 'both');
  assert.equal(norm.pinnedDmUsers.length, 1);
  assert.equal(norm.pinnedDmUsers[0].uid, 42);
});

test('user notes helpers support dual UID + name matching, upsert, clear & tone preservation', () => {
  let notes = [];
  notes = mod.upsertUserNote(notes, { uid: 777, name: 'SellerA', note: '靠谱出鸡', tone: 'good' });
  assert.equal(notes.length, 1);
  assert.equal(mod.findUserNote(notes, { uid: 777, name: 'SellerA_New' })?.note, '靠谱出鸡');
  assert.equal(mod.findUserNote(notes, { name: 'sellera' })?.tone, 'good');

  // Update existing by name without passing uid preserves original uid
  notes = mod.upsertUserNote(notes, { name: 'SellerA', note: '历史交易2次', tone: 'info' });
  assert.equal(notes.length, 1);
  assert.equal(notes[0].uid, 777);
  assert.equal(notes[0].note, '历史交易2次');
  assert.equal(notes[0].tone, 'info');

  // Empty note deletes entry
  notes = mod.upsertUserNote(notes, { name: 'SellerA', note: '   ' });
  assert.equal(notes.length, 0);
});

test('cloud sync payload builder enforces per-item byte budget and parses snapshot cleanly', () => {
  const { payload, totalBytes } = syncMod.buildSyncPayloads({
    ext: { enabled: true, activeThemeId: 'apple-ui', colorMode: 'dark' },
    profile: {
      blockedUsersLocal: Array.from({ length: 5 }, (_, i) => `user_${i}`),
    },
    enhancements: {
      keywordHighlights: [{ id: 'h1', pattern: 'CN2', target: 'title', color: 'sky', enabled: true }],
      userNotes: [{ uid: 88, name: 'Tester', note: '靠谱', tone: 'good', updatedAt: 1000 }],
    },
    updatedAt: 1700000000000,
  });

  assert.ok(totalBytes > 0 && totalBytes < 20000);
  const parsed = syncMod.parseSyncSnapshot(payload);
  assert.equal(parsed.foundCount, 3);
  assert.equal(parsed.latestUpdatedAt, 1700000000000);
  assert.equal(parsed.localPatch.ns_ext_enhancements_v1.userNotes[0].note, '靠谱');
});

test('WebDAV target resolver validates URLs & backup filter strips credentials', () => {
  const ok = syncMod.resolveWebDavTarget({
    endpointUrl: 'https://dav.example.com/dav/nodeseek',
    username: 'u',
    password: 'secret',
    filename: 'backup.json',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.fileUrl, 'https://dav.example.com/dav/nodeseek/backup.json');
  assert.equal(ok.originPattern, 'https://dav.example.com/*');

  const bad = syncMod.resolveWebDavTarget({
    endpointUrl: 'ftp://invalid.host/dir',
    username: '',
    password: '',
    filename: 'backup.json',
  });
  assert.equal(bad.ok, false);

  const filtered = syncMod.filterBackupExportData({
    ns_ext_settings_v1: { enabled: true },
    ns_ext_webdav_v1: { password: 'MUST_NOT_LEAK' },
    ns_ext_sync_meta_v1: { lastPushAt: 123 },
    unrelated_key: 1,
  });
  assert.ok('ns_ext_settings_v1' in filtered);
  assert.equal('ns_ext_webdav_v1' in filtered, false);
  assert.equal('ns_ext_sync_meta_v1' in filtered, false);
  assert.equal('unrelated_key' in filtered, false);
});

test('VPS residual value calculator computes exact remaining days, CNY value & markdown', () => {
  const now = Date.UTC(2026, 11, 2, 0, 0, 0); // 2026-12-02
  const res = tradeMod.calculateResidualValue({
    renewalPrice: 100,
    currency: 'USD',
    exchangeRate: 7.3,
    cycle: 'annual',
    expiryDate: '2027-06-02', // 182 days later
    premiumCny: 20,
    nowMs: now,
  });

  assert.equal(res.ok, true);
  assert.equal(res.remainingDays, 182);
  assert.equal(res.renewalCny, 730);
  // 730 / 365 * 182 = 364.00
  assert.equal(res.residualValueCny, 364);
  assert.equal(res.suggestedTotalCny, 384);
  assert.ok(res.markdownSummary.includes('¥364.00'));
  assert.ok(res.markdownSummary.includes('¥384.00'));

  const invalid = tradeMod.calculateResidualValue({
    renewalPrice: -5,
    currency: 'CNY',
    cycle: 'monthly',
    expiryDate: '2027-01-01',
    nowMs: now,
  });
  assert.equal(invalid.ok, false);

  // Reverse mode: compute implied premium & premium rate from asking price
  const rev = tradeMod.calculateResidualValue({
    renewalPrice: 100,
    currency: 'USD',
    exchangeRate: 7.3,
    cycle: 'annual',
    expiryDate: '2027-06-02', // residual = 364.00
    mode: 'reverse',
    askingPriceCny: 400.4,
    nowMs: now,
  });
  assert.equal(rev.ok, true);
  assert.equal(rev.premiumCny, 36.4);
  assert.equal(rev.premiumRatePct, 10);
});

test('smart backup merge deduplicates highlights, blocked users, notes & DM pins without loss', () => {
  const localEnh = mod.normalizeExtEnhancements({
    keywordHighlights: [{ id: 'a', pattern: 'CN2', target: 'both', color: 'amber', enabled: true }],
    pinnedDmUsers: [{ uid: 10, name: 'Alice', pinnedAt: 100 }],
    userNotes: [{ uid: 10, name: 'Alice', note: '旧备注', tone: 'neutral', updatedAt: 100 }],
  });
  const incomingEnh = mod.normalizeExtEnhancements({
    keywordHighlights: [
      { id: 'b', pattern: 'cn2', target: 'both', color: 'sky', enabled: true }, // dup
      { id: 'c', pattern: 'DMIT', target: 'title', color: 'rose', enabled: true },
    ],
    pinnedDmUsers: [
      { uid: 10, name: 'Alice', pinnedAt: 200 }, // dup
      { name: 'Bob', pinnedAt: 300 },
    ],
    userNotes: [
      { name: 'Alice', note: '新靠谱备注', tone: 'good', updatedAt: 500 }, // newer wins, preserves uid
      { uid: 20, name: 'Charlie', note: '谨慎', tone: 'warn', updatedAt: 200 },
    ],
  });

  const merged = mergeMod.mergeExtEnhancements(localEnh, incomingEnh);
  assert.equal(merged.keywordHighlights.length, 2);
  assert.equal(merged.pinnedDmUsers.length, 2);
  assert.equal(merged.userNotes.length, 2);
  const aliceNote = mod.findUserNote(merged.userNotes, { uid: 10, name: 'Alice' });
  assert.equal(aliceNote?.note, '新靠谱备注');
  assert.equal(aliceNote?.uid, 10);
});

test('NodeSeek RSS XML parser & watchlist matcher support category filter and exclusions', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title><![CDATA[出 DMIT LAX Pro 传家宝 &amp; 赠邮箱]]></title>
      <link>https://www.nodeseek.com/post-123456-1</link>
      <category>交易</category>
      <pubDate>Wed, 02 Dec 2026 08:00:00 GMT</pubDate>
    </item>
    <item>
      <title>已出 DMIT LAX Pro 谢谢大家</title>
      <link>https://www.nodeseek.com/post-123458-1</link>
      <category>交易</category>
    </item>
    <item>
      <title>DMIT 线路测评体验分享</title>
      <link>https://www.nodeseek.com/post-123459-1</link>
      <category>测评</category>
    </item>
    <item>
      <title>日常水贴聊聊天气</title>
      <link>https://www.nodeseek.com/post-123457-1</link>
      <category>日常</category>
    </item>
  </channel></rss>`;

  const posts = radarMod.parseNodeSeekRssXml(sampleXml);
  assert.equal(posts.length, 4);
  assert.equal(posts[0].postId, 123456);
  assert.equal(posts[0].category, 'trade');
  assert.equal(posts[0].title, '出 DMIT LAX Pro 传家宝 & 赠邮箱');

  const rules = [
    { id: 'w1', pattern: 'dmit', isRegex: false, category: 'trade', excludePattern: '已出|已收', enabled: true },
    { id: 'w2', pattern: '瓦工', isRegex: false, category: 'all', enabled: true },
  ];
  assert.equal(radarMod.matchWatchlistRules(posts[0], rules), 'dmit');
  assert.equal(radarMod.matchWatchlistRules(posts[1], rules), null); // excluded by 已出
  assert.equal(radarMod.matchWatchlistRules(posts[2], rules), null); // category mismatch (review != trade)
  assert.equal(radarMod.matchWatchlistRules(posts[3], rules), null);

  // Dated WebDAV snapshot filename builder
  const snap = syncMod.buildSnapshotFilename(
    'nodeseek-backup.json',
    new Date(Date.UTC(2026, 11, 2, 12, 0, 0))
  );
  assert.equal(snap, 'nodeseek-backup.2026-12-02.json');
});

test('custom stickers chunk into chrome.storage.sync safely, skip local data URLs, and roundtrip', () => {
  const { payload, staleKeys } = syncMod.buildSyncPayloads({
    ext: { enabled: true, activeThemeId: 'apple-ui', colorMode: 'auto' },
    profile: {},
    enhancements: {},
    customStickers: [
      { id: 's1', name: '开心', url: 'https://cdn.nodeimage.com/a.gif', group: '可爱', sha256: 'abc123', addedAt: 100 },
      { id: 's2', name: '本地图', url: 'data:image/png;base64,iVBORw0KGgo=', localOnly: true, addedAt: 200 },
      { id: 's3', name: '赞', url: 'https://cdn.nodeimage.com/b.webp', addedAt: 300 },
    ],
    updatedAt: 1700000100000,
  });

  assert.ok(payload.ns_sync_stickers_c0, 'should pack syncable stickers into chunk 0');
  assert.equal(staleKeys.length, syncMod.SYNC_STICKERS_MAX_CHUNKS - 1);

  const parsed = syncMod.parseSyncSnapshot(payload);
  assert.equal(parsed.foundCount, 4);
  const restored = parsed.localPatch.ns_ext_shared_custom_stickers_v1;
  assert.equal(restored.length, 2);
  assert.equal(restored[0].name, '开心');
  assert.equal(restored[0].group, '可爱');
  assert.equal(restored[1].url, 'https://cdn.nodeimage.com/b.webp');
});

test('mergeCustomStickers & WebDAV sync token support Chrome <-> Safari cross-device sync', () => {
  const local = [
    { id: 'c1', name: 'Chrome表情', url: 'https://cdn.nodeimage.com/1.gif', sha256: 'sha1', hasLocalBackup: true, addedAt: 100 },
  ];
  const safariIncoming = [
    { id: 's1', name: '重复哈希', url: 'https://cdn.nodeimage.com/1-mirror.gif', sha256: 'sha1', addedAt: 150 },
    { id: 's2', name: 'Safari表情', url: 'https://cdn.nodeimage.com/2.gif', group: '手机', addedAt: 200 },
  ];

  const merged = mergeMod.mergeCustomStickers(local, safariIncoming);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].url, 'https://cdn.nodeimage.com/2.gif');
  assert.equal(merged[1].hasLocalBackup, true);

  // Backup patch merges both extension key and legacy userscript key into ns_ext_shared_custom_stickers_v1
  const { patch } = mergeMod.buildBackupStoragePatch(
    { ns_ext_shared_custom_stickers_v1: local },
    {
      ns_ext_shared_custom_stickers_v1: safariIncoming,
      ns_apple_custom_stickers_v1: [
        { id: 's3', name: '油猴表情', url: 'https://cdn.nodeimage.com/3.png', addedAt: 300 },
      ],
    },
    'merge'
  );
  assert.equal(patch.ns_ext_shared_custom_stickers_v1.length, 3);

  // One-paste WebDAV sync token roundtrip (with non-ASCII password/filename)
  const token = syncMod.encodeWebDavSyncToken({
    endpointUrl: 'https://dav.jianguoyun.com/dav/nodeseek/',
    username: 'user@example.com',
    password: 'app-pass-测试123',
    filename: 'nodeseek-theme-suite-backup.json',
  });
  assert.ok(token.startsWith('nsdav1:'));
  const decoded = syncMod.decodeWebDavSyncToken(token);
  assert.equal(decoded?.endpointUrl, 'https://dav.jianguoyun.com/dav/nodeseek/');
  assert.equal(decoded?.username, 'user@example.com');
  assert.equal(decoded?.password, 'app-pass-测试123');
  assert.equal(syncMod.decodeWebDavSyncToken('invalid-token'), null);
});

test('reply-tree conservative parser handles quotes, mentions, code blocks, unique-@ & cross-page parents', () => {
  const postId = 88888;
  // 1. Code block `#1` must NOT false-match
  const codeHint = replyTreeMod.extractReplyHintFromText('```css\ncolor: #123;\n```\n正常回复', '', postId, 5);
  assert.equal(codeHint.explicitFloor, null);

  // 2. Self-floor or future-floor reference must be rejected (no cycles)
  const selfHint = replyTreeMod.extractReplyHintFromText('@alice #5 自己', '', postId, 5);
  assert.equal(selfHint.explicitFloor, null);
  const futureHint = replyTreeMod.extractReplyHintFromText('@alice #99 未来', '', postId, 5);
  assert.equal(futureHint.explicitFloor, null);

  // 3. Build cross-page tree with conservative bare-@ rules
  const comments = [
    { commentId: 101, floorIndex: 1, posterName: 'Alice', markdown: '一楼首发' },
    { commentId: 102, floorIndex: 2, posterName: 'Bob', markdown: '> @Alice [#1](https://www.nodeseek.com/post-88888-1#1)\n> 一楼首发\n\n赞同！' },
    { commentId: 103, floorIndex: 3, posterName: 'Alice', markdown: '@Bob #2 谢谢' },
    // Bare @Alice should NOT link because Alice spoke TWICE earlier (#1 and #3) — conservative mode!
    { commentId: 104, floorIndex: 4, posterName: 'Charlie', markdown: '@Alice 请问哪家？' },
    // Bare @Charlie SHOULD link because Charlie spoke EXACTLY ONCE earlier (#4)
    { commentId: 105, floorIndex: 5, posterName: 'Dave', markdown: '@Charlie 是这家' },
    // Cross-page reply on page 9 referencing unloaded floor #12 on page 2
    { commentId: 185, floorIndex: 85, posterName: 'Eve', markdown: '> @Frank [#12](https://www.nodeseek.com/post-88888-2#12)\n\n第2页的方案可行' },
    // Deep reply chain to verify visualDepth clamping (max 3)
    { commentId: 186, floorIndex: 86, posterName: 'G', markdown: '@Alice #3 第四层' },
    { commentId: 187, floorIndex: 87, posterName: 'H', markdown: '@G #86 第五层' },
  ];

  const tree = replyTreeMod.buildReplyTree(comments, { postId, commentsPerPage: 10 });
  assert.equal(tree.nodes.get(2)?.parentFloor, 1);
  assert.equal(tree.nodes.get(3)?.parentFloor, 2);
  assert.equal(tree.nodes.get(4)?.parentFloor, null, 'ambiguous bare @Alice must stay root in conservative mode');
  assert.equal(tree.nodes.get(5)?.parentFloor, 4, 'unique bare @Charlie should link to #4');

  // Cross-page missing parent check (Scheme A)
  const cross = tree.nodes.get(85);
  assert.equal(cross?.parentFloor, 12);
  assert.equal(cross?.parentLoaded, false);
  assert.equal(cross?.missingParentPage, 2);
  assert.equal(tree.crossPageMissingCount, 1);

  // Visual depth clamping <= 3
  assert.equal(tree.nodes.get(87)?.depth, 4);
  assert.equal(tree.nodes.get(87)?.visualDepth, 3);

  // Descendant count aggregation (#1 -> #2 -> #3 -> #86 -> #87 = 4 descendants)
  assert.equal(tree.nodes.get(1)?.descendantCount, 4);

  // Flattening collapses deep sub-branch (#3 at depth 2) until expanded
  const collapsedRows = replyTreeMod.flattenReplyTree(tree);
  assert.ok(collapsedRows.some((r) => r.kind === 'collapsed' && r.parentFloor === 3));

  const expandedRows = replyTreeMod.flattenReplyTree(tree, { expandedParents: new Set([3, 86]) });
  assert.ok(expandedRows.some((r) => r.kind === 'comment' && r.floorIndex === 87));
});

test('reply-composer preserves active edit session when quoting or replying to other floors', () => {
  const postId = 54321;

  // 1. Enter edit mode for comment #5 (commentId=9005)
  let state = replyComposerMod.applyComposerTarget(
    { content: 'unsaved reply draft', editSession: null },
    {
      mode: 'edit',
      floorIndex: 5,
      commentId: 9005,
      authorName: 'Me',
      initialMarkdown: '我原来写的评论内容',
    },
    postId,
    10
  );
  assert.equal(state.editSession?.commentId, 9005);
  assert.equal(state.editSession?.floorIndex, 5);
  assert.equal(state.content, '我原来写的评论内容');
  assert.equal(state.insertedIntoEditLabel, null);

  // 2. While editing #5, click Quote on #2 -> MUST stay editing #5 (commentId=9005) and insert quote
  state = replyComposerMod.applyComposerTarget(
    { content: state.content, editSession: state.editSession },
    {
      mode: 'quote',
      floorIndex: 2,
      commentId: 9002,
      authorName: 'Alice',
      snippet: '二楼原文',
    },
    postId,
    10
  );
  assert.equal(state.editSession?.commentId, 9005, 'editSession.commentId must be preserved on quote');
  assert.equal(state.editSession?.floorIndex, 5);
  assert.ok(state.content.includes('> @Alice [#2](https://www.nodeseek.com/post-54321-1#2)'));
  assert.ok(state.content.includes('我原来写的评论内容'));
  assert.ok(state.insertedIntoEditLabel?.includes('#2'));

  // 3. While still editing #5, click Reply on #3 -> MUST still keep editSession #5 and insert @Bob #3
  state = replyComposerMod.applyComposerTarget(
    { content: state.content, editSession: state.editSession },
    {
      mode: 'reply',
      floorIndex: 3,
      commentId: 9003,
      authorName: 'Bob',
    },
    postId,
    10
  );
  assert.equal(state.editSession?.commentId, 9005, 'editSession.commentId must be preserved on reply');
  assert.ok(state.content.startsWith('@Bob #3 '));

  // 4. Multi-quote in edit mode (already starts with quote or after reply) and normal reply mode
  const multiQuote = replyComposerMod.applyComposerTarget(
    {
      content: '> @Alice [#2](https://www.nodeseek.com/post-54321-1#2)\n> 原文\n\n回复2楼',
      editSession: state.editSession,
    },
    {
      mode: 'quote',
      floorIndex: 14,
      commentId: 9014,
      authorName: 'Carol',
      snippet: '第二页评论',
    },
    postId,
    10
  );
  assert.equal(multiQuote.editSession?.commentId, 9005);
  assert.ok(multiQuote.content.includes('post-54321-2#14'), 'page number should reflect floor #14 on page 2');

  // 5. Normal reply mode (editSession=null) stays null on quote/reply
  const normal = replyComposerMod.applyComposerTarget(
    { content: '', editSession: null },
    { mode: 'quote', floorIndex: 0, commentId: 9000, authorName: 'OP', snippet: '主帖' },
    postId,
    10
  );
  assert.equal(normal.editSession, null);
  assert.ok(normal.content.includes('post-54321-1#0'));
});

test('post-pagination sparse window skips intermediate pages cleanly on last-page & notification jumps', () => {
  // Normal page 1 of 50
  assert.equal(paginationMod.getNextUnloadedPage([1], 50), 2);
  assert.equal(paginationMod.getPrevUnloadedPage([1], 50), null);
  assert.equal(paginationMod.getCommentPageGap([1], 50), null);

  // Jumped straight to last page [1, 50] of 50:
  // Downward pagination MUST be null (never auto-load skipped pages 2..49!)
  assert.equal(paginationMod.getNextUnloadedPage([1, 50], 50), null);
  assert.equal(paginationMod.getPrevUnloadedPage([1, 50], 50), 49);
  assert.deepEqual(paginationMod.getCommentPageGap([1, 50], 50), {
    fromPage: 2,
    toPage: 49,
    count: 48,
    nextUpPage: 49,
  });

  // Loading one earlier page -> [1, 49, 50]
  assert.equal(paginationMod.getNextUnloadedPage([1, 49, 50], 50), null);
  assert.equal(paginationMod.getPrevUnloadedPage([1, 49, 50], 50), 48);
  assert.deepEqual(paginationMod.getCommentPageGap([1, 49, 50], 50), {
    fromPage: 2,
    toPage: 48,
    count: 47,
    nextUpPage: 48,
  });

  // Notification jump to page 25 of 50 -> [1, 25]
  assert.equal(paginationMod.getNextUnloadedPage([1, 25], 50), 26);
  assert.equal(paginationMod.getPrevUnloadedPage([1, 25], 50), 24);
  assert.deepEqual(paginationMod.getCommentPageGap([1, 25], 50), {
    fromPage: 2,
    toPage: 24,
    count: 23,
    nextUpPage: 24,
  });

  // Floor boundary check for inline gap placement
  const gap = paginationMod.getCommentPageGap([1, 50], 50);
  assert.equal(paginationMod.isFloorAfterGap(10, gap, 10), false);
  assert.equal(paginationMod.isFloorAfterGap(490, gap, 10), false);
  assert.equal(paginationMod.isFloorAfterGap(491, gap, 10), true);
});

test('ruling helpers format moderation actions, partition exact user matches & build floor links', () => {
  const actions = rulingMod.formatRulingAction(
    JSON.stringify({
      coin: { reason: '灌水刷屏', coin_diff: -5 },
      suspend: { status: true, value: 3 },
      postSummary: { locked: true, category: 'trade' },
    }),
    [{ key: 'trade', cn_text: '交易' }]
  );
  assert.deepEqual(actions, ['因「灌水刷屏」被 -5 鸡腿', '移动至「交易」版块', '锁定帖子', '禁言 3 天']);

  // 管理记录 modal calls formatRulingAction without a category list — still Chinese.
  assert.deepEqual(
    rulingMod.formatRulingAction(JSON.stringify({ postSummary: { category: 'trade' } })),
    ['移动至「交易」版块']
  );
  assert.deepEqual(
    rulingMod.formatRulingAction(JSON.stringify({ postSummary: { category: 'photo-share', locked: false } })),
    ['移动至「贴图」版块', '解锁帖子']
  );
  assert.deepEqual(
    rulingMod.formatRulingAction(JSON.stringify({ postSummary: { category: 'life' } }), [
      { key: 'trade', cn_text: '交易' },
    ]),
    ['移动至「生活」版块']
  );
  assert.deepEqual(
    rulingMod.formatRulingAction(JSON.stringify({ postSummary: { category: 'trade' } }), [
      { key: 'trade', cn_text: '闲置交易' },
    ]),
    ['移动至「闲置交易」版块']
  );
  assert.equal(rulingMod.isWarningRulingLine(actions[0]), true);
  assert.equal(rulingMod.isWarningRulingLine(actions[1]), false);
  assert.equal(rulingMod.isWarningRulingLine(actions[2]), true);
  assert.equal(rulingMod.isWarningRulingLine(actions[3]), true);

  const items = [
    { id: 1, target_member_id: 42, target_member_name: 'Alice', post_id: 900, floor_index: 0, request: '{}', admin_member_id: 1, admin_member_name: 'Admin', comment_id: 0, created_at: '' },
    { id: 2, target_member_id: 99, target_member_name: 'Alice2', post_id: 901, floor_index: 15, request: '{}', admin_member_id: 1, admin_member_name: 'Admin', comment_id: 1, created_at: '' },
    { id: 3, target_member_id: 42, target_member_name: 'AliceOld', post_id: 902, floor_index: 25, request: '{}', admin_member_id: 1, admin_member_name: 'Admin', comment_id: 2, created_at: '' },
  ];
  const part = rulingMod.partitionUserRulings(items, { uid: 42, name: 'alice' });
  assert.deepEqual(part.exact.map((x) => x.id), [1, 3]);
  assert.deepEqual(part.related.map((x) => x.id), [2]);

  assert.equal(rulingMod.buildRulingPostHref({ post_id: 900, floor_index: 0 }), '/post-900-1');
  assert.equal(rulingMod.buildRulingPostHref({ post_id: 901, floor_index: 15 }), '/post-901-2#15');

  // Non-admin search-block detection, deduplicated merge & local query matching
  assert.equal(rulingMod.isSearchNotAllowedMessage('not allowed to search'), true);
  assert.equal(rulingMod.isSearchNotAllowedMessage('Forbidden: Not Allowed To Search'), true);
  assert.equal(rulingMod.isSearchNotAllowedMessage('请先登录'), false);

  const merged = rulingMod.mergeRulingItems(
    [items[0], items[1]],
    [items[1], items[2]]
  );
  assert.deepEqual(merged.map((x) => x.id), [3, 2, 1]);
  assert.equal(rulingMod.matchesRulingQuery(items[1], 'alice2'), true);
  assert.equal(rulingMod.matchesRulingQuery(items[1], '#2'), true);
  assert.equal(rulingMod.matchesRulingQuery(items[1], 'nobody'), false);
});




