import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'

export async function GET() {
  const { ctx, error } = await requireAuth()
  if (error) return error

  const admin = getAdminClient()

  const shipCols =
    ctx.role === 'sales'
      ? 'bl_number, entry_date, doc_status, collect_status, payment_status, rmb_fee, usd_fee, container_types, container_details, destination, customer_id, customer:customers(name)'
      : 'bl_number, entry_date, doc_status, container_types, container_details, destination, customer_id, customer:customers(name)'

  const [shipRes, custRes] = await Promise.all([
    admin.from('shipments').select(shipCols),
    admin.from('customers').select('id, status'),
  ])

  if (shipRes.error) return NextResponse.json({ error: shipRes.error.message }, { status: 500 })
  if (custRes.error) return NextResponse.json({ error: custRes.error.message }, { status: 500 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const shipments: any[] = shipRes.data || []
  const customers: { id: string; status: string }[] = custRes.data || []

  const now = new Date()
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const monthShipments = shipments.filter(s => String(s.entry_date || '').startsWith(ym))
  const activeShipments = shipments.filter(s => s.doc_status !== 'cancelled')
  const monthActive = monthShipments.filter(s => s.doc_status !== 'cancelled')

  const pendingCount = activeShipments.filter(s => s.doc_status === 'pending' || s.doc_status === 'processing').length
  const activeCustomers = customers.filter(c => c.status !== 'disabled').length

  // Monthly trend (last 6 months including current)
  const monthlyTrend: { month: string; count: number }[] = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    monthlyTrend.push({
      month: `${d.getMonth() + 1}月`,
      count: activeShipments.filter(s => String(s.entry_date || '').startsWith(key)).length,
    })
  }

  // Top customers
  const custMap: Record<string, { name: string; count: number }> = {}
  for (const s of activeShipments) {
    const name = s.customer?.name || '未知客户'
    custMap[name] = custMap[name] || { name, count: 0 }
    custMap[name].count += 1
  }
  const customerTop = Object.values(custMap).sort((a, b) => b.count - a.count).slice(0, 8)

  // Destination distribution
  const destMap: Record<string, number> = {}
  for (const s of activeShipments) {
    const d = s.destination || '未填写'
    destMap[d] = (destMap[d] || 0) + 1
  }
  const destinationDist = Object.entries(destMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)

  // Container type totals (sum quantities)
  const contMap: Record<string, number> = {}
  for (const s of activeShipments) {
    if (Array.isArray(s.container_details) && s.container_details.length > 0) {
      for (const d of s.container_details) contMap[d.type] = (contMap[d.type] || 0) + Number(d.qty || 0)
    } else if (Array.isArray(s.container_types)) {
      for (const t of s.container_types) contMap[t] = (contMap[t] || 0) + 1
    }
  }
  const containerDist = Object.entries(contMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const base: Record<string, any> = {
    monthCount: monthActive.length,
    totalCount: activeShipments.length,
    pendingCount,
    activeCustomers,
    monthlyTrend,
    customerTop,
    destinationDist,
    containerDist,
  }

  if (ctx.role === 'sales') {
    const rmbMonth = monthActive.reduce((s, r) => s + Number(r.rmb_fee || 0), 0)
    const usdMonth = monthActive.reduce((s, r) => s + Number(r.usd_fee || 0), 0)
    const uncollectedList = activeShipments.filter(s => s.collect_status !== 'collected')
    base.rmbMonth = Math.round(rmbMonth * 100) / 100
    base.usdMonth = Math.round(usdMonth * 100) / 100
    base.uncollectedCount = uncollectedList.length
  }

  return NextResponse.json(base)
}
