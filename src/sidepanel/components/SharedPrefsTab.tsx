import { useEffect, useRef, useState } from 'preact/hooks';
import type { KeywordFilterRule } from '@ns-shared/types/nodeseek';
import {
  HIGHLIGHT_COLORS,
  movePinnedDmUser,
  removeUserNote,
  togglePinnedDmUser,
  upsertUserNote,
  USER_NOTE_TONE_LIST,
  validateHighlightPattern,
  type ExtEnhancements,
  type HighlightColorId,
  type HighlightTarget,
  type KeywordHighlightRule,
  type UserNoteTone,
} from '../../shared/ext-enhancements';
import type { SharedProfile } from '../../shared/preferences-store';
import type { NodeImageFetchKeyResponse } from '../../shared/protocol';
import {
  SectionCard,
  SegmentedControl,
  SliderRow,
  ToggleRow,
} from './UiControls';

const HIGHLIGHT_SWATCH_MAP: Record<HighlightColorId, string> = {
  amber: '#f59e0b',
  sky: '#0ea5e9',
  rose: '#f43f5e',
  emerald: '#10b981',
  violet: '#8b5cf6',
};

const HIGHLIGHT_COLOR_ORDER: readonly HighlightColorId[] = [
  'amber',
  'sky',
  'rose',
  'emerald',
  'violet',
];

