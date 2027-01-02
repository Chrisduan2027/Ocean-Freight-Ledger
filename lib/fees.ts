/**
 * 费用明细计算与默认单价（纯函数，前后端共用）
 *
 * 第七轮（第 29～30 条）结构：
 *  1) 按柜收费（每个箱型一组，默认金额 = 每柜单价 × 柜数，可改）：
 *     - port 港杂费、thc THC、seal 铅封费（共 3 项 RMB）
 *     - usd_unit 每柜 USD 单价（沿用原 USD 明细规则）
 *  2) 按单收费（一整票只收一次，不乘柜数、不按箱型重复，存 per_bl_rmb_fees jsonb）：
 *     - doc 文件费(默认500)、manifest 舱单费(默认100)、telex 电放费(默认300)
 *     - amend_decl 改单费(默认0手填)、other 其他(默认0手填)（字段保留，默认不带金额）
 *  3) RMB 费用合计 rmb_fee = 各箱型按柜 RMB 小计之和 + 按单收费合计
 *  4) USD 费用合计 usd_fee = 各箱型(usd_unit×qty)之和 + 申报费USD + 改申报费USD + 其他附加费USD
 */

export const PER_TYPE_RMB_ITEMS = [
  { key: 'port', label: '港杂费' },
  { key: 'thc', label: 'THC' },
  { key: 'seal', label: '铅封费' },
] as const

export const PER_BL_RMB_ITEMS = [
  { key: 'doc', label: '文件费' },
  { key: 'manifest', label: '舱单费' },
  { key: 'telex', label: '电放费' },
  { key: 'amend_decl', label: '改单费' },
  { key: 'other', label: '其他' },
] as const

/** 汇总展示 / CSV 导出的 8 个标准子项键名（保持原有 key 兼容） */
export const RMB_FEE_ITEMS = [
  ...PER_TYPE_RMB_ITEMS,
  ...PER_BL_RMB_ITEMS,
] as const

export type PerTypeRmbKey = (typeof PER_TYPE_RMB_ITEMS)[number]['key']
export type PerBlRmbKey = (typeof PER_BL_RMB_ITEMS)[number]['key']
export type RmbKey = (typeof RMB_FEE_ITEMS)[number]['key']

export interface PerTypeRmb {
  port: number
  thc: number
  seal: number
}

export type PerBlRmb = Record<PerBlRmbKey, number>
export type RmbAmounts = Record<RmbKey, number>

export interface ContainerFeeGroup {
  type: string
  qty: number
  rmb: PerTypeRmb
  usd_unit: number
}

/** 每柜 RMB 默认单价：港杂费 / THC / 铅封费（未列出的箱型默认全部为 0） */
export const PER_TYPE_DEFAULT_RATES: Record<string, PerTypeRmb> = {
  '20GP': { port: 202, thc: 680, seal: 30 },
  '40GP': { port: 365, thc: 1034, seal: 30 },
  '40HQ': { port: 365, thc: 1034, seal: 30 },
}

