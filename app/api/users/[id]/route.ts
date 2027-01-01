import { NextResponse } from 'next/server'
import { requireSales } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import { validatePassword } from '@/lib/constants'

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const { ctx, error } = await requireSales()
  if (error) return error

  const targetId = params.id
  const body = await request.json()
  const admin = getAdminClient()

  const { data: target } = await admin
    .from('profiles')
    .select('id, username, role, active')
    .eq('id', targetId)
    .maybeSingle()

  if (!target) return NextResponse.json({ error: '用户不存在' }, { status: 404 })

  if (typeof body.active === 'boolean') {
    if (target.id === ctx.id && body.active === false) {
      return NextResponse.json({ error: '不能停用自己当前登录的账号' }, { status: 400 })
    }
  }
  if (body.role !== undefined) {
    if (body.role !== 'sales' && body.role !== 'operator') {
      return NextResponse.json({ error: '角色只能是业务员或操作员' }, { status: 400 })
    }
    if (target.id === ctx.id && body.role !== 'sales') {
      return NextResponse.json({ error: '不能将自己的角色改为操作员（否则将无法管理用户）' }, { status: 400 })
    }
  }

  if (body.password !== undefined && body.password !== '') {
    const pwd = String(body.password)
    const pErr = validatePassword(pwd)
    if (pErr) return NextResponse.json({ error: pErr }, { status: 400 })
    const { error: pwdError } = await admin.auth.admin.updateUserById(targetId, { password: pwd })
    if (pwdError) return NextResponse.json({ error: '重置密码失败：' + pwdError.message }, { status: 500 })
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (body.role !== undefined) updates.role = body.role
  if (typeof body.active === 'boolean') updates.active = body.active

  if (Object.keys(updates).length > 1) {
    const { data: updated, error: updErr } = await admin
      .from('profiles')
      .update(updates)
      .eq('id', targetId)
      .select('id, username, role, active, created_at')
      .single()
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 })

    if (body.role !== undefined) {
      await admin.auth.admin.updateUserById(targetId, { user_metadata: { role: body.role } })
    }
    return NextResponse.json(updated)
  }

  return NextResponse.json({ ok: true })
}
