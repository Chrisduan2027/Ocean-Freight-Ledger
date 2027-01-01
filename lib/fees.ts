/**
 * 费用明细计算与默认单价（纯函数，前后端共用）
 * 结构：按箱型分组（方案 B）
 *  - 每组包含 8 个 RMB 子费用金额（可手改）+ 单柜 USD 单价
 *  - RMB 费用合计 = 各组 8 项之和
 *  - USD 费用合计 = 各组 (单柜USD单价 × 数量) 之和 + 申报费（美元）
 */

export const RMB_FEE_ITEMS = [
  { key: 'port', label: '港杂费' },
  { key: 'thc', label: 'THC' },
  { key: 'seal', label: '铅封费' },
  { key: 'doc', label: '文件费' },
  { key: 'manifest', label: '舱单费' },
  { key: 'telex', label: '电放费' },
  { key: 'amend_decl', label: '改单费' },
  { key: 'other', label: '其他' },
] as const

export type RmbKey = (typeof RMB_FEE_ITEMS)[number]['key']
export type RmbAmounts = Record<RmbKey, number>

export interface ContainerFeeGroup {
  type: string
  qty: number
  rmb: RmbAmounts
  usd_unit: number
}

/** 每柜 RMB 默认单价（未列出的箱型默认全部为 0） */
export const DEFAULT_RMB_RATES: Record<string, RmbAmounts> = {
  '20GP': { port: 202, thc: 680, seal: 30, doc: 500, manifest: 100, telex: 300, amend_decl: 300, other: 0 },
  '40GP': { port: 365, thc: 1034, seal: 30, doc: 500, manifest: 100, telex: 300, amend_decl: 300, other: 0 },
  '40HQ': { port: 365, thc: 1034, seal: 30, doc: 500, manifest: 100, telex: 300, amend_decl: 300, other: 0 },
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function emptyRmb(): RmbAmounts {
  return { port: 0, thc: 0, seal: 0, doc: 0, manifest: 0, telex: 0, amend_decl: 0, other: 0 }
}

export function defaultUnitRmb(type: string): RmbAmounts {
  const r = DEFAULT_RMB_RATES[type]
  return r ? { ...r } : emptyRmb()
}

export function defaultRmbForQty(type: string, qty: number): RmbAmounts {
  const unit = defaultUnitRmb(type)
  const out = emptyRmb()
  for (const item of RMB_FEE_ITEMS) {
    out[item.key] = round2(unit[item.key] * qty)
  }
  return out
}

export function createFeeGroup(type: string, qty: number): ContainerFeeGroup {
  return { type, qty, rmb: defaultRmbForQty(type, qty), usd_unit: 0 }
}

/**
 * 生成与货柜明细对应的费用分组。
 * 如果传入已有费用组，则保留已有手动金额；新增箱型用默认价。
 */
export function syncFeeGroups(
  containerDetails: { type: string; qty: number }[],
  existingGroups?: ContainerFeeGroup[] | null
): ContainerFeeGroup[] {
  return containerDetails.map(d => {
    const found = (existingGroups || []).find(g => g && g.type === d.type)
    if (found) {
      const rmb = emptyRmb()
      for (const item of RMB_FEE_ITEMS) {
        const v = Number((found.rmb as Record<string, unknown>)?.[item.key])
        rmb[item.key] = Number.isFinite(v) && v >= 0 ? round2(v) : 0
      }
      const u = Number(found.usd_unit)
      return { type: d.type, qty: d.qty, rmb, usd_unit: Number.isFinite(u) && u >= 0 ? u : 0 }
    }
    return createFeeGroup(d.type, d.qty)
  })
}

/**
 * 编辑历史老单据（没有 container_fees 明细）时初始化分组：
 * 保留原始 RMB 总额（放进「其他」）与原始 USD 总额（折算到第一组 USD 单价，四舍五入合计后金额不变），
 * 避免按默认价重算导致老单据金额虚增。
 */
export function buildLegacyFeeGroups(
  containerDetails: { type: string; qty: number }[],
  legacyRmbTotal: number | null | undefined,
  legacyUsdTotal: number | null | undefined
): ContainerFeeGroup[] {
  const groups = containerDetails.map(d => ({
    type: d.type,
    qty: d.qty,
    rmb: emptyRmb(),
    usd_unit: 0,
  }))
  if (groups.length === 0) {
    groups.push({ type: '', qty: 1, rmb: emptyRmb(), usd_unit: 0 })
    // 不返回无效组，交由上层校验
    groups.pop()
  }
  if (groups.length > 0) {
    if (legacyRmbTotal != null && Number(legacyRmbTotal) !== 0) {
      groups[0].rmb.other = round2(Number(legacyRmbTotal))
    }
    if (legacyUsdTotal != null && Number(legacyUsdTotal) !== 0) {
      groups[0].usd_unit = Number(legacyUsdTotal) / groups[0].qty
    }
  }
  return groups
}

export function groupRmbSubtotal(g: ContainerFeeGroup): number {
  return round2(RMB_FEE_ITEMS.reduce((s, item) => s + (Number(g.rmb[item.key]) || 0), 0))
}

export function groupUsdSubtotal(g: ContainerFeeGroup): number {
  return round2((Number(g.usd_unit) || 0) * (Number(g.qty) || 0))
}

/**
 * 汇总一票单据的 8 个 RMB 子项金额（用于导出 CSV；历史无明细老单据归入「其他」保证合计一致）
 */
export function summarizeRmbItems(shipment: {
  container_fees?: ContainerFeeGroup[] | null
  rmb_fee?: number | null
}): { items: RmbAmounts; total: number } {
  const out = emptyRmb()
  const groups = Array.isArray(shipment.container_fees) ? shipment.container_fees : []
  if (groups.length > 0) {
    for (const g of groups) {
      for (const item of RMB_FEE_ITEMS) {
        out[item.key] = round2(out[item.key] + (Number(g.rmb?.[item.key]) || 0))
      }
    }
    const total = round2(RMB_FEE_ITEMS.reduce((s, item) => s + out[item.key], 0))
    return { items: out, total }
  }
  if (shipment.rmb_fee != null) {
    out.other = round2(Number(shipment.rmb_fee))
    return { items: out, total: out.other }
  }
  return { items: out, total: 0 }
}

/**
 * 服务端规范化并汇总费用，返回应入库的字段。
 * 严格以 containerDetails（已校验的箱型与数量）为基准对齐分组。
 */
export function buildServerFeeFields(
  rawGroups: unknown,
  containerDetails: { type: string; qty: number }[],
  rawDeclareFeeUsd: unknown,
  rawAmendDeclareFeeUsd: unknown = undefined,
  rawOtherSurchargeUsd: unknown = undefined
): {
  container_fees: ContainerFeeGroup[]
  rmb_fee: number
  usd_fee: number
  declare_fee_usd: number | null
  amend_declare_fee_usd: number | null
  other_surcharge_usd: number | null
  error?: string
} {
  const errRet = (error: string) => ({
    container_fees: [], rmb_fee: 0, usd_fee: 0, declare_fee_usd: null, amend_declare_fee_usd: null, other_surcharge_usd: null, error,
  })
  const arr = Array.isArray(rawGroups) ? rawGroups : []
  const groups: ContainerFeeGroup[] = []

  for (const d of containerDetails) {
    const found = arr.find(x => x && typeof x === 'object' && (x as { type?: string }).type === d.type) as
      | Partial<ContainerFeeGroup>
      | undefined
    const defaultGroup = createFeeGroup(d.type, d.qty)
    const rmb = emptyRmb()

    for (const item of RMB_FEE_ITEMS) {
      const rawVal = found?.rmb ? (found.rmb as Record<string, unknown>)[item.key] : undefined
      if (rawVal === undefined || rawVal === null || rawVal === '') {
        rmb[item.key] = found ? 0 : defaultGroup.rmb[item.key]
      } else {
        const n = Number(rawVal)
        if (!Number.isFinite(n) || n < 0 || n > 999999999999) {
          return errRet(`${d.type} 的「${item.label}」金额必须是非负数字`)
        }
        rmb[item.key] = round2(n)
      }
    }

    let usdUnit = 0
    const rawU: unknown = found?.usd_unit
    if (rawU !== undefined && rawU !== null && rawU !== '') {
      const u = Number(rawU)
      if (!Number.isFinite(u) || u < 0 || u > 999999999999) {
        return errRet(`${d.type} 的 USD 单价必须是非负数字`)
      }
      usdUnit = u
    }

    groups.push({ type: d.type, qty: d.qty, rmb, usd_unit: usdUnit })
  }

  const parseUsdField = (raw: unknown, label: string): { val: number | null; err?: string } => {
    if (raw === undefined || raw === null || raw === '') return { val: null }
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0 || n > 999999999999) return { val: null, err: `${label}必须是非负数字` }
    return { val: round2(n) }
  }

  const d1 = parseUsdField(rawDeclareFeeUsd, '申报费（美元）')
  if (d1.err) return errRet(d1.err)
  const d2 = parseUsdField(rawAmendDeclareFeeUsd, '改申报费（美元）')
  if (d2.err) return errRet(d2.err)
  const d3 = parseUsdField(rawOtherSurchargeUsd, '其他附加费（美元）')
  if (d3.err) return errRet(d3.err)

  const rmbTotal = round2(groups.reduce((s, g) => s + RMB_FEE_ITEMS.reduce((a, item) => a + g.rmb[item.key], 0), 0))
  const usdSubtotals = groups.reduce((s, g) => s + g.usd_unit * g.qty, 0)
  const usdTotal = round2(usdSubtotals + (d1.val || 0) + (d2.val || 0) + (d3.val || 0))

  return {
    container_fees: groups,
    rmb_fee: rmbTotal,
    usd_fee: usdTotal,
    declare_fee_usd: d1.val,
    amend_declare_fee_usd: d2.val,
    other_surcharge_usd: d3.val,
  }
}
