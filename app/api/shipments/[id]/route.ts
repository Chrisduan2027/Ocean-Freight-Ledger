import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import { buildShipmentPayload, shipmentSelectForRole } from '@/lib/shipments'
import { attachProfit } from '@/lib/profit'

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const { ctx, error } = await requireAuth()
  if (error) return error

  const admin = getAdminClient()
  const { data, error: dbError } = await admin
    .from('shipments')
    .select(shipmentSelectForRole(ctx.role))
    .eq('id', params.id)
    .maybeSingle()

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: '发货单不存在' }, { status: 404 })
  return NextResponse.json(ctx.role === 'sales' ? attachProfit(data) : data)
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { ctx, error } = await requireAuth()
  if (error) return error

  const body = await request.json()
  const admin = getAdminClient()

  const { data: existing, error: fetchErr } = await admin.from('shipments').select('*').eq('id', params.id).maybeSingle()
  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 })
  if (!existing) return NextResponse.json({ error: '发货单不存在' }, { status: 404 })

  const { payload, error: vErr } = buildShipmentPayload(body, ctx.role, false, existing)
  if (vErr) return NextResponse.json({ error: vErr }, { status: 400 })

  // Only require active customer when switching to a different customer
  if (payload.customer_id !== undefined && payload.customer_id !== existing.customer_id) {
    const { data: cust } = await admin.from('customers').select('id, status').eq('id', payload.customer_id).maybeSingle()
    if (!cust) return NextResponse.json({ error: '所选客户不存在' }, { status: 400 })
    if (cust.status !== 'active') return NextResponse.json({ error: '所选客户已停用，不能关联新的发货单（原客户不变）' }, { status: 400 })
  }

  payload.updated_at = new Date().toISOString()

  const { data, error: dbError } = await admin
    .from('shipments')
    .update(payload)
    .eq('id', params.id)
    .select(shipmentSelectForRole(ctx.role))
    .maybeSingle()

  if (dbError) {
    const msg = dbError.code === '23505' || /duplicate key/i.test(dbError.message)
      ? `提单号 ${payload.bl_number} 已存在`
      : dbError.message
    return NextResponse.json({ error: msg }, { status: 400 })
  }
  if (!data) return NextResponse.json({ error: '保存失败' }, { status: 500 })
  return NextResponse.json(ctx.role === 'sales' ? attachProfit(data) : data)
}

// 按需求：不提供删除接口，所有单据通过单据状态（含“已取消”）管理
