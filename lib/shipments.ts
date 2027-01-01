import { COLLECT_STATUS, DOC_STATUS, PAYMENT_STATUS, normalizeContainerDetails } from './constants'
import { buildLegacyFeeGroups, buildServerFeeFields, syncFeeGroups } from './fees'
import type { Role } from './constants'

export const BASE_SHIPMENT_COLUMNS =
  'id, bl_number, ship_name, ship_owner, customer_id, entry_date, ship_date, destination, product_name, issue_type, load_type, operator, doc_status, container_types, container_details, customer_contact, manifest_qty, bl_qty, customs_declared, customs_qty, is_stuffed, yard_address, is_factory_stuff, factory_address, remark, created_at, updated_at'

export const SALES_ONLY_COLUMNS = 'payment_status, collect_status, rmb_fee, usd_fee, declare_fee_usd, amend_declare_fee_usd, other_surcharge_usd, container_fees'

export function shipmentSelectForRole(role: Role): string {
  const base = `${BASE_SHIPMENT_COLUMNS}, customer:customers(id,name,status,contact)`
  if (role === 'sales') return `${BASE_SHIPMENT_COLUMNS}, ${SALES_ONLY_COLUMNS}, customer:customers(id,name,status,contact)`
  return base
}

function optionalStr(v: unknown): string | null | undefined {
  if (v === undefined) return undefined
  if (v === null) return null
  const s = String(v).trim()
  return s === '' ? null : s
}

function optionalDate(v: unknown): string | null | undefined {
  const s = optionalStr(v)
  if (s === undefined || s === null) return s
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return undefined
  return s.slice(0, 10)
}

function toBool(v: unknown): boolean {
  return v === true || v === 'true' || v === '1'
}

