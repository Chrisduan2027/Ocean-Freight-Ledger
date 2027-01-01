import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'

const CUSTOMER_FIELDS = 'id, name, contact, phone, email, address, status, created_at, updated_at'

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const { error } = await requireAuth()
  if (error) return error

  const admin = getAdminClient()
  const { data, error: dbError } = await admin
    .from('customers')
    .select(CUSTOMER_FIELDS)
    .eq('id', params.id)
    .maybeSingle()

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: '客户不存在' }, { status: 404 })
  return NextResponse.json(data)
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { error } = await requireAuth()
  if (error) return error

  const body = await request.json()
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }

  if (body.name !== undefined) {
    const name = String(body.name || '').trim()
    if (!name) return NextResponse.json({ error: '客户名称不能为空' }, { status: 400 })
    updates.name = name
  }
  for (const key of ['contact', 'phone', 'email', 'address']) {
    if (body[key] !== undefined) {
      const s = body[key] === null ? '' : String(body[key]).trim()
      updates[key] = s === '' ? null : s
    }
  }
  if (body.status !== undefined) {
    if (body.status !== 'active' && body.status !== 'disabled') {
      return NextResponse.json({ error: '客户状态只能是启用或停用' }, { status: 400 })
    }
    updates.status = body.status
  }

  const admin = getAdminClient()
  const { data, error: dbError } = await admin
    .from('customers')
    .update(updates)
    .eq('id', params.id)
    .select(CUSTOMER_FIELDS)
    .single()

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json(data)
}

// 按需求：不提供删除接口，所有客户通过状态（启用/停用）管理
