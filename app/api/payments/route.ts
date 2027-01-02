import { NextResponse } from 'next/server'
import { requireSales } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import { buildPaymentInfoPayload } from '@/lib/shipments'
import { attachProfit } from '@/lib/profit'
import { FEE_STATUS } from '@/lib/constants'

const PAYMENT_LIST_SELECT =
  'id, bl_number, ship_name, customer_id, customer:customers(id,name), entry_date, ship_date, doc_status, payment_status, collect_status, fee_status, rmb_fee, usd_fee, pay_rmb_total, pay_usd_total, pay_rmb_other, pay_usd_other, pay_remark, pay_detail_remark, updated_at'

export async function GET() {
  const { error } = await requireSales()
  if (error) return error

  const admin = getAdminClient()
  const { data, error: dbError } = await admin
    .from('shipments')
    .select(PAYMENT_LIST_SELECT)
    .order('created_at', { ascending: false })

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json((data || []).map(r => attachProfit(r)))
}

export async function PATCH(request: Request) {
  const { error } = await requireSales()
  if (error) return error

  const body = await request.json()
  const id = body.id ? String(body.id).trim() : ''
  const blNumber = body.bl_number ? String(body.bl_number).trim() : ''
  if (!id && !blNumber) return NextResponse.json({ error: '缺少单据 ID 或提单号' }, { status: 400 })

  const admin = getAdminClient()
  let query = admin.from('shipments').select('id, bl_number, doc_status')
  query = id ? query.eq('id', id) : query.eq('bl_number', blNumber)
  const { data: existing, error: fetchErr } = await query.maybeSingle()
  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 })
  if (!existing) return NextResponse.json({ error: '发货单不存在' }, { status: 404 })

  if (existing.doc_status === 'cancelled') {
    return NextResponse.json({ error: '已取消的单据不能修改付款信息（如需处理请先在发货单中恢复状态）' }, { status: 400 })
  }

  const { payload, error: vErr } = buildPaymentInfoPayload(body, { includeStatus: true })
  if (vErr) return NextResponse.json({ error: vErr }, { status: 400 })
  if (body.fee_status !== undefined) {
    if (!(FEE_STATUS as readonly string[]).includes(String(body.fee_status))) {
      return NextResponse.json({ error: '费用状态无效' }, { status: 400 })
    }
    payload.fee_status = String(body.fee_status)
  }
  if (Object.keys(payload).length === 0) {
    return NextResponse.json({ error: '没有需要更新的付款字段' }, { status: 400 })
  }

  payload.updated_at = new Date().toISOString()

  const { data, error: dbError } = await admin
    .from('shipments')
    .update(payload)
    .eq('id', existing.id)
    .select(PAYMENT_LIST_SELECT)
    .maybeSingle()

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 400 })
  if (!data) return NextResponse.json({ error: '保存收付款信息失败' }, { status: 500 })
  return NextResponse.json(attachProfit(data))
}