/**
 * Build insert/update payload according to role.
 * Operator can never read/write any fee field (rmb_fee/usd_fee/rmb子项/USD明细/申报费USD) or payment/collect status.
 * Server always recomputes rmb_fee & usd_fee from fee detail groups for sales.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildShipmentPayload(
  body: Record<string, unknown>,
  role: Role,
  isCreate: boolean,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  existing?: Record<string, any> | null
): { payload: Record<string, unknown>; error?: string } {
  const payload: Record<string, unknown> = {}

  if (isCreate || body.bl_number !== undefined) {
    const bl = String(body.bl_number || '').trim()
    if (!bl) return { payload: {}, error: '提单号不能为空' }
    payload.bl_number = bl
  }
  if (isCreate || body.ship_name !== undefined) {
    const sn = String(body.ship_name || '').trim()
    if (!sn) return { payload: {}, error: '船名不能为空' }
    payload.ship_name = sn
  }
  if (isCreate || body.customer_id !== undefined) {
    const cid = String(body.customer_id || '').trim()
    if (!cid) return { payload: {}, error: '请选择客户' }
    payload.customer_id = cid
  }

  if (isCreate || body.entry_date !== undefined) {
    const d = optionalDate(body.entry_date)
    if (!d) {
      if (isCreate && (body.entry_date === undefined || body.entry_date === null || body.entry_date === '')) {
        payload.entry_date = new Date().toISOString().slice(0, 10)
      } else {
        return { payload: {}, error: '录入日期格式不正确' }
      }
    } else {
      payload.entry_date = d
    }
  }

  for (const key of ['ship_owner', 'destination', 'product_name', 'issue_type', 'load_type', 'operator', 'remark', 'customer_contact']) {
    const val = optionalStr(body[key])
    if (val !== undefined) payload[key] = val
  }

  if (body.ship_date !== undefined) {
    const sd = optionalDate(body.ship_date)
    if (sd === undefined) return { payload: {}, error: '船期格式不正确' }
    payload.ship_date = sd
  }

  if (isCreate || body.doc_status !== undefined) {
    const ds = String(body.doc_status || 'pending')
    if (!(DOC_STATUS as readonly string[]).includes(ds)) return { payload: {}, error: '单据状态无效' }
    payload.doc_status = ds
  }

  // 仓单数量 / 提单数量：非负整数或留空
  for (const [key, label] of [['manifest_qty', '仓单数量'], ['bl_qty', '提单数量']] as const) {
    if (body[key] !== undefined) {
      if (body[key] === null || body[key] === '') {
        payload[key] = null
      } else {
        const n = Number(body[key])
        if (!Number.isInteger(n) || n < 0 || n > 999999) {
          return { payload: {}, error: `${label}必须是非负整数` }
        }
        payload[key] = n
      }
    }
  }

  // 报关状态与报关单数量
  const effCustoms = body.customs_declared !== undefined ? toBool(body.customs_declared) : Boolean(existing?.customs_declared ?? false)
  if (isCreate || body.customs_declared !== undefined || body.customs_qty !== undefined) {
    payload.customs_declared = effCustoms
    if (effCustoms) {
      const rawQ = body.customs_qty !== undefined ? body.customs_qty : existing?.customs_qty
      const q = Number(rawQ)
      if (rawQ === null || rawQ === undefined || rawQ === '' || !Number.isInteger(q) || q < 1 || q > 999999) {
        return { payload: {}, error: '报关选择「是」时，请填写报关单数量（大于 0 的整数）' }
      }
      payload.customs_qty = q
    } else {
      payload.customs_qty = null
    }
  }

  // 装箱（独立开关）
  const effStuffed = body.is_stuffed !== undefined ? toBool(body.is_stuffed) : Boolean(existing?.is_stuffed ?? false)
  if (isCreate || body.is_stuffed !== undefined || body.yard_address !== undefined) {
    payload.is_stuffed = effStuffed
    if (effStuffed) {
      const addr = optionalStr(body.yard_address !== undefined ? body.yard_address : existing?.yard_address)
      payload.yard_address = addr ?? null
    } else {
      payload.yard_address = null
    }
  }

  // 产装（独立开关）
  const effFactory = body.is_factory_stuff !== undefined ? toBool(body.is_factory_stuff) : Boolean(existing?.is_factory_stuff ?? false)
  if (isCreate || body.is_factory_stuff !== undefined || body.factory_address !== undefined) {
    payload.is_factory_stuff = effFactory
    if (effFactory) {
      const addr = optionalStr(body.factory_address !== undefined ? body.factory_address : existing?.factory_address)
      payload.factory_address = addr ?? null
    } else {
      payload.factory_address = null
    }
  }

  // 货柜类型与数量明细（所有角色）
  if (isCreate || body.container_details !== undefined) {
    const { details, types, error } = normalizeContainerDetails(body.container_details)
    if (error) return { payload: {}, error }
    payload.container_details = details
    payload.container_types = types
  }

  // 支付状态 / 收款状态（仅业务员在编辑时可改；新建一律默认未支付/未收款）
  if (role === 'sales' && isCreate) {
    payload.payment_status = 'unpaid'
    payload.collect_status = 'uncollected'
  } else if (role === 'sales') {
    if (body.payment_status !== undefined) {
      if (!(PAYMENT_STATUS as readonly string[]).includes(String(body.payment_status))) {
        return { payload: {}, error: '支付状态无效' }
      }
      payload.payment_status = body.payment_status
    }
    if (body.collect_status !== undefined) {
      if (!(COLLECT_STATUS as readonly string[]).includes(String(body.collect_status))) {
        return { payload: {}, error: '收款状态无效' }
      }
      payload.collect_status = body.collect_status
    }
  }

  // 费用字段（仅业务员；由服务端根据箱型明细汇总计算，防篡改）
  if (role === 'sales') {
    const needCalcFees =
      isCreate ||
      body.container_fees !== undefined ||
      body.container_details !== undefined ||
      body.declare_fee_usd !== undefined ||
      body.amend_declare_fee_usd !== undefined ||
      body.other_surcharge_usd !== undefined

    if (needCalcFees) {
      const effectiveDetails =
        (payload.container_details as { type: string; qty: number }[] | undefined) ||
        (Array.isArray(existing?.container_details) && existing.container_details.length > 0
          ? existing.container_details
          : Array.isArray(existing?.container_types)
            ? normalizeContainerDetails(
                (existing.container_types as string[]).map(t => {
                  const arr = existing.container_types as string[]
                  return { type: t, qty: arr.filter(x => x === t).length }
                }).filter((v, i, a) => a.findIndex(x => x.type === v.type) === i)
              ).details
            : [])

      let rawGroups: unknown
      if (body.container_fees !== undefined) {
        rawGroups = body.container_fees
      } else if (Array.isArray(existing?.container_fees) && existing.container_fees.length > 0) {
        rawGroups = syncFeeGroups(effectiveDetails, existing.container_fees)
      } else if (isCreate) {
        rawGroups = undefined // 新单未传费用明细时按箱型默认价
      } else {
        // 历史老单据无明细：保留原 rmb_fee / usd_fee 总额
        rawGroups = buildLegacyFeeGroups(effectiveDetails, existing?.rmb_fee, existing?.usd_fee)
      }

      const declareRaw = body.declare_fee_usd !== undefined ? body.declare_fee_usd : existing?.declare_fee_usd
      const amendRaw = body.amend_declare_fee_usd !== undefined ? body.amend_declare_fee_usd : existing?.amend_declare_fee_usd
      const otherSurRaw = body.other_surcharge_usd !== undefined ? body.other_surcharge_usd : existing?.other_surcharge_usd
      const feeRes = buildServerFeeFields(rawGroups, effectiveDetails, declareRaw, amendRaw, otherSurRaw)
      if (feeRes.error) return { payload: {}, error: feeRes.error }

      payload.container_fees = feeRes.container_fees
      payload.rmb_fee = feeRes.rmb_fee
      payload.usd_fee = feeRes.usd_fee
      payload.declare_fee_usd = feeRes.declare_fee_usd
      payload.amend_declare_fee_usd = feeRes.amend_declare_fee_usd
      payload.other_surcharge_usd = feeRes.other_surcharge_usd
    }
  }

  return { payload }
}
