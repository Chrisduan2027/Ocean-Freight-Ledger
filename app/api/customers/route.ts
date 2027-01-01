import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'

const CUSTOMER_FIELDS = 'id, name, contact, phone, email, address, status, created_at, updated_at'

export async function GET(request: Request) {
  const { error } = await requireAuth()
  if (error) return error

  const { searchParams } = new URL(request.url)
  const activeOnly = searchParams.get('active') === '1'

  const admin = getAdminClient()
  let query = admin.from('customers').select(CUSTOMER_FIELDS).order('name', { ascending: true })
  if (activeOnly) query = query.eq('status', 'active')

  const { data, error: dbError } = await query
  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json(data || [])
}

export async function POST(request: Request) {
  const { error } = await requireAuth()
  if (error) return error

  const body = await request.json()
  const name = String(body.name || '').trim()
  if (!name) return NextResponse.json({ error: '客户名称不能为空' }, { status: 400 })
  if (name.length > 200) return NextResponse.json({ error: '客户名称过长' }, { status: 400 })

  const status = body.status === 'disabled' ? 'disabled' : 'active'
  const payload = {
    name,
    contact: strOrNull(body.contact),
    phone: strOrNull(body.phone),
    email: strOrNull(body.email),
    address: strOrNull(body.address),
    status,
  }

  const admin = getAdminClient()
  const { data, error: dbError } = await admin
    .from('customers')
    .insert(payload)
    .select(CUSTOMER_FIELDS)
    .single()

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

function strOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}
