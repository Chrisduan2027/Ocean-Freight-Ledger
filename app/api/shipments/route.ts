import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import { buildShipmentPayload, shipmentSelectForRole } from '@/lib/shipments'
import { attachProfit } from '@/lib/profit'

export async function GET() {
  const { ctx, error } = await requireAuth()
  if (error) return error

  const admin = getAdminClient()
  const { data, error: dbError } = await admin
    .from('shipments')
    .select(shipmentSelectForRole(ctx.role))
    .order('created_at', { ascending: false })

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  const rows = (data || []).map(r => (ctx.role === 'sales' ? attachProfit(r) : r))
  return NextResponse.json(rows)
}

export async function POST(request: Request) {
  const { ctx, error } = await requireAuth()
  if (error) return error

  const body = await request.json()
  const { payload, error: vErr } = buildShipmentPayload(body, ctx.role, true)
  if (vErr) return NextResponse.json({ error: vErr }, { status: 400 })

  const admin = getAdminClient()

  // Verify customer exists and is active
  const { data: cust } = await admin.from('customers').select('id, status, contact').eq('id', payload.customer_id).maybeSingle()
  if (!cust) return NextResponse.json({ error: '所选客户不存在' }, { status: 400 })
  if (cust.status !== 'active') return NextResponse.json({ error: '所选客户已停用，不能新建发货单' }, { status: 400 })
  if (payload.customer_contact === undefined || payload.customer_contact === null) {
    payload.customer_contact = cust.contact || null
  }

  const { data, error: dbError } = await admin
    .from('shipments')
    .insert(payload)
    .select(shipmentSelectForRole(ctx.role))
    .single()

  if (dbError) {
    const msg = dbError.code === '23505' || /duplicate key/i.test(dbError.message)
      ? `提单号 ${payload.bl_number} 已存在，请核对后重新输入`
      : dbError.message
    return NextResponse.json({ error: msg }, { status: 400 })
  }
  return NextResponse.json(ctx.role === 'sales' ? attachProfit(data) : data, { status: 201 })
}
