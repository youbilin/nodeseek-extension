/* ==========================================================================
   VPS Residual Value Calculator (NodeSeek Trade Helper)
   ========================================================================== */

export type BillingCycleId = 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'biennial' | 'triennial';

export interface BillingCycleMeta {
  readonly id: BillingCycleId;
  readonly label: string;
  readonly days: number;
}

export const BILLING_CYCLES: readonly BillingCycleMeta[] = [
  { id: 'monthly', label: '月付 (30天)', days: 30 },
  { id: 'quarterly', label: '季付 (90天)', days: 90 },
  { id: 'semiannual', label: '半年 (180天)', days: 180 },
  { id: 'annual', label: '年付 (365天)', days: 365 },
  { id: 'biennial', label: '两年 (730天)', days: 730 },
  { id: 'triennial', label: '三年 (1095天)', days: 1095 },
];

export type CurrencyCode = 'CNY' | 'USD' | 'EUR' | 'GBP' | 'HKD' | 'JPY';

export const DEFAULT_EXCHANGE_RATES: Record<CurrencyCode, number> = {
  CNY: 1,
  USD: 7.25,
  EUR: 7.85,
  GBP: 9.2,
  HKD: 0.93,
  JPY: 0.048,
};

export interface ResidualCalcInput {
  /** Renewal price in original currency. */
  renewalPrice: number;
  currency: CurrencyCode;
  /** Exchange rate to CNY (defaults to DEFAULT_EXCHANGE_RATES[currency]). */
  exchangeRate?: number;
  cycle: BillingCycleId;
  /** Target expiry date string (`YYYY-MM-DD`). */
  expiryDate: string;
  /** Optional premium/discount in CNY (positive = 溢价, negative = 折价). */
  premiumCny?: number;
  /** Optional asking price in CNY for reverse mode (calculates implied premium & rate). */
  askingPriceCny?: number;
  /** 'forward' computes total from premium; 'reverse' computes premium from asking price. */
  mode?: 'forward' | 'reverse';
  /** Optional current date override for deterministic tests (`YYYY-MM-DD` or timestamp). */
  nowMs?: number;
}

export interface ResidualCalcResult {
  ok: boolean;
  error?: string;
  remainingDays: number;
  cycleDays: number;
  exchangeRate: number;
  renewalCny: number;
  dailyCostCny: number;
  effectiveDailyCostCny: number;
  residualValueCny: number;
  premiumCny: number;
  premiumRatePct: number;
  suggestedTotalCny: number;
  markdownSummary: string;
}

export const EXCHANGE_RATES_CACHE_KEY = 'ns_ext_fx_rates_v1';

export interface CachedExchangeRates {
  rates: Record<CurrencyCode, number>;
  fetchedAt: number;
  source?: string;
}

const MS_PER_DAY = 86_400_000;

