import { COLLECT_STATUS, DOC_STATUS, FEE_STATUS, PAYMENT_STATUS, normalizeContainerDetails } from './constants'
import { buildInitialFeeState, buildServerFeeFields, round2 } from './fees'
import type { Role } from './constants'

export const BASE_SHIPMENT_COLUMNS =
  'id, bl_number, ship_name, ship_owner, customer_id, entry_date, ship_date, destination, product_name, issue_type, load_type, operator, doc_status, container_types, container_details, customer_contact, manifest_qty, bl_qty, customs_declared, customs_qty, is_stuffed, yard_address, is_factory_stuff, factory_address, remark, created_at, updated_at'

export const SALES_ONLY_COLUMNS =
  'payment_status, collect_status, fee_status, rmb_fee, usd_fee, declare_fee_usd, amend_declare_fee_usd, other_surcharge_usd, container_fees, per_bl_rmb_fees, pay_rmb_total, pay_usd_total, pay_rmb_other, pay_usd_other, pay_remark, pay_detail_remark'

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
 * 付款信息字段构建（供发货单财务保存与「付款管理」独立接口共用）。
 * 提单号由发货单本身提供（bl_number 唯一），不在这里修改，保证一提单号一份付款信息。
 */
export function buildPaymentInfoPayload(
  body: Record<string, unknown>,
  opts: { includeStatus?: boolean } = {}
): { payload: Record<string, unknown>; error?: string } {
  const { includeStatus = true } = opts
  const payload: Record<string, unknown> = {}

  if (includeStatus && body.collect_status !== undefined) {
    if (!(COLLECT_STATUS as readonly string[]).includes(String(body.collect_status))) {
      return { payload: {}, error: '收款状态无效' }
    }
    payload.collect_status = body.collect_status
  }

  if (includeStatus && body.payment_status !== undefined) {
    if (!(PAYMENT_STATUS as readonly string[]).includes(String(body.payment_status))) {
      return { payload: {}, error: '付款状态无效' }
    }
    payload.payment_status = body.payment_status
  }

  for (const [key, label] of [
    ['pay_rmb_total', '人民币总价'],
    ['pay_usd_total', '美元总价'],
    ['pay_rmb_other', '人民币其他'],
    ['pay_usd_other', '美元其他'],
  ] as const) {
    if (body[key] !== undefined) {
      if (body[key] === null || body[key] === '') {
        payload[key] = null
      } else {
        const n = Number(body[key])
        if (!Number.isFinite(n) || n < 0 || n > 999999999999) {
          return { payload: {}, error: `${label}必须是非负数字` }
        }
        payload[key] = round2(n)
      }
    }
  }

  for (const key of ['pay_remark', 'pay_detail_remark'] as const) {
    const val = optionalStr(body[key])
    if (val !== undefined) payload[key] = val
  }

  return { payload }
}

/**
 * Build insert/update payload according to role.
 *
 * 权限与流转规则（第 24～26 条确认版）：
 * - 操作员：永远不可读/写任何财务字段（费用、费用状态、付款信息、付款/收款状态）。
 * - 状态按钮与手工下拉共存（前端传 status_action + manual_doc_status + unlock_basic）：
 *   - status_action = 'submit' → 单据状态固定为 'completed'（完成）
 *   - status_action = 'save'：
 *       · 若 manual_doc_status 有值（手动改过下拉框）→ 按 manual_doc_status 保存（如已取消）
 *       · 否则若业务员在「完成」单据上纯财务保存（未解锁维护）→ 保持 'completed'
 *       · 其他情况 → 'processing'（处理中）
 *   - status_action = 'finance'（第 28 条「提交财务数据」）：
 *       · 强制只保存财务/付款字段，绝不修改 doc_status（即使客户端传了 doc_status / manual_doc_status 也忽略）
 *       · 同时绝不修改任何基础信息字段
 * - 基础信息可写条件：
 *   - 新建时均可写；
 *   - 编辑时：操作员对「待处理/处理中」默认可写；其余情况（含业务员改基础信息、完成后改基础信息）
 *     需 unlock_basic=true 或手动把状态切到「处理中/待处理」（前端「维护基础信息」按钮会带上）。
 * - 财务信息可写条件（仅业务员）：新建时、或原单据为「完成」、或解锁维护（unlock_basic=true）时。
 *   未授权字段一律忽略不写库（与原有操作员费用字段隔离策略一致）。
 */
