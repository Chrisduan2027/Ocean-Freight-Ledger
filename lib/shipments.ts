import { COLLECT_STATUS, DOC_STATUS, PAYMENT_STATUS, normalizeContainerDetails } from './constants'
import type { Role } from './constants'

export const BASE_SHIPMENT_COLUMNS =
  'id, bl_number, ship_name, ship_owner, customer_id, entry_date, ship_date, destination, product_name, issue_type, load_type, operator, doc_status, container_types, container_details, remark, created_at, updated_at'

export const SALES_ONLY_COLUMNS = 'payment_status, collect_status, rmb_fee, usd_fee'

export function shipmentSelectForRole(role: Role): string {
  const base = `${BASE_SHIPMENT_COLUMNS}, customer:customers(id,name,status)`
  if (role === 'sales') return `${BASE_SHIPMENT_COLUMNS}, ${SALES_ONLY_COLUMNS}, customer:customers(id,name,status)`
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

function optionalMoney(v: unknown): number | null | undefined | 'INVALID' {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0 || n > 999999999999) return 'INVALID'
  return Math.round(n * 100) / 100
}

/**
 * Build insert/update payload according to role.
 * Operator can never set payment_status / collect_status / rmb_fee / usd_fee.
 * On create, payment & collect status are always default ('unpaid' / 'uncollected').
 */
export function buildShipmentPayload(
  body: Record<string, unknown>,
  role: Role,
  isCreate: boolean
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

  for (const key of ['ship_owner', 'destination', 'product_name', 'issue_type', 'load_type', 'operator', 'remark']) {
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

  if (isCreate || body.container_details !== undefined) {
    const { details, types, error } = normalizeContainerDetails(body.container_details)
    if (error) return { payload: {}, error }
    payload.container_details = details
    payload.container_types = types
  }

  // Money & payment/collect fields: sales only
  if (role === 'sales') {
    if (isCreate) {
      payload.payment_status = 'unpaid'
      payload.collect_status = 'uncollected'
      for (const key of ['rmb_fee', 'usd_fee']) {
        const m = optionalMoney(body[key])
        if (m === 'INVALID') return { payload: {}, error: `${key === 'rmb_fee' ? 'RMB 费用' : 'USD 费用'}必须是非负数字` }
        payload[key] = m ?? null
      }
    } else {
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
      for (const key of ['rmb_fee', 'usd_fee']) {
        const m = optionalMoney(body[key])
        if (m === 'INVALID') return { payload: {}, error: `${key === 'rmb_fee' ? 'RMB 费用' : 'USD 费用'}必须是非负数字` }
        if (m !== undefined) payload[key] = m
      }
    }
  }

  return { payload }
}