export function calculateResidualValue(input: ResidualCalcInput): ResidualCalcResult {
  const cycleMeta = BILLING_CYCLES.find((c) => c.id === input.cycle) ?? BILLING_CYCLES[3];
  const price = Number(input.renewalPrice);
  const rate =
    input.currency === 'CNY'
      ? 1
      : Number.isFinite(Number(input.exchangeRate)) && Number(input.exchangeRate) > 0
        ? Number(input.exchangeRate)
        : DEFAULT_EXCHANGE_RATES[input.currency];
  const premiumCny = Number.isFinite(Number(input.premiumCny)) ? Number(input.premiumCny) : 0;

  if (!Number.isFinite(price) || price <= 0) {
    return {
      ok: false,
      error: '请输入大于 0 的续费金额',
      remainingDays: 0,
      cycleDays: cycleMeta.days,
      exchangeRate: rate,
      renewalCny: 0,
      dailyCostCny: 0,
      effectiveDailyCostCny: 0,
      residualValueCny: 0,
      premiumCny,
      premiumRatePct: 0,
      suggestedTotalCny: 0,
      markdownSummary: '',
    };
  }

  const expiryMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((input.expiryDate || '').trim());
  if (!expiryMatch) {
    return {
      ok: false,
      error: '请选择有效的到期日期',
      remainingDays: 0,
      cycleDays: cycleMeta.days,
      exchangeRate: rate,
      renewalCny: 0,
      dailyCostCny: 0,
      effectiveDailyCostCny: 0,
      residualValueCny: 0,
      premiumCny,
      premiumRatePct: 0,
      suggestedTotalCny: 0,
      markdownSummary: '',
    };
  }

  const expUtc = Date.UTC(
    parseInt(expiryMatch[1], 10),
    parseInt(expiryMatch[2], 10) - 1,
    parseInt(expiryMatch[3], 10)
  );
  const nowDate = new Date(input.nowMs ?? Date.now());
  const todayUtc = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
  const remainingDays = Math.max(0, Math.round((expUtc - todayUtc) / MS_PER_DAY));

  const renewalCny = price * rate;
  const dailyCostCny = renewalCny / cycleMeta.days;
  const residualValueCny = Math.round(dailyCostCny * remainingDays * 100) / 100;

  let finalPremiumCny = premiumCny;
  let suggestedTotalCny = Math.max(0, Math.round((residualValueCny + premiumCny) * 100) / 100);

  if (input.mode === 'reverse') {
    const ask = Number(input.askingPriceCny);
    if (!Number.isFinite(ask) || ask < 0) {
      return {
        ok: false,
        error: '请输入有效的出售价格（≥ 0）',
        remainingDays,
        cycleDays: cycleMeta.days,
        exchangeRate: rate,
        renewalCny: Math.round(renewalCny * 100) / 100,
        dailyCostCny: Math.round(dailyCostCny * 1000) / 1000,
        effectiveDailyCostCny: 0,
        residualValueCny,
        premiumCny: 0,
        premiumRatePct: 0,
        suggestedTotalCny: 0,
        markdownSummary: '',
      };
    }
    suggestedTotalCny = Math.round(ask * 100) / 100;
    finalPremiumCny = Math.round((suggestedTotalCny - residualValueCny) * 100) / 100;
  }

  const premiumRatePct =
    residualValueCny > 0 ? Math.round((finalPremiumCny / residualValueCny) * 1000) / 10 : 0;
  const effectiveDailyCostCny =
    remainingDays > 0 ? Math.round((suggestedTotalCny / remainingDays) * 1000) / 1000 : 0;

  const premiumLabel =
    finalPremiumCny > 0
      ? ` + 溢价 ¥${finalPremiumCny.toFixed(2)} (${premiumRatePct > 0 ? '+' : ''}${premiumRatePct}%)`
      : finalPremiumCny < 0
        ? ` - 折价 ¥${Math.abs(finalPremiumCny).toFixed(2)} (${premiumRatePct}%)`
        : '';

  const rateNote = input.currency === 'CNY' ? '' : `（汇率 ${rate}）`;
  const markdownSummary = [
    `- 续费价格：${price} ${input.currency}/${cycleMeta.label.split(' ')[0]} ${rateNote}`.trim(),
    `- 到期日期：${input.expiryDate}（剩余 ${remainingDays} 天）`,
    `- 剩余价值：**¥${residualValueCny.toFixed(2)}**${premiumLabel}`,
    `- 出售价格：**¥${suggestedTotalCny.toFixed(2)}**`,
  ].join('\n');

  return {
    ok: true,
    remainingDays,
    cycleDays: cycleMeta.days,
    exchangeRate: rate,
    renewalCny: Math.round(renewalCny * 100) / 100,
    dailyCostCny: Math.round(dailyCostCny * 1000) / 1000,
    effectiveDailyCostCny,
    residualValueCny,
    premiumCny: finalPremiumCny,
    premiumRatePct,
    suggestedTotalCny,
    markdownSummary,
  };
}