export function buildShipmentPayload(
  body: Record<string, unknown>,
  role: Role,
  isCreate: boolean,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  existing?: Record<string, any> | null
): { payload: Record<string, unknown>; error?: string } {
  const payload: Record<string, unknown> = {}

  // ---- 状态与解锁参数解析 ----
  const statusAction =
    body.status_action === 'submit' || body.status_action === 'save' || body.status_action === 'finance'
      ? body.status_action
      : undefined
  const isFinanceOnly = statusAction === 'finance'

  let manualDocStatus: string | undefined
  if (!isFinanceOnly && body.manual_doc_status !== undefined && body.manual_doc_status !== null && body.manual_doc_status !== '') {
    const ms = String(body.manual_doc_status)
    if (!(DOC_STATUS as readonly string[]).includes(ms)) return { payload: {}, error: '单据状态无效' }
    manualDocStatus = ms
  }
  const unlockBasic = !isFinanceOnly && (toBool(body.unlock_basic) || manualDocStatus === 'processing' || manualDocStatus === 'pending')

  let nextDocStatus: string = String(existing?.doc_status ?? 'pending')
  if (!isFinanceOnly) {
    if (statusAction === 'submit') {
      nextDocStatus = 'completed'
    } else if (manualDocStatus) {
      nextDocStatus = manualDocStatus
    } else if (statusAction === 'save') {
      if (!isCreate && role === 'sales' && existing?.doc_status === 'completed') {
        nextDocStatus = 'completed'
      } else {
        nextDocStatus = 'processing'
      }
    } else {
      nextDocStatus = String(body.doc_status ?? existing?.doc_status ?? (isCreate ? 'pending' : 'processing'))
    }
    if (!(DOC_STATUS as readonly string[]).includes(nextDocStatus)) {
      return { payload: {}, error: '单据状态无效' }
    }
  }

  const existingStatus = String(existing?.doc_status || '')
  const basicEditable = (() => {
    if (isFinanceOnly) return false
    if (isCreate) return true
    if (existingStatus === 'cancelled') return unlockBasic
    if (role === 'operator') {
      return existingStatus === 'pending' || existingStatus === 'processing' || unlockBasic
    }
    return unlockBasic
  })()
  // 财务独立提交（status_action='finance'）时，业务员在「完成」单据或已解锁维护模式下可写财务
  const financeEditable = isFinanceOnly
    ? !isCreate && (existingStatus === 'completed' || toBool(body.unlock_basic))
    : isCreate || existingStatus === 'completed' || unlockBasic

  // ---- 基础信息字段（无权限时整体忽略） ----
  if (basicEditable) {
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

    if (isCreate || body.container_details !== undefined) {
      const { details, types, error } = normalizeContainerDetails(body.container_details)
      if (error) return { payload: {}, error }
      payload.container_details = details
      payload.container_types = types
    }
  }

  if (!isFinanceOnly && (isCreate || statusAction || manualDocStatus || body.doc_status !== undefined)) {
    payload.doc_status = nextDocStatus
  }

  // ---- 财务字段（仅业务员可见可写；无权限时整体忽略） ----
  if (role === 'sales' && (isCreate || financeEditable)) {
    if (body.fee_status !== undefined) {
      if (!(FEE_STATUS as readonly string[]).includes(String(body.fee_status))) {
        return { payload: {}, error: '费用状态无效' }
      }
      payload.fee_status = body.fee_status
    } else if (isCreate) {
      payload.fee_status = 'processing'
    }

    // 付款信息 + 收付款状态（新建时统一在最后强制默认未支付/未收款）
    const payRes = buildPaymentInfoPayload(body, { includeStatus: !isCreate })
    if (payRes.error) return { payload: {}, error: payRes.error }
    Object.assign(payload, payRes.payload)

    const needCalcFees =
      isCreate ||
      body.container_fees !== undefined ||
      body.per_bl_rmb_fees !== undefined ||
      (basicEditable && payload.container_details !== undefined) ||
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

      // 回退基准：与前端初始化同一套 buildInitialFeeState（未定价单给默认价；已存明细保留原值）
      const fallbackBase = isCreate
        ? buildInitialFeeState(null)
        : buildInitialFeeState({
            container_details: effectiveDetails,
            container_fees: existing?.container_fees,
            per_bl_rmb_fees: existing?.per_bl_rmb_fees,
            rmb_fee: existing?.rmb_fee,
          })

      const rawGroups = body.container_fees !== undefined ? body.container_fees : fallbackBase.feeGroups
      const rawPerBl = body.per_bl_rmb_fees !== undefined ? body.per_bl_rmb_fees : fallbackBase.perBlRmb

      const declareRaw = body.declare_fee_usd !== undefined ? body.declare_fee_usd : existing?.declare_fee_usd
      const amendRaw = body.amend_declare_fee_usd !== undefined ? body.amend_declare_fee_usd : existing?.amend_declare_fee_usd
      const otherSurRaw = body.other_surcharge_usd !== undefined ? body.other_surcharge_usd : existing?.other_surcharge_usd
      const feeRes = buildServerFeeFields(rawGroups, effectiveDetails, declareRaw, amendRaw, otherSurRaw, rawPerBl)
      if (feeRes.error) return { payload: {}, error: feeRes.error }

      payload.container_fees = feeRes.container_fees
      payload.per_bl_rmb_fees = feeRes.per_bl_rmb_fees
      payload.rmb_fee = feeRes.rmb_fee
      payload.usd_fee = feeRes.usd_fee
      payload.declare_fee_usd = feeRes.declare_fee_usd
      payload.amend_declare_fee_usd = feeRes.amend_declare_fee_usd
      payload.other_surcharge_usd = feeRes.other_surcharge_usd
    }
  }

  // 新建时严格默认：付款状态=未付款、收款状态=未收款（不受传入值影响）
  if (role === 'sales' && isCreate) {
    payload.payment_status = 'unpaid'
    payload.collect_status = 'uncollected'
  }

  return { payload }
}