/** 按单收费默认金额（整票只收一次；改单费、其他默认 0 手填） */
export const PER_BL_DEFAULT_FEES: PerBlRmb = {
  doc: 500,
  manifest: 100,
  telex: 300,
  amend_decl: 0,
  other: 0,
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function emptyPerTypeRmb(): PerTypeRmb {
  return { port: 0, thc: 0, seal: 0 }
}

export function emptyPerBlRmb(): PerBlRmb {
  return { doc: 0, manifest: 0, telex: 0, amend_decl: 0, other: 0 }
}

export function defaultPerTypeRmb(type: string, qty: number): PerTypeRmb {
  const r = PER_TYPE_DEFAULT_RATES[type] || { port: 0, thc: 0, seal: 0 }
  const q = Number(qty) || 0
  return {
    port: round2(r.port * q),
    thc: round2(r.thc * q),
    seal: round2(r.seal * q),
  }
}

export function defaultPerBlRmb(): PerBlRmb {
  return { ...PER_BL_DEFAULT_FEES }
}

export function createFeeGroup(type: string, qty: number): ContainerFeeGroup {
  return { type, qty, rmb: defaultPerTypeRmb(type, qty), usd_unit: 0 }
}

export function groupRmbSubtotal(g: ContainerFeeGroup): number {
  return round2((Number(g.rmb?.port) || 0) + (Number(g.rmb?.thc) || 0) + (Number(g.rmb?.seal) || 0))
}

export function perBlRmbTotal(p: Partial<PerBlRmb> | null | undefined): number {
  if (!p) return 0
  return round2(PER_BL_RMB_ITEMS.reduce((s, item) => s + (Number(p[item.key]) || 0), 0))
}

function looseNonNeg(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? round2(n) : 0
}

function parsePerBlLoose(raw: unknown): PerBlRmb {
  const out = emptyPerBlRmb()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  const obj = raw as Record<string, unknown>
  for (const item of PER_BL_RMB_ITEMS) {
    out[item.key] = looseNonNeg(obj[item.key])
  }
  return out
}

function hasPerBlContent(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  return Object.keys(raw as Record<string, unknown>).length > 0
}

function detailsFromRecord(rec: {
  container_details?: { type: string; qty: number }[] | null
  container_types?: string[] | null
} | null | undefined): { type: string; qty: number }[] {
  if (!rec) return []
  if (Array.isArray(rec.container_details) && rec.container_details.length > 0) {
    return rec.container_details.map(d => ({ type: String(d.type), qty: Number(d.qty) || 1 }))
  }
  if (Array.isArray(rec.container_types) && rec.container_types.length > 0) {
    const map: Record<string, number> = {}
    for (const t of rec.container_types) map[t] = (map[t] || 0) + 1
    return Object.entries(map).map(([type, qty]) => ({ type, qty }))
  }
  return []
}

/**
 * 统一生成页面初始化/缺省回退的费用状态（服务端与前端共用，保证显示与入库计算一致）：
 * - 新建无单据（rec=null）：feeGroups=[]，按单费用给默认价 500/100/300
 * - 从未保存过费用明细（无 container_fees 且 rmb_fee 为空）：全部按默认价带出（修复 20GP 默认值未体现 bug）
 * - 已保存过 per_bl_rmb_fees：按已存值（含手动填的 0）保留；新箱型补默认价
 * - 旧结构单据（只有老 container_fees 没有 per_bl_rmb_fees）：各组 port/thc/seal 保留，各组按单旧项求和合并进按单区，总金额不变
 */
export function buildInitialFeeState(rec: {
  container_details?: { type: string; qty: number }[] | null
  container_types?: string[] | null
  container_fees?: unknown
  per_bl_rmb_fees?: unknown
  rmb_fee?: number | null
} | null | undefined): { feeGroups: ContainerFeeGroup[]; perBlRmb: PerBlRmb } {
  if (!rec) {
    return { feeGroups: [], perBlRmb: defaultPerBlRmb() }
  }

  const details = detailsFromRecord(rec)
  const rawGroups = Array.isArray(rec.container_fees) ? (rec.container_fees as Record<string, unknown>[]) : []
  const hasStoredGroups = rawGroups.length > 0
  const hasStoredPerBl = hasPerBlContent(rec.per_bl_rmb_fees)
  const neverPriced = !hasStoredGroups && !hasStoredPerBl && (rec.rmb_fee === null || rec.rmb_fee === undefined)

  const feeGroups: ContainerFeeGroup[] = details.map(d => {
    const def = defaultPerTypeRmb(d.type, d.qty)
    if (!hasStoredGroups || neverPriced) {
      return { type: d.type, qty: d.qty, rmb: def, usd_unit: 0 }
    }
    const found = rawGroups.find(g => g && g['type'] === d.type)
    if (!found) {
      return { type: d.type, qty: d.qty, rmb: def, usd_unit: 0 }
    }
    const rmbObj = (found['rmb'] || {}) as Record<string, unknown>
    const u = Number(found['usd_unit'])
    return {
      type: d.type,
      qty: d.qty,
      rmb: {
        port: rmbObj['port'] !== undefined ? looseNonNeg(rmbObj['port']) : 0,
        thc: rmbObj['thc'] !== undefined ? looseNonNeg(rmbObj['thc']) : 0,
        seal: rmbObj['seal'] !== undefined ? looseNonNeg(rmbObj['seal']) : 0,
      },
      usd_unit: Number.isFinite(u) && u >= 0 ? u : 0,
    }
  })

  let perBlRmb: PerBlRmb
  if (hasStoredPerBl) {
    perBlRmb = parsePerBlLoose(rec.per_bl_rmb_fees)
  } else if (neverPriced) {
    perBlRmb = defaultPerBlRmb()
  } else if (hasStoredGroups) {
    // 旧按组结构：把各组里旧的 5 个按单字段汇总到整票，保证旧总金额不变
    perBlRmb = emptyPerBlRmb()
    for (const g of rawGroups) {
      const rmbObj = ((g && g['rmb']) || {}) as Record<string, unknown>
      for (const item of PER_BL_RMB_ITEMS) {
        perBlRmb[item.key] = round2(perBlRmb[item.key] + looseNonNeg(rmbObj[item.key]))
      }
    }
  } else {
    // 无明细但有历史总额的老数据：总额原样放进「其他」，按柜默认 0，总额不变
    perBlRmb = { ...emptyPerBlRmb(), other: looseNonNeg(rec.rmb_fee) }
    for (const g of feeGroups) g.rmb = emptyPerTypeRmb()
  }

  return { feeGroups, perBlRmb }
}

/**
 * 同步箱型费用组：已有箱型保留手改金额，新勾选箱型用默认单价×数量。
 */
export function syncFeeGroups(
  containerDetails: { type: string; qty: number }[],
  existingGroups?: ContainerFeeGroup[] | null
): ContainerFeeGroup[] {
  return containerDetails.map(d => {
    const found = (existingGroups || []).find(g => g && g.type === d.type)
    if (!found) return createFeeGroup(d.type, d.qty)
    return {
      type: d.type,
      qty: d.qty,
      rmb: {
        port: looseNonNeg(found.rmb?.port),
        thc: looseNonNeg(found.rmb?.thc),
        seal: looseNonNeg(found.rmb?.seal),
      },
      usd_unit: Number.isFinite(Number(found.usd_unit)) && Number(found.usd_unit) >= 0 ? Number(found.usd_unit) : 0,
    }
  })
}

/**
 * 汇总一票单据的 8 个 RMB 子项金额（仅用于已保存单据的导出，不注入未保存默认价）
 */
export function summarizeRmbItems(shipment: {
  container_fees?: unknown
  per_bl_rmb_fees?: unknown
  rmb_fee?: number | null
}): { items: RmbAmounts; total: number } {
  const items: RmbAmounts = { port: 0, thc: 0, seal: 0, doc: 0, manifest: 0, telex: 0, amend_decl: 0, other: 0 }
  const rawGroups = Array.isArray(shipment.container_fees) ? (shipment.container_fees as Record<string, unknown>[]) : []
  const hasGroups = rawGroups.length > 0
  const hasPerBl = hasPerBlContent(shipment.per_bl_rmb_fees)

  if (!hasGroups && !hasPerBl) {
    if (shipment.rmb_fee !== null && shipment.rmb_fee !== undefined) {
      items.other = round2(Number(shipment.rmb_fee) || 0)
    }
    return { items, total: round2(items.other) }
  }

  for (const g of rawGroups) {
    const rmbObj = ((g && g['rmb']) || {}) as Record<string, unknown>
    items.port = round2(items.port + looseNonNeg(rmbObj['port']))
    items.thc = round2(items.thc + looseNonNeg(rmbObj['thc']))
    items.seal = round2(items.seal + looseNonNeg(rmbObj['seal']))
  }
  const pb = parsePerBlLoose(shipment.per_bl_rmb_fees)
  if (hasPerBl) {
    for (const item of PER_BL_RMB_ITEMS) items[item.key] = pb[item.key]
  } else {
    // 旧结构无按单字段时从组里汇总（若组里也为 0 但总额在 rmb_fee，差额兜底放 other 保证合计一致）
    for (const g of rawGroups) {
      const rmbObj = ((g && g['rmb']) || {}) as Record<string, unknown>
      for (const item of PER_BL_RMB_ITEMS) items[item.key] = round2(items[item.key] + looseNonNeg(rmbObj[item.key]))
    }
  }
  let total = round2(RMB_FEE_ITEMS.reduce((s, item) => s + items[item.key], 0))
  if (!hasPerBl && shipment.rmb_fee != null && total !== round2(Number(shipment.rmb_fee))) {
    const diff = round2(Number(shipment.rmb_fee) - total)
    items.other = round2(items.other + diff)
    total = round2(Number(shipment.rmb_fee))
  }
  return { items, total }
}

function parseMoney(v: unknown, label: string, allowNegative = false): { val: number; err?: string } {
  if (v === undefined || v === null || v === '') return { val: 0 }
  const n = Number(v)
  if (!Number.isFinite(n) || (!allowNegative && n < 0) || Math.abs(n) > 999999999999) {
    return { val: 0, err: `${label}必须是非负数字` }
  }
  return { val: round2(n) }
}

function parseUsdField(raw: unknown, label: string): { val: number | null; err?: string } {
  if (raw === undefined || raw === null || raw === '') return { val: null }
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0 || n > 999999999999) return { val: null, err: `${label}必须是非负数字` }
  return { val: round2(n) }
}