export function SharedPrefsTab({
  profile,
  enhancements,
  onUpdateProfile,
  onUpdateEnhancements,
  onResetProfile,
  onNotify,
}: {
  profile: SharedProfile;
  enhancements: ExtEnhancements;
  onUpdateProfile: (patch: Partial<SharedProfile>) => void;
  onUpdateEnhancements: (patch: Partial<ExtEnhancements>) => void;
  onResetProfile: () => void;
  onNotify: (msg: string, kind?: 'info' | 'success' | 'warn') => void;
}) {
  const [kwInput, setKwInput] = useState('');
  const [kwTarget, setKwTarget] = useState<KeywordFilterRule['target']>('both');
  const [kwRegex, setKwRegex] = useState(false);
  const [kwError, setKwError] = useState('');

  const [hlInput, setHlInput] = useState('');
  const [hlTarget, setHlTarget] = useState<HighlightTarget>('both');
  const [hlColor, setHlColor] = useState<HighlightColorId>('amber');
  const [hlRegex, setHlRegex] = useState(false);
  const [hlError, setHlError] = useState('');

  const [pinDmInput, setPinDmInput] = useState('');
  const [noteUserInput, setNoteUserInput] = useState('');
  const [noteTextInput, setNoteTextInput] = useState('');
  const [noteTone, setNoteTone] = useState<UserNoteTone>('good');
  const [noteSearch, setNoteSearch] = useState('');
  const [blockUserInput, setBlockUserInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState(profile.nodeImageApiKey);
  const [fetchingKey, setFetchingKey] = useState(false);
  const [nodeImageStatus, setNodeImageStatus] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const keyDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    setApiKeyDraft(profile.nodeImageApiKey);
  }, [profile.nodeImageApiKey]);

  useEffect(() => {
    return () => {
      if (keyDebounceRef.current !== null) {
        window.clearTimeout(keyDebounceRef.current);
      }
    };
  }, []);

  const commitApiKey = (val: string, immediate = false) => {
    if (keyDebounceRef.current !== null) {
      window.clearTimeout(keyDebounceRef.current);
      keyDebounceRef.current = null;
    }
    if (immediate) {
      if (val !== profile.nodeImageApiKey) {
        onUpdateProfile({ nodeImageApiKey: val });
      }
      return;
    }
    keyDebounceRef.current = window.setTimeout(() => {
      keyDebounceRef.current = null;
      onUpdateProfile({ nodeImageApiKey: val });
    }, 300);
  };

  const validateRegex = (pattern: string, isRegex: boolean): string => {
    if (!isRegex || !pattern.trim()) return '';
    try {
      new RegExp(pattern.trim(), 'i');
      return '';
    } catch (err) {
      return `正则语法错误：${err instanceof Error ? err.message : '无效表达式'}`;
    }
  };

  const addKeywordRule = () => {
    const pattern = kwInput.trim();
    if (!pattern) return;
    const err = validateRegex(pattern, kwRegex);
    if (err) {
      setKwError(err);
      return;
    }
    setKwError('');
    const rule: KeywordFilterRule = {
      id: `kw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pattern,
      isRegex: kwRegex,
      target: kwTarget,
      enabled: true,
    };
    onUpdateProfile({ keywordFilters: [...profile.keywordFilters, rule] });
    setKwInput('');
    onNotify('过滤规则已添加并实时生效', 'success');
  };

  const toggleKeywordRule = (id: string) => {
    onUpdateProfile({
      keywordFilters: profile.keywordFilters.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    });
  };

  const removeKeywordRule = (id: string) => {
    onUpdateProfile({
      keywordFilters: profile.keywordFilters.filter((r) => r.id !== id),
    });
  };

  const addBlockedUser = () => {
    const name = blockUserInput.trim();
    if (!name) return;
    if (profile.blockedUsersLocal.some((u) => u.toLowerCase() === name.toLowerCase())) {
      setBlockUserInput('');
      return;
    }
    onUpdateProfile({ blockedUsersLocal: [...profile.blockedUsersLocal, name] });
    setBlockUserInput('');
    onNotify(`已本地屏蔽用户 ${name}`, 'success');
  };

  const removeBlockedUser = (name: string) => {
    onUpdateProfile({
      blockedUsersLocal: profile.blockedUsersLocal.filter((u) => u !== name),
    });
  };

  const addHighlightRule = () => {
    const pattern = hlInput.trim();
    if (!pattern) return;
    const err = validateHighlightPattern(pattern, hlRegex);
    if (err) {
      setHlError(err);
      return;
    }
    setHlError('');
    const rule: KeywordHighlightRule = {
      id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pattern,
      isRegex: hlRegex,
      target: hlTarget,
      color: hlColor,
      enabled: true,
    };
    onUpdateEnhancements({
      keywordHighlightsEnabled: true,
      keywordHighlights: [...enhancements.keywordHighlights, rule],
    });
    setHlInput('');
    onNotify('高亮关键词已添加并实时生效', 'success');
  };

  const toggleHighlightRule = (id: string) => {
    onUpdateEnhancements({
      keywordHighlights: enhancements.keywordHighlights.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    });
  };

  const cycleHighlightColor = (id: string) => {
    onUpdateEnhancements({
      keywordHighlights: enhancements.keywordHighlights.map((r) => {
        if (r.id !== id) return r;
        const idx = HIGHLIGHT_COLOR_ORDER.indexOf(r.color);
        const nextColor = HIGHLIGHT_COLOR_ORDER[(idx + 1) % HIGHLIGHT_COLOR_ORDER.length];
        return { ...r, color: nextColor };
      }),
    });
  };

  const removeHighlightRule = (id: string) => {
    onUpdateEnhancements({
      keywordHighlights: enhancements.keywordHighlights.filter((r) => r.id !== id),
    });
  };

  const addPinnedDmByName = () => {
    const name = pinDmInput.trim();
    if (!name) return;
    const { next, pinned } = togglePinnedDmUser(enhancements.pinnedDmUsers, { name });
    if (!pinned) {
      setPinDmInput('');
      onNotify(`「${name}」已在置顶列表中`, 'info');
      return;
    }
    onUpdateEnhancements({ dmPinEnabled: true, pinnedDmUsers: next });
    setPinDmInput('');
    onNotify(`已置顶私信联系人 ${name}`, 'success');
  };

  const removePinnedDm = (index: number) => {
    onUpdateEnhancements({
      pinnedDmUsers: enhancements.pinnedDmUsers.filter((_, i) => i !== index),
    });
  };

  const movePinnedDm = (index: number, dir: -1 | 1) => {
    onUpdateEnhancements({
      pinnedDmUsers: movePinnedDmUser(enhancements.pinnedDmUsers, index, dir),
    });
  };

  const addUserNote = () => {
    const name = noteUserInput.trim();
    const note = noteTextInput.trim();
    if (!name || !note) return;
    onUpdateEnhancements({
      userNotesEnabled: true,
      userNotes: upsertUserNote(enhancements.userNotes, { name, note, tone: noteTone }),
    });
    setNoteUserInput('');
    setNoteTextInput('');
    onNotify(`已保存「${name}」的用户备注`, 'success');
  };

  const deleteUserNote = (name: string, uid?: number) => {
    onUpdateEnhancements({
      userNotes: removeUserNote(enhancements.userNotes, { name, uid }),
    });
  };

  const handleFetchNodeImageKey = async () => {
    if (fetchingKey) return;
    setFetchingKey(true);
    setNodeImageStatus(null);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'NS_EXT_NODEIMAGE_FETCH_KEY',
      })) as NodeImageFetchKeyResponse | undefined;
      if (!res) {
        setNodeImageStatus({ tone: 'err', text: '扩展后台无响应，请重试' });
        return;
      }
      if (res.ok && res.apiKey) {
        setApiKeyDraft(res.apiKey);
        onUpdateProfile({ nodeImageApiKey: res.apiKey });
        setNodeImageStatus({
          tone: 'ok',
          text: `${res.message}（尾号 …${res.apiKey.slice(-6)}），已同步至全部页面`,
        });
        onNotify('NodeImage API Key 获取成功', 'success');
      } else {
        setNodeImageStatus({ tone: 'err', text: res.message });
      }
    } catch (err) {
      setNodeImageStatus({
        tone: 'err',
        text: `获取失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setFetchingKey(false);
    }
  };

  return (
    <div class="sp-stack">
      <SectionCard
        title="内容净化与过滤"
        subtitle="配置一次，0ms 实时热同步至全部主题与已打开的 NodeSeek 页面"
      >
        <ToggleRow
          label="屏蔽原站横幅与推广广告位"
          checked={profile.adBlockEnabled}
          onChange={(v) => onUpdateProfile({ adBlockEnabled: v })}
        />
        <ToggleRow
          label="「全部」列表隐藏推广版块帖子"
          checked={profile.hidePromotionInAll}
          onChange={(v) => onUpdateProfile({ hidePromotionInAll: v })}
        />
        <ToggleRow
          label="自动隐藏已出 / 已收交易帖"
          checked={profile.hideSoldPosts}
          onChange={(v) => onUpdateProfile({ hideSoldPosts: v })}
        />
        <ToggleRow
          label="信息流隐藏已读帖子"
          checked={profile.hideReadPosts}
          onChange={(v) => onUpdateProfile({ hideReadPosts: v })}
        />
      </SectionCard>

      <SectionCard
        title={`关键词高亮（${enhancements.keywordHighlights.length} 条）`}
        subtitle="零侵入高亮匹配关键词（支持 5 色与正则），覆盖帖子标题与楼层正文"
        action={
          <button
            type="button"
            class={`sp-switch ${enhancements.keywordHighlightsEnabled ? 'is-on' : ''}`}
            role="switch"
            aria-checked={enhancements.keywordHighlightsEnabled}
            title={enhancements.keywordHighlightsEnabled ? '暂停关键词高亮' : '开启关键词高亮'}
            onClick={() =>
              onUpdateEnhancements({
                keywordHighlightsEnabled: !enhancements.keywordHighlightsEnabled,
              })
            }
          >
            <span class="sp-switch-thumb" />
          </button>
        }
      >
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="输入高亮关键词或正则（如 VPS、抽奖、CN2）..."
            value={hlInput}
            onInput={(e) => {
              const val = (e.target as HTMLInputElement).value;
              setHlInput(val);
              setHlError(validateHighlightPattern(val, hlRegex));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addHighlightRule();
            }}
          />
          <button
            type="button"
            class="sp-btn-primary-sm"
            disabled={Boolean(hlError)}
            onClick={addHighlightRule}
          >
            高亮
          </button>
        </div>
        {hlError && <div class="sp-inline-error">{hlError}</div>}
        <div class="sp-inline-controls">
          <select
            class="sp-select"
            value={hlTarget}
            onChange={(e) =>
              setHlTarget((e.target as HTMLSelectElement).value as HighlightTarget)
            }
          >
            <option value="both">标题 + 正文</option>
            <option value="title">仅帖子标题</option>
            <option value="content">仅楼层正文</option>
          </select>
          <div class="sp-color-dots" role="radiogroup" aria-label="高亮颜色">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                class={`sp-color-dot ${hlColor === c.id ? 'is-active' : ''}`}
                style={{ background: c.swatch }}
                title={c.label}
                aria-label={c.label}
                aria-checked={hlColor === c.id}
                role="radio"
                onClick={() => setHlColor(c.id)}
              />
            ))}
          </div>
          <label class="sp-check-inline">
            <input
              type="checkbox"
              checked={hlRegex}
              onChange={(e) => {
                const checked = (e.target as HTMLInputElement).checked;
                setHlRegex(checked);
                setHlError(validateHighlightPattern(hlInput, checked));
              }}
            />
            <span>正则</span>
          </label>
        </div>
        {enhancements.keywordHighlights.length > 0 && (
          <div class="sp-rule-list">
            {enhancements.keywordHighlights.map((r) => (
              <div key={r.id} class={`sp-rule-item ${r.enabled ? '' : 'is-disabled'}`}>
                <button
                  type="button"
                  class="sp-color-dot-sm"
                  style={{ background: HIGHLIGHT_SWATCH_MAP[r.color] }}
                  onClick={() => cycleHighlightColor(r.id)}
                  title="点击切换高亮颜色"
                  aria-label="切换高亮颜色"
                />
                <button
                  type="button"
                  class="sp-rule-main"
                  onClick={() => toggleHighlightRule(r.id)}
                  title="点击启用/暂停此高亮规则"
                >
                  <span class="sp-rule-text">{r.pattern}</span>
                  <span class="sp-rule-meta">
                    {r.isRegex ? 'RegEx' : '文本'} ·{' '}
                    {r.target === 'both'
                      ? '标题+正文'
                      : r.target === 'title'
                        ? '仅标题'
                        : '仅正文'}
                  </span>
                </button>
                <button
                  type="button"
                  class="sp-icon-del"
                  onClick={() => removeHighlightRule(r.id)}
                  title="删除规则"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        <ToggleRow
          label="显示高亮命中导航与「仅看高亮」筛选条"
          hint="列表或帖内命中关键词时在右下角显示快速跳转与一键筛选悬浮条"
          checked={enhancements.keywordHighlightNavEnabled}
          onChange={(v) => onUpdateEnhancements({ keywordHighlightNavEnabled: v })}
        />
      </SectionCard>

      <SectionCard
        title="页面交互增强"
        subtitle="全 4 套主题与原版增强模式通用，0ms 实时生效（选中文本右键也可快捷添加）"
      >
        <ToggleRow
          label="用户主页在等级旁连体显示加入天数"
          hint="将注册天数紧贴 Lv 等级徽章连着展示，悬停可看精确注册日期"
          checked={enhancements.showProfileJoinDays}
          onChange={(v) => onUpdateEnhancements({ showProfileJoinDays: v })}
        />
        <ToggleRow
          label="低龄新号交易安全预警"
          hint="对注册天数低于阈值的账号显示柔和提醒徽章（复用注册天数缓存）"
          checked={enhancements.newAccountWarnEnabled}
          onChange={(v) => onUpdateEnhancements({ newAccountWarnEnabled: v })}
        />
        {enhancements.newAccountWarnEnabled && (
          <SliderRow
            label="新号预警天数阈值"
            value={enhancements.newAccountWarnDays}
            min={7}
            max={180}
            step={1}
            unit=" 天"
            onChange={(v) => onUpdateEnhancements({ newAccountWarnDays: v })}
          />
        )}
        <ToggleRow
          label="用户备注与交易信誉标签"
          hint="在用户主页、信息流与楼层名旁展示本地备注，点击即可编辑"
          checked={enhancements.userNotesEnabled}
          onChange={(v) => onUpdateEnhancements({ userNotesEnabled: v })}
        />
        <ToggleRow
          label="帖子回复树 & 跨页引用上下文预览"
          hint="按需基于当前已加载楼层构建回复树，跨页父楼层点击即加载该页，0 额外后台并发开销"
          checked={enhancements.replyTreeEnabled}
          onChange={(v) => onUpdateEnhancements({ replyTreeEnabled: v })}
        />
        <ToggleRow
          label="楼中帖子快捷屏蔽用户 & 折叠回复"
          hint="在每个非本人楼层添加「屏蔽」按钮，拉黑后立即折叠该用户楼中发言"
          checked={enhancements.floorQuickBlockEnabled}
          onChange={(v) => onUpdateEnhancements({ floorQuickBlockEnabled: v })}
        />
        <ToggleRow
          label="私信联系人置顶功能"
          hint="在私信会话列表项悬停点击图钉即可置顶，跨全部主题共享"
          checked={enhancements.dmPinEnabled}
          onChange={(v) => onUpdateEnhancements({ dmPinEnabled: v })}
        />
        <ToggleRow
          label="私信列表内联搜索与「置顶/未读」筛选"
          hint="按用户名或本地备注快速定位私信对象"
          checked={enhancements.dmSearchEnabled}
          onChange={(v) => onUpdateEnhancements({ dmSearchEnabled: v })}
        />
      </SectionCard>

      <SectionCard
        title={`用户备注与信誉标签（${enhancements.userNotes.length} 人）`}
        subtitle="适合交易区标记靠谱卖家、历史交易对象或风险提醒，纯本地存储"
      >
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="用户名"
            style={{ maxWidth: '115px' }}
            value={noteUserInput}
            onInput={(e) => setNoteUserInput((e.target as HTMLInputElement).value)}
          />
          <input
            type="text"
            placeholder="备注内容（如：靠谱出鸡）"
            maxLength={60}
            value={noteTextInput}
            onInput={(e) => setNoteTextInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addUserNote();
            }}
          />
          <button
            type="button"
            class="sp-btn-primary-sm"
            disabled={!noteUserInput.trim() || !noteTextInput.trim()}
            onClick={addUserNote}
          >
            保存
          </button>
        </div>
        <div class="sp-inline-controls">
          <div class="sp-color-dots" role="radiogroup" aria-label="备注标签语义色">
            {USER_NOTE_TONE_LIST.map((t) => (
              <button
                key={t.id}
                type="button"
                class={`sp-tone-chip is-${t.id} ${noteTone === t.id ? 'is-active' : ''}`}
                onClick={() => setNoteTone(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {enhancements.userNotes.length > 4 && (
          <div class="sp-input-row">
            <input
              type="text"
              placeholder="搜索已备注的用户名或标签..."
              value={noteSearch}
              onInput={(e) => setNoteSearch((e.target as HTMLInputElement).value)}
            />
          </div>
        )}
        {enhancements.userNotes.length > 0 && (
          <div class="sp-rule-list">
            {enhancements.userNotes
              .filter((n) => {
                const q = noteSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  n.name.toLowerCase().includes(q) ||
                  n.note.toLowerCase().includes(q) ||
                  String(n.uid || '').includes(q)
                );
              })
              .map((n) => (
                <div key={`${n.uid ?? 'n'}:${n.name}`} class="sp-rule-item">
                  <div class="sp-rule-main" style={{ cursor: 'default' }}>
                    <span class="sp-rule-text">
                      {n.name}
                      <span class={`sp-note-pill is-${n.tone}`}>{n.note}</span>
                    </span>
                    {n.uid && <span class="sp-rule-meta">UID {n.uid}</span>}
                  </div>
                  <button
                    type="button"
                    class="sp-icon-del"
                    onClick={() => deleteUserNote(n.name, n.uid)}
                    title="删除备注"
                  >
                    ×
                  </button>
                </div>
              ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={`私信置顶联系人（${enhancements.pinnedDmUsers.length} 人）`}
        subtitle="支持在站内私信列表点击图钉置顶，或在此按用户名手动置顶与排序"
      >
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="输入私信用户名..."
            value={pinDmInput}
            onInput={(e) => setPinDmInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addPinnedDmByName();
            }}
          />
          <button type="button" class="sp-btn-primary-sm" onClick={addPinnedDmByName}>
            置顶
          </button>
        </div>
        {enhancements.pinnedDmUsers.length > 0 && (
          <div class="sp-rule-list">
            {enhancements.pinnedDmUsers.map((u, idx) => (
              <div key={`${u.uid ?? 'n'}:${u.name}`} class="sp-rule-item">
                <div class="sp-rule-main" style={{ cursor: 'default' }}>
                  <span class="sp-rule-text">{u.name}</span>
                  <span class="sp-rule-meta">
                    {u.uid ? `UID ${u.uid} · ` : ''}置顶 #{idx + 1}
                  </span>
                </div>
                <div class="sp-pin-order-btns">
                  <button
                    type="button"
                    class="sp-mini-btn"
                    disabled={idx === 0}
                    title="上移"
                    onClick={() => movePinnedDm(idx, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="sp-mini-btn"
                    disabled={idx === enhancements.pinnedDmUsers.length - 1}
                    title="下移"
                    onClick={() => movePinnedDm(idx, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    class="sp-icon-del"
                    onClick={() => removePinnedDm(idx)}
                    title="取消置顶"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={`关键词本地屏蔽（${profile.keywordFilters.length} 条）`}
        subtitle="支持普通关键词或正则表达式，匹配标题与作者"
      >
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="输入屏蔽词或正则..."
            value={kwInput}
            onInput={(e) => {
              const val = (e.target as HTMLInputElement).value;
              setKwInput(val);
              setKwError(validateRegex(val, kwRegex));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addKeywordRule();
            }}
          />
          <button
            type="button"
            class="sp-btn-primary-sm"
            disabled={Boolean(kwError)}
            onClick={addKeywordRule}
          >
            添加
          </button>
        </div>
        {kwError && <div class="sp-inline-error">{kwError}</div>}
        <div class="sp-inline-controls">
          <select
            class="sp-select"
            value={kwTarget}
            onChange={(e) =>
              setKwTarget((e.target as HTMLSelectElement).value as KeywordFilterRule['target'])
            }
          >
            <option value="both">标题 + 作者</option>
            <option value="title">仅标题</option>
            <option value="author">仅作者</option>
          </select>
          <label class="sp-check-inline">
            <input
              type="checkbox"
              checked={kwRegex}
              onChange={(e) => {
                const checked = (e.target as HTMLInputElement).checked;
                setKwRegex(checked);
                setKwError(validateRegex(kwInput, checked));
              }}
            />
            <span>正则模式</span>
          </label>
        </div>
        {profile.keywordFilters.length > 0 && (
          <div class="sp-rule-list">
            {profile.keywordFilters.map((r) => (
              <div key={r.id} class={`sp-rule-item ${r.enabled ? '' : 'is-disabled'}`}>
                <button
                  type="button"
                  class="sp-rule-main"
                  onClick={() => toggleKeywordRule(r.id)}
                  title="点击启用/暂停规则"
                >
                  <span class="sp-rule-text">{r.pattern}</span>
                  <span class="sp-rule-meta">
                    {r.isRegex ? 'RegEx' : '文本'} ·{' '}
                    {r.target === 'both' ? '标题+作者' : r.target === 'title' ? '标题' : '作者'}
                  </span>
                </button>
                <button
                  type="button"
                  class="sp-icon-del"
                  onClick={() => removeKeywordRule(r.id)}
                  title="删除规则"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={`本地屏蔽用户（${profile.blockedUsersLocal.length} 人）`}
        subtitle="纯本地静默隐藏该用户主帖与回复"
      >
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="输入用户名..."
            value={blockUserInput}
            onInput={(e) => setBlockUserInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addBlockedUser();
            }}
          />
          <button type="button" class="sp-btn-primary-sm" onClick={addBlockedUser}>
            拉黑
          </button>
        </div>
        {profile.blockedUsersLocal.length > 0 && (
          <div class="sp-tag-wrap">
            {profile.blockedUsersLocal.map((u) => (
              <span key={u} class="sp-tag">
                {u}
                <button type="button" onClick={() => removeBlockedUser(u)}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="每日自动签到（UTC+8）">
        <ToggleRow
          label="登录态下每日自动签到"
          hint="跨标签租约防重复请求，每日仅执行一次"
          checked={profile.autoCheckinEnabled}
          onChange={(v) => onUpdateProfile({ autoCheckinEnabled: v })}
        />
        {profile.autoCheckinEnabled && (
          <SegmentedControl
            label="鸡腿领取策略"
            value={profile.autoCheckinMode}
            options={[
              { id: 'random', label: '随机试试手气' },
              { id: 'fixed', label: '固定 +5 鸡腿' },
            ]}
            onChange={(v) => onUpdateProfile({ autoCheckinMode: v })}
          />
        )}
      </SectionCard>

      <SectionCard
        title="NodeImage 图床上传"
        subtitle="通过 DNR 规则与白名单代理支持粘贴截图秒传（需已登录 nodeimage.com 或填入 Key）"
        action={
          <button
            type="button"
            class="sp-link-sm"
            onClick={() => void chrome.tabs.create({ url: 'https://www.nodeimage.com/' })}
          >
            打开 NodeImage ↗
          </button>
        }
      >
        <label class="sp-input-group">
          <span>API Key（留空且开启自动获取时将自动读取浏览器登录态）</span>
          <div class="sp-input-row">
            <input
              type={showApiKey ? 'text' : 'password'}
              placeholder="自动获取或手动填入 API Key"
              value={apiKeyDraft}
              onInput={(e) => {
                const val = (e.target as HTMLInputElement).value;
                setApiKeyDraft(val);
                commitApiKey(val, false);
              }}
              onBlur={() => commitApiKey(apiKeyDraft.trim(), true)}
            />
            <button
              type="button"
              class="sp-chip"
              onClick={() => setShowApiKey((v) => !v)}
            >
              {showApiKey ? '隐藏' : '显示'}
            </button>
          </div>
        </label>
        <div class="sp-btn-row">
          <button
            type="button"
            class="sp-btn-secondary"
            disabled={fetchingKey}
            onClick={() => void handleFetchNodeImageKey()}
          >
            {fetchingKey ? '正在连接 NodeImage…' : '一键自动获取 / 验证 Key'}
          </button>
        </div>
        {nodeImageStatus && (
          <div
            class={
              nodeImageStatus.tone === 'ok'
                ? 'sp-inline-success'
                : 'sp-inline-error'
            }
          >
            {nodeImageStatus.text}
          </div>
        )}
        <ToggleRow
          label="自动从 nodeimage.com 获取 / 刷新 API Key"
          checked={profile.nodeImageAutoFetchKey}
          onChange={(v) => onUpdateProfile({ nodeImageAutoFetchKey: v })}
        />
        <SegmentedControl
          label="粘贴插入格式"
          value={profile.nodeImageFormat}
          options={[
            { id: 'markdown', label: 'Markdown 图片' },
            { id: 'direct', label: '图片直链 URL' },
          ]}
          onChange={(v) => onUpdateProfile({ nodeImageFormat: v })}
        />
      </SectionCard>

      <SectionCard title="阅读体验与性能">
        <ToggleRow
          label="启用扩展等级徽章（Lv7+）"
          checked={profile.extendedLevelEnabled}
          onChange={(v) => onUpdateProfile({ extendedLevelEnabled: v })}
        />
        <ToggleRow
          label="自动折叠超长代码块"
          checked={profile.autoFoldLongCode}
          onChange={(v) => onUpdateProfile({ autoFoldLongCode: v })}
        />
        <ToggleRow
          label="帖子楼层显示用户签名档"
          checked={profile.showSignatures}
          onChange={(v) => onUpdateProfile({ showSignatures: v })}
        />
        <ToggleRow
          label="低内存模式"
          hint="减弱毛玻璃模糊并收缩缓存，适合长时间多标签挂机"
          checked={profile.lowMemoryMode}
          onChange={(v) => onUpdateProfile({ lowMemoryMode: v })}
        />
        <SegmentedControl
          label="Markdown 默认导出范围"
          value={profile.defaultMdExportMode}
          options={[
            { id: 'op', label: '仅主帖' },
            { id: 'op-replies', label: '主帖+楼主' },
            { id: 'all', label: '全楼层' },
          ]}
          onChange={(v) => onUpdateProfile({ defaultMdExportMode: v })}
        />
        <SegmentedControl
          label="NQ / ANSI 测评报告缩放"
          value={profile.reportRenderSize}
          options={[
            { id: 'auto', label: '自动' },
            { id: 'compact', label: '紧凑' },
            { id: 'standard', label: '标准' },
            { id: 'large', label: '大' },
            { id: 'xlarge', label: '特大' },
          ]}
          onChange={(v) => onUpdateProfile({ reportRenderSize: v })}
        />
        <SliderRow
          label="页面内未读消息轮询间隔"
          value={profile.pollUnreadSeconds}
          min={45}
          max={300}
          step={15}
          unit="s"
          onChange={(v) => onUpdateProfile({ pollUnreadSeconds: v })}
        />
      </SectionCard>

      <SectionCard title="重置共同设置" subtitle="将过滤、图床、签到与阅读习惯恢复为默认配置">
        {!confirmReset ? (
          <button
            type="button"
            class="sp-btn-danger-outline"
            onClick={() => setConfirmReset(true)}
          >
            恢复共同设置默认
          </button>
        ) : (
          <div class="sp-confirm-row">
            <span class="sp-muted-copy">确认清空当前共同设置并恢复默认？</span>
            <div class="sp-banner-actions">
              <button
                type="button"
                class="sp-btn-danger"
                onClick={() => {
                  setConfirmReset(false);
                  onResetProfile();
                }}
              >
                确认重置
              </button>
              <button
                type="button"
                class="sp-btn-ghost"
                onClick={() => setConfirmReset(false)}
              >
                取消
              </button>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
