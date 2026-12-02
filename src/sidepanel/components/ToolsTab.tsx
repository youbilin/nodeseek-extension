import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  DEFAULT_QUICK_REPLY_SNIPPETS,
  validateHighlightPattern,
  type ExtEnhancements,
  type KeywordWatchRule,
  type QuickReplySnippet,
} from '../../shared/ext-enhancements';
import type {
  FetchExchangeRatesResponse,
  RadarPollNowResponse,
} from '../../shared/protocol';
import {
  RADAR_CATEGORY_OPTIONS,
  RADAR_HITS_KEY,
  type RadarHitRecord,
} from '../../shared/radar-parser';
import {
  BILLING_CYCLES,
  calculateResidualValue,
  DEFAULT_EXCHANGE_RATES,
  EXCHANGE_RATES_CACHE_KEY,
  type BillingCycleId,
  type CachedExchangeRates,
  type CurrencyCode,
} from '../../shared/trade-calc';
import { SectionCard, SegmentedControl, SliderRow, ToggleRow } from './UiControls';

function defaultExpiryDate(): string {
  const d = new Date(Date.now() + 180 * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ToolsTab({
  enhancements,
  onUpdateEnhancements,
  onNotify,
}: {
  enhancements: ExtEnhancements;
  onUpdateEnhancements: (patch: Partial<ExtEnhancements>) => void;
  onNotify: (msg: string, kind?: 'info' | 'success' | 'warn') => void;
}) {
  /* ── 1. VPS Residual Value Calculator State ─────────────────────────────── */
  const [calcMode, setCalcMode] = useState<'forward' | 'reverse'>('forward');
  const [priceStr, setPriceStr] = useState('49.9');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [rateTable, setRateTable] = useState<Record<CurrencyCode, number>>(DEFAULT_EXCHANGE_RATES);
  const [rateStr, setRateStr] = useState(String(DEFAULT_EXCHANGE_RATES.USD));
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState<number | null>(null);
  const [fetchingRates, setFetchingRates] = useState(false);
  const [cycle, setCycle] = useState<BillingCycleId>('annual');
  const [expiryDate, setExpiryDate] = useState(defaultExpiryDate);
  const [premiumStr, setPremiumStr] = useState('0');
  const [askingStr, setAskingStr] = useState('220');

  useEffect(() => {
    void chrome.storage.local.get(EXCHANGE_RATES_CACHE_KEY).then((res) => {
      const cached = res[EXCHANGE_RATES_CACHE_KEY] as CachedExchangeRates | undefined;
      if (cached?.rates && typeof cached.rates.USD === 'number') {
        const merged = { ...DEFAULT_EXCHANGE_RATES, ...cached.rates };
        setRateTable(merged);
        setRateStr(String(merged[currency]));
        if (cached.fetchedAt) setRatesUpdatedAt(cached.fetchedAt);
      }
    });
  }, []);

  const calcResult = useMemo(
    () =>
      calculateResidualValue({
        renewalPrice: parseFloat(priceStr),
        currency,
        exchangeRate: parseFloat(rateStr),
        cycle,
        expiryDate,
        mode: calcMode,
        premiumCny: parseFloat(premiumStr) || 0,
        askingPriceCny: parseFloat(askingStr),
      }),
    [priceStr, currency, rateStr, cycle, expiryDate, calcMode, premiumStr, askingStr]
  );

  const handleCurrencyChange = (next: CurrencyCode) => {
    setCurrency(next);
    setRateStr(String(rateTable[next]));
  };

  const handleRefreshExchangeRates = async () => {
    if (fetchingRates) return;
    setFetchingRates(true);
    try {
      const originPattern = 'https://open.er-api.com/*';
      const hasPerm = await chrome.permissions.contains({ origins: [originPattern] });
      if (!hasPerm) {
        const granted = await chrome.permissions.request({ origins: [originPattern] });
        if (!granted) {
          onNotify('未授予汇率接口访问权限，继续使用内置参考汇率', 'info');
          return;
        }
      }
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_FETCH_EXCHANGE_RATES',
      })) as FetchExchangeRatesResponse | undefined;
      if (res?.ok && res.rates) {
        const merged = {
          ...DEFAULT_EXCHANGE_RATES,
          ...(res.rates as Partial<Record<CurrencyCode, number>>),
        };
        setRateTable(merged);
        setRateStr(String(merged[currency]));
        if (res.fetchedAt) setRatesUpdatedAt(res.fetchedAt);
        onNotify(res.message, 'success');
      } else {
        onNotify(res?.message || '获取实时汇率失败', 'warn');
      }
    } finally {
      setFetchingRates(false);
    }
  };

  const copyMarkdownSummary = async () => {
    if (!calcResult.ok || !calcResult.markdownSummary) return;
    try {
      await navigator.clipboard.writeText(calcResult.markdownSummary);
      onNotify('已复制剩余价值 Markdown 说明', 'success');
    } catch {
      onNotify('复制失败，请检查剪贴板权限', 'warn');
    }
  };

  /* ── 2. Keyword Radar Watchlist State ───────────────────────────────────── */
  const [watchInput, setWatchInput] = useState('');
  const [watchCategory, setWatchCategory] = useState('all');
  const [watchExclude, setWatchExclude] = useState('');
  const [watchRegex, setWatchRegex] = useState(false);
  const [watchError, setWatchError] = useState('');
  const [pollingRadar, setPollingRadar] = useState(false);
  const [radarHits, setRadarHits] = useState<RadarHitRecord[]>([]);

  useEffect(() => {
    const loadHits = () => {
      void chrome.storage.local.get(RADAR_HITS_KEY).then((res) => {
        const arr = Array.isArray(res[RADAR_HITS_KEY])
          ? (res[RADAR_HITS_KEY] as RadarHitRecord[])
          : [];
        setRadarHits(arr);
      });
    };
    loadHits();
    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === 'local' && changes[RADAR_HITS_KEY]) loadHits();
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  const addWatchRule = () => {
    const pattern = watchInput.trim();
    if (!pattern) return;
    const err = validateHighlightPattern(pattern, watchRegex);
    if (err) {
      setWatchError(err);
      return;
    }
    setWatchError('');
    const excludePattern = watchExclude.trim();
    const rule: KeywordWatchRule = {
      id: `kwm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pattern,
      isRegex: watchRegex,
      category: watchCategory,
      ...(excludePattern ? { excludePattern } : {}),
      enabled: true,
    };
    onUpdateEnhancements({
      keywordWatchlist: [...enhancements.keywordWatchlist, rule],
    });
    setWatchInput('');
    setWatchExclude('');
    onNotify(`已添加监控词「${pattern}」`, 'success');
  };

  const toggleWatchRule = (id: string) => {
    onUpdateEnhancements({
      keywordWatchlist: enhancements.keywordWatchlist.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    });
  };

  const removeWatchRule = (id: string) => {
    onUpdateEnhancements({
      keywordWatchlist: enhancements.keywordWatchlist.filter((r) => r.id !== id),
    });
  };

  const handlePollRadarNow = async () => {
    if (pollingRadar) return;
    setPollingRadar(true);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_RADAR_POLL_NOW',
      })) as RadarPollNowResponse | undefined;
      if (!res) {
        onNotify('后台服务无响应，请重试', 'warn');
      } else {
        onNotify(res.message || '检测完成', res.ok ? 'success' : 'warn');
      }
    } finally {
      setPollingRadar(false);
    }
  };

  const clearRadarHits = async () => {
    await chrome.storage.local.set({ [RADAR_HITS_KEY]: [] });
    setRadarHits([]);
    onNotify('已清空监控命中记录', 'info');
  };

  /* ── 3. Quick Reply Snippets State ──────────────────────────────────────── */
  const [qrLabel, setQrLabel] = useState('');
  const [qrShortcut, setQrShortcut] = useState('');
  const [qrContent, setQrContent] = useState('');

  const addQuickReply = () => {
    const content = qrContent.trim();
    if (!content) return;
    const label = (qrLabel.trim() || content.slice(0, 8)).slice(0, 16);
    const shortcut = qrShortcut.trim().replace(/^\/+/, '').replace(/\s+/g, '').slice(0, 12).toLowerCase();
    const item: QuickReplySnippet = {
      id: `qr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      content: content.slice(0, 300),
      ...(shortcut ? { shortcut } : {}),
    };
    onUpdateEnhancements({
      quickReplyEnabled: true,
      quickReplySnippets: [...enhancements.quickReplySnippets, item],
    });
    setQrLabel('');
    setQrShortcut('');
    setQrContent('');
    onNotify(`已添加快捷短语「${label}」`, 'success');
  };

  const removeQuickReply = (id: string) => {
    onUpdateEnhancements({
      quickReplySnippets: enhancements.quickReplySnippets.filter((s) => s.id !== id),
    });
  };

  const restoreDefaultSnippets = () => {
    onUpdateEnhancements({
      quickReplySnippets: [...DEFAULT_QUICK_REPLY_SNIPPETS],
    });
    onNotify('已恢复默认快捷回复短语', 'success');
  };

  const catLabelOf = (id?: string) =>
    RADAR_CATEGORY_OPTIONS.find((c) => c.id === (id || 'all'))?.label || id || '全站';

  return (
    <div class="sp-stack">
      {/* 1. VPS Residual Value Calculator */}
      <SectionCard
        title="VPS 剩余价值计算器"
        subtitle="支持正向核算与已知售价反算溢价率，一键复制 Markdown 交易说明"
        action={
          <button
            type="button"
            class="sp-link-sm"
            disabled={fetchingRates}
            onClick={() => void handleRefreshExchangeRates()}
            title={
              ratesUpdatedAt
                ? `上次刷新：${new Date(ratesUpdatedAt).toLocaleDateString('zh-CN')}`
                : '按需获取今日参考汇率'
            }
          >
            {fetchingRates ? '刷新中…' : '刷新参考汇率'}
          </button>
        }
      >
        <SegmentedControl
          value={calcMode}
          options={[
            { id: 'forward', label: '正向算建议价' },
            { id: 'reverse', label: '已知售价反算溢价' },
          ]}
          onChange={setCalcMode}
        />

        <div class="sp-calc-grid">
          <label class="sp-input-group">
            <span>续费价格</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={priceStr}
              onInput={(e) => setPriceStr((e.target as HTMLInputElement).value)}
            />
          </label>
          <label class="sp-input-group">
            <span>币种</span>
            <select
              class="sp-select"
              value={currency}
              onChange={(e) =>
                handleCurrencyChange((e.target as HTMLSelectElement).value as CurrencyCode)
              }
            >
              {(Object.keys(DEFAULT_EXCHANGE_RATES) as CurrencyCode[]).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label class="sp-input-group">
            <span>汇率 (→CNY)</span>
            <input
              type="number"
              min="0.001"
              step="0.01"
              disabled={currency === 'CNY'}
              value={currency === 'CNY' ? '1' : rateStr}
              onInput={(e) => setRateStr((e.target as HTMLInputElement).value)}
            />
          </label>
          <label class="sp-input-group">
            <span>计费周期</span>
            <select
              class="sp-select"
              value={cycle}
              onChange={(e) =>
                setCycle((e.target as HTMLSelectElement).value as BillingCycleId)
              }
            >
              {BILLING_CYCLES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label class="sp-input-group">
            <span>到期日期</span>
            <input
              type="date"
              value={expiryDate}
              onInput={(e) => setExpiryDate((e.target as HTMLInputElement).value)}
            />
          </label>
          {calcMode === 'forward' ? (
            <label class="sp-input-group">
              <span>溢价 / 折价 (¥)</span>
              <input
                type="number"
                step="1"
                placeholder="0（负数为折价）"
                value={premiumStr}
                onInput={(e) => setPremiumStr((e.target as HTMLInputElement).value)}
              />
            </label>
          ) : (
            <label class="sp-input-group">
              <span>卖家报价 (¥)</span>
              <input
                type="number"
                min="0"
                step="1"
                placeholder="输入对方报价"
                value={askingStr}
                onInput={(e) => setAskingStr((e.target as HTMLInputElement).value)}
              />
            </label>
          )}
        </div>

        {calcResult.ok ? (
          <div class="sp-calc-result">
            <div class="sp-calc-kpis">
              <div>
                <div class="sp-calc-kpi-label">剩余天数</div>
                <div class="sp-calc-kpi-val">{calcResult.remainingDays} 天</div>
              </div>
              <div>
                <div class="sp-calc-kpi-label">剩余价值</div>
                <div class="sp-calc-kpi-val is-accent">¥{calcResult.residualValueCny.toFixed(2)}</div>
              </div>
              {calcMode === 'forward' ? (
                <div>
                  <div class="sp-calc-kpi-label">建议总价</div>
                  <div class="sp-calc-kpi-val is-ok">¥{calcResult.suggestedTotalCny.toFixed(2)}</div>
                </div>
              ) : (
                <div>
                  <div class="sp-calc-kpi-label">
                    {calcResult.premiumCny >= 0 ? '溢价' : '折价'} ({calcResult.premiumRatePct > 0 ? '+' : ''}
                    {calcResult.premiumRatePct}%)
                  </div>
                  <div class={`sp-calc-kpi-val ${calcResult.premiumCny <= 0 ? 'is-ok' : ''}`}>
                    {calcResult.premiumCny >= 0 ? '+' : ''}¥{calcResult.premiumCny.toFixed(2)}
                  </div>
                </div>
              )}
            </div>
            <div class="sp-calc-foot">
              <span class="sp-muted-copy">
                原价 ¥{calcResult.dailyCostCny.toFixed(2)}/天
                {calcResult.remainingDays > 0
                  ? ` · 到手 ¥${calcResult.effectiveDailyCostCny.toFixed(2)}/天`
                  : ''}
              </span>
              <button
                type="button"
                class="sp-btn-primary-sm"
                onClick={() => void copyMarkdownSummary()}
              >
                复制 Markdown
              </button>
            </div>
          </div>
        ) : (
          <div class="sp-inline-error">{calcResult.error}</div>
        )}
      </SectionCard>

      {/* 2. Keyword Radar & Desktop Notifications */}
      <SectionCard
        title={`关键词监控雷达（${enhancements.keywordWatchlist.length} 条）`}
        subtitle="支持按版块与排除词精准监控官方 RSS 新帖，命中即弹桌面通知"
      >
        <ToggleRow
          label="开启后台新帖关键词监控与桌面通知"
          hint="默认关闭；仅访问官方 rss.xml，最小间隔 3 分钟"
          checked={enhancements.keywordRadarEnabled}
          onChange={(v) => onUpdateEnhancements({ keywordRadarEnabled: v })}
        />
        {enhancements.keywordRadarEnabled && (
          <SliderRow
            label="监控轮询间隔"
            value={enhancements.keywordRadarMinutes}
            min={3}
            max={60}
            step={1}
            unit=" 分钟"
            onChange={(v) => onUpdateEnhancements({ keywordRadarMinutes: v })}
          />
        )}
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="关注词（如 DMIT、搬瓦工、抽奖）..."
            value={watchInput}
            onInput={(e) => {
              const v = (e.target as HTMLInputElement).value;
              setWatchInput(v);
              setWatchError(validateHighlightPattern(v, watchRegex));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addWatchRule();
            }}
          />
          <button
            type="button"
            class="sp-btn-primary-sm"
            disabled={Boolean(watchError)}
            onClick={addWatchRule}
          >
            监控
          </button>
        </div>
        <div class="sp-input-row">
          <select
            class="sp-select"
            style={{ maxWidth: '108px' }}
            value={watchCategory}
            onChange={(e) => setWatchCategory((e.target as HTMLSelectElement).value)}
          >
            {RADAR_CATEGORY_OPTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="可选排除词（如：已出|已收|求购）"
            value={watchExclude}
            onInput={(e) => setWatchExclude((e.target as HTMLInputElement).value)}
          />
        </div>
        {watchError && <div class="sp-inline-error">{watchError}</div>}
        <div class="sp-inline-controls">
          <label class="sp-check-inline">
            <input
              type="checkbox"
              checked={watchRegex}
              onChange={(e) => {
                const c = (e.target as HTMLInputElement).checked;
                setWatchRegex(c);
                setWatchError(validateHighlightPattern(watchInput, c));
              }}
            />
            <span>正则模式</span>
          </label>
          <button
            type="button"
            class="sp-link-sm"
            disabled={pollingRadar || enhancements.keywordWatchlist.length === 0}
            onClick={() => void handlePollRadarNow()}
          >
            {pollingRadar ? '正在扫描新帖…' : '立即扫描一次'}
          </button>
        </div>

        {enhancements.keywordWatchlist.length > 0 && (
          <div class="sp-rule-list">
            {enhancements.keywordWatchlist.map((r) => (
              <div key={r.id} class={`sp-rule-item ${r.enabled ? '' : 'is-disabled'}`}>
                <button
                  type="button"
                  class="sp-rule-main"
                  onClick={() => toggleWatchRule(r.id)}
                  title="点击启用/暂停此监控词"
                >
                  <span class="sp-rule-text">{r.pattern}</span>
                  <span class="sp-rule-meta">
                    {catLabelOf(r.category)}
                    {r.isRegex ? ' · RegEx' : ''}
                    {r.excludePattern ? ` · 排除:${r.excludePattern}` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  class="sp-icon-del"
                  onClick={() => removeWatchRule(r.id)}
                  title="删除监控词"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {radarHits.length > 0 && (
          <div class="sp-radar-hits">
            <div class="sp-radar-hits-head">
              <span>最近命中（{radarHits.length}）</span>
              <button type="button" class="sp-link-sm" onClick={() => void clearRadarHits()}>
                清空记录
              </button>
            </div>
            <div class="sp-rule-list">
              {radarHits.slice(0, 8).map((h) => (
                <button
                  key={`${h.postId}-${h.foundAt}`}
                  type="button"
                  class="sp-radar-hit-row"
                  onClick={() => void chrome.tabs.create({ url: h.url })}
                >
                  <span class="sp-radar-hit-title">{h.title}</span>
                  <span class="sp-rule-meta">
                    命中「{h.matchedRule}」{h.category ? ` · ${catLabelOf(h.category)}` : ''} · #
                    {h.postId}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </SectionCard>

      {/* 3. Quick Reply Snippets */}
      <SectionCard
        title={`快捷回复短语（${enhancements.quickReplySnippets.length} 条）`}
        subtitle="支持点击短语条插入，或在输入框键入 /短码 + 空格/Tab 秒速展开"
        action={
          <button type="button" class="sp-link-sm" onClick={restoreDefaultSnippets}>
            恢复默认
          </button>
        }
      >
        <ToggleRow
          label="启用快捷回复短语条与 /斜杠展开"
          checked={enhancements.quickReplyEnabled}
          onChange={(v) => onUpdateEnhancements({ quickReplyEnabled: v })}
        />
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="按钮名（分母）"
            style={{ maxWidth: '96px' }}
            maxLength={16}
            value={qrLabel}
            onInput={(e) => setQrLabel((e.target as HTMLInputElement).value)}
          />
          <input
            type="text"
            placeholder="/短码 (fm)"
            style={{ maxWidth: '82px' }}
            maxLength={12}
            value={qrShortcut}
            onInput={(e) => setQrShortcut((e.target as HTMLInputElement).value)}
          />
          <input
            type="text"
            placeholder="完整回复内容..."
            maxLength={300}
            value={qrContent}
            onInput={(e) => setQrContent((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addQuickReply();
            }}
          />
          <button
            type="button"
            class="sp-btn-primary-sm"
            disabled={!qrContent.trim()}
            onClick={addQuickReply}
          >
            添加
          </button>
        </div>
        {enhancements.quickReplySnippets.length > 0 && (
          <div class="sp-rule-list">
            {enhancements.quickReplySnippets.map((s) => (
              <div key={s.id} class="sp-rule-item">
                <div class="sp-rule-main" style={{ cursor: 'default' }}>
                  <span class="sp-rule-text">
                    {s.label}
                    {s.shortcut && <span class="sp-note-pill is-info">/{s.shortcut}</span>}
                  </span>
                  <span class="sp-rule-meta">{s.content}</span>
                </div>
                <button
                  type="button"
                  class="sp-icon-del"
                  onClick={() => removeQuickReply(s.id)}
                  title="删除短语"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