/**
 * 服务端规范化并汇总费用，返回应入库的字段。
 * 严格以 containerDetails（已校验的箱型与数量）为基准对齐按箱型分组，按单费用只汇总一次。
 */
export function buildServerFeeFields(
  rawGroups: unknown,
  containerDetails: { type: string; qty: number }[],
  rawDeclareFeeUsd: unknown,
  rawAmendDeclareFeeUsd: unknown = undefined,
  rawOtherSurchargeUsd: unknown = undefined,
  rawPerBlRmb?: unknown
): {
  container_fees: ContainerFeeGroup[]
  per_bl_rmb_fees: PerBlRmb
  rmb_fee: number
  usd_fee: number
  declare_fee_usd: number | null
  amend_declare_fee_usd: number | null
  other_surcharge_usd: number | null
  error?: string
} {
  const errRet = (error: string) => ({
    container_fees: [], per_bl_rmb_fees: emptyPerBlRmb(), rmb_fee: 0, usd_fee: 0,
    declare_fee_usd: null, amend_declare_fee_usd: null, other_surcharge_usd: null, error,
  })
  const arr = Array.isArray(rawGroups) ? rawGroups : []
  const groups: ContainerFeeGroup[] = []

  for (const d of containerDetails) {
    const found = arr.find(x => x && typeof x === 'object' && (x as { type?: string }).type === d.type) as
      | Partial<ContainerFeeGroup>
      | undefined
    const def = defaultPerTypeRmb(d.type, d.qty)
    const rmb = emptyPerTypeRmb()

    for (const item of PER_TYPE_RMB_ITEMS) {
      const rawVal = found?.rmb ? (found.rmb as unknown as Record<string, unknown>)[item.key] : undefined
      if (!found) {
        rmb[item.key] = def[item.key]
      } else {
        const p = parseMoney(rawVal, `${d.type} 的「${item.label}」`)
        if (p.err) return errRet(p.err)
        rmb[item.key] = p.val
      }
    }

    let usdUnit = 0
    const rawU: unknown = found?.usd_unit
    if (found && rawU !== undefined && rawU !== null && rawU !== '') {
      const u = Number(rawU)
      if (!Number.isFinite(u) || u < 0 || u > 999999999999) {
        return errRet(`${d.type} 的 USD 单价必须是非负数字`)
      }
      usdUnit = u
    }

    groups.push({ type: d.type, qty: d.qty, rmb, usd_unit: usdUnit })
  }

  const perBlObj = rawPerBlRmb && typeof rawPerBlRmb === 'object' && !Array.isArray(rawPerBlRmb)
    ? (rawPerBlRmb as Record<string, unknown>)
    : {}
  const perBlRmb = emptyPerBlRmb()
  for (const item of PER_BL_RMB_ITEMS) {
    const p = parseMoney(perBlObj[item.key], `按单收费「${item.label}」`)
    if (p.err) return errRet(p.err)
    perBlRmb[item.key] = p.val
  }

  const d1 = parseUsdField(rawDeclareFeeUsd, '申报费（美元）')
  if (d1.err) return errRet(d1.err)
  const d2 = parseUsdField(rawAmendDeclareFeeUsd, '改申报费（美元）')
  if (d2.err) return errRet(d2.err)
  const d3 = parseUsdField(rawOtherSurchargeUsd, '其他附加费（美元）')
  if (d3.err) return errRet(d3.err)

  const rmbTotal = round2(groups.reduce((s, g) => s + groupRmbSubtotal(g), 0) + perBlRmbTotal(perBlRmb))
  const usdSubtotals = groups.reduce((s, g) => s + g.usd_unit * g.qty, 0)
  const usdTotal = round2(usdSubtotals + (d1.val || 0) + (d2.val || 0) + (d3.val || 0))

  return {
    container_fees: groups,
    per_bl_rmb_fees: perBlRmb,
    rmb_fee: rmbTotal,
    usd_fee: usdTotal,
    declare_fee_usd: d1.val,
    amend_declare_fee_usd: d2.val,
    other_surcharge_usd: d3.val,
  }
}
