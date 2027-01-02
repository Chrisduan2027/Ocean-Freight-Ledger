import { round2 } from './fees'

export interface ProfitResult {
  rmb_profit: number | null
  usd_profit: number | null
}

/**
 * 第 27 条利润计算（方案 A）：
 * - 提单人民币合计 = RMB 费用合计（rmb_fee）；提单美元合计 = USD 费用合计（usd_fee）
 * - 付款合计 = 付款总价 + 付款其他（未填的项按 0）
 * - 某币种的「付款总价」和「付款其他」都没填时，该币种利润为 null（界面显示「-」，避免把未填付款当 0 成本）
 * - 允许负利润（亏损），不截断为 0
 */
export function computeProfit(input: {
  rmb_fee?: number | string | null
  usd_fee?: number | string | null
  pay_rmb_total?: number | string | null
  pay_rmb_other?: number | string | null
  pay_usd_total?: number | string | null
  pay_usd_other?: number | string | null
}): ProfitResult {
  const filled = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== ''
  const num = (v: unknown): number => {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }

  const hasRmbPay = filled(input.pay_rmb_total) || filled(input.pay_rmb_other)
  const hasUsdPay = filled(input.pay_usd_total) || filled(input.pay_usd_other)

  const rmbProfit = hasRmbPay ? round2(num(input.rmb_fee) - (num(input.pay_rmb_total) + num(input.pay_rmb_other))) : null
  const usdProfit = hasUsdPay ? round2(num(input.usd_fee) - (num(input.pay_usd_total) + num(input.pay_usd_other))) : null

  return { rmb_profit: rmbProfit, usd_profit: usdProfit }
}

/** 给业务员接口响应附加计算好的利润字段（不落库，永远实时准确） */
export function attachProfit<T>(row: T): T & ProfitResult {
  const rec = row as unknown as Record<string, unknown>
  const profit = computeProfit(rec as unknown as Parameters<typeof computeProfit>[0])
  return { ...(rec as object), ...profit } as T & ProfitResult
}

export function formatProfitText(v: number | null | undefined): string {
  if (v === null || v === undefined) return '-'
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}
