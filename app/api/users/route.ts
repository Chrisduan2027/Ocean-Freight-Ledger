import { NextResponse } from 'next/server'
import { requireSales, usernameToEmail } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import { validatePassword, validateUsername } from '@/lib/constants'

export async function GET() {
  const { error } = await requireSales()
  if (error) return error

  const admin = getAdminClient()
  const { data, error: dbError } = await admin
    .from('profiles')
    .select('id, username, role, active, created_at')
    .order('created_at', { ascending: true })

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 })
  return NextResponse.json(data || [])
}

export async function POST(request: Request) {
  const { error } = await requireSales()
  if (error) return error

  const body = await request.json()
  const usernameRaw = String(body.username || '').trim()
  const password = String(body.password || '')
  const role = body.role === 'sales' ? 'sales' : body.role === 'operator' ? 'operator' : null

  const uErr = validateUsername(usernameRaw)
  if (uErr) return NextResponse.json({ error: uErr }, { status: 400 })
  if (!role) return NextResponse.json({ error: '请选择角色（业务员或操作员）' }, { status: 400 })
  const pErr = validatePassword(password)
  if (pErr) return NextResponse.json({ error: pErr }, { status: 400 })

  const username = usernameRaw.toLowerCase()
  const admin = getAdminClient()

  const { data: existing } = await admin.from('profiles').select('id').eq('username', username).maybeSingle()
  if (existing) return NextResponse.json({ error: '该用户名已存在' }, { status: 409 })

  const { data: authData, error: createError } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password,
    email_confirm: true,
    user_metadata: { username, role },
  })
  if (createError || !authData?.user) {
    return NextResponse.json({ error: '创建用户失败：' + (createError?.message || '未知错误') }, { status: 400 })
  }

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .insert({ id: authData.user.id, username, role, active: true })
    .select('id, username, role, active, created_at')
    .single()

  if (profileError) {
    // Roll back auth user so username isn't orphaned
    await admin.auth.admin.deleteUser(authData.user.id)
    return NextResponse.json({ error: '写入用户资料失败：' + profileError.message }, { status: 500 })
  }

  return NextResponse.json(profile, { status: 201 })
}
