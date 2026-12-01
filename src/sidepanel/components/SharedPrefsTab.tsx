import { useState } from 'preact/hooks';
import { THEME_OFFICIAL_STICKER_GROUPS } from '@ns-shared/services/sticker-catalog';
import type { KeywordFilterRule } from '@ns-shared/types/nodeseek';
import type { SharedProfile } from '../../shared/preferences-store';
import {
  SectionCard,
  SegmentedControl,
  SliderRow,
  ToggleRow,
} from './UiControls';

export function SharedPrefsTab({
  profile,
  onUpdateProfile,
}: {
  profile: SharedProfile;
  onUpdateProfile: (patch: Partial<SharedProfile>) => void;
}) {
  const [kwInput, setKwInput] = useState('');
  const [kwTarget, setKwTarget] = useState<KeywordFilterRule['target']>('both');
  const [kwRegex, setKwRegex] = useState(false);
  const [blockUserInput, setBlockUserInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  const addKeywordRule = () => {
    const pattern = kwInput.trim();
    if (!pattern) return;
    const rule: KeywordFilterRule = {
      id: `kw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      pattern,
      isRegex: kwRegex,
      target: kwTarget,
      enabled: true,
    };
    onUpdateProfile({ keywordFilters: [...profile.keywordFilters, rule] });
    setKwInput('');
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
  };

  const removeBlockedUser = (name: string) => {
    onUpdateProfile({
      blockedUsersLocal: profile.blockedUsersLocal.filter((u) => u !== name),
    });
  };

  const toggleStickerPack = (groupId: string) => {
    const exists = profile.enabledThemeStickerGroups.includes(groupId);
    const next = exists
      ? profile.enabledThemeStickerGroups.filter((id) => id !== groupId)
      : [...profile.enabledThemeStickerGroups, groupId];
    onUpdateProfile({ enabledThemeStickerGroups: next });
  };

  return (
    <div class="sp-stack">
      <SectionCard
        title="内容净化与过滤"
        subtitle="配置一次，对全部已集成主题统一生效"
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
        title={`关键词本地屏蔽（${profile.keywordFilters.length} 条）`}
        subtitle="支持普通关键词或正则表达式，匹配标题与作者"
      >
        <div class="sp-input-row">
          <input
            type="text"
            placeholder="输入屏蔽词或正则..."
            value={kwInput}
            onInput={(e) => setKwInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addKeywordRule();
            }}
          />
          <button type="button" class="sp-btn-primary-sm" onClick={addKeywordRule}>
            添加
          </button>
        </div>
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
              onChange={(e) => setKwRegex((e.target as HTMLInputElement).checked)}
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
        subtitle="通过扩展白名单代理实现粘贴截图秒传"
      >
        <label class="sp-input-group">
          <span>API Key（留空且开启自动获取时将自动读取登录态）</span>
          <div class="sp-input-row">
            <input
              type={showApiKey ? 'text' : 'password'}
              placeholder="自动获取或手动填入 API Key"
              value={profile.nodeImageApiKey}
              onInput={(e) =>
                onUpdateProfile({ nodeImageApiKey: (e.target as HTMLInputElement).value })
              }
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

      <SectionCard
        title="主题官方表情包（本地 0ms 加速）"
        subtitle="选择器预览加载自本地扩展包，发帖自动输出公网链接"
      >
        {THEME_OFFICIAL_STICKER_GROUPS.map((g) => (
          <ToggleRow
            key={g.id}
            label={g.name}
            hint={g.description}
            checked={profile.enabledThemeStickerGroups.includes(g.id)}
            onChange={() => toggleStickerPack(g.id)}
          />
        ))}
      </SectionCard>
    </div>
  );
}
