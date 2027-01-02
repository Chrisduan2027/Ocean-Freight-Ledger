import { NextResponse } from 'next/server'
import { requireSales } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import { COLLECT_STATUS, PAYMENT_STATUS } from '@/lib/constants'

/**
 * 批量修改收付款状态（第 32 条，仅业务员可用）
 * 安全约束：
 * - 只接收明确勾选的 id 列表，严格按 id 更新
 * - 只能改 payment_status（付款状态）和 collect_status（收款状态）
 * - 绝不修改 doc_status（单据状态）、费用金额、基础信息
 * - 已取消（cancelled）的单据自动跳过并返回跳过条数
 */
export async function POST(request: Request) {
  const { error } = await requireSales()
  if (error) return error

  const body = await request.json()
  const rawIds: unknown = body.ids
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    return NextResponse.json({ error: '请先勾选要修改的单据' }, { status: 400 })
  }
  if (rawIds.length > 1000) {
    return NextResponse.json({ error: '单次批量修改不能超过 1000 条' }, { status: 400 })
  }
  const ids = Array.from(new Set(rawIds.map(x => String(x || '').trim()).filter(Boolean)))
  if (ids.length === 0) return NextResponse.json({ error: '勾选的单据 ID 无效' }, { status: 400 })

  const hasPay = body.payment_status !== undefined && body.payment_status !== null && body.payment_status !== ''
  const hasCollect = body.collect_status !== undefined && body.collect_status !== null && body.collect_status !== ''
  if (!hasPay && !hasCollect) {
    return NextResponse.json({ error: '请至少选择一项要修改的付款状态或收款状态' }, { status: 400 })
  }

  const payload: Record<string, unknown> = {}
  if (hasPay) {
    if (!(PAYMENT_STATUS as readonly string[]).includes(String(body.payment_status))) {
      return NextResponse.json({ error: '付款状态无效' }, { status: 400 })
    }
    payload.payment_status = String(body.payment_status)
  }
  if (hasCollect) {
    if (!(COLLECT_STATUS as readonly string[]).includes(String(body.collect_status))) {
      return NextResponse.json({ error: '收款状态无效' }, { status: 400 })
    }
    payload.collect_status = String(body.collect_status)
  }

  const admin = getAdminClient()
  const { data: existing, error: fetchErr } = await admin
    .from('shipments')
    .select('id, doc_status')
    .in('id', ids)

  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 })

  const rows = existing || []
  const eligibleIds = rows.filter(r => r.doc_status !== 'cancelled').map(r => r.id)
  const skippedCancelledCount = rows.filter(r => r.doc_status === 'cancelled').length

  let updatedRows: unknown[] = []
  if (eligibleIds.length > 0) {
    payload.updated_at = new Date().toISOString()
    const { data: upd, error: updErr } = await admin
      .from('shipments')
      .update(payload)
      .in('id', eligibleIds)
      .select('id, payment_status, collect_status, doc_status, updated_at')
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 400 })
    updatedRows = upd || []
  }

  return NextResponse.json({
    updatedCount: updatedRows.length,
    skippedCancelledCount,
    updated: updatedRows,
  })
}
