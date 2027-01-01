import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getAuthContext, createSessionClient, getSupabaseUrl, getSupabaseAnonKey, usernameToEmail } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import { validatePassword } from '@/lib/constants'

export async function POST(request: Request) {
  const ctx = await getAuthContext()
  if (!ctx) return NextResponse.json({ error: '请先登录' }, { status: 401 })

  const body = await request.json()
  const currentPassword = String(body.currentPassword || '')
  const newPassword = String(body.newPassword || '')

  const pwdError = validatePassword(newPassword)
  if (pwdError) return NextResponse.json({ error: pwdError }, { status: 400 })
  if (!currentPassword) return NextResponse.json({ error: '请输入当前密码' }, { status: 400 })

  const email = usernameToEmail(ctx.username)

  // Verify current password without touching session cookies
  const verifyClient = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error } = await verifyClient.auth.signInWithPassword({ email, password: currentPassword })
  if (error) return NextResponse.json({ error: '当前密码不正确' }, { status: 400 })

  const admin = getAdminClient()
  const { error: updError } = await admin.auth.admin.updateUserById(ctx.id, { password: newPassword })
  if (updError) return NextResponse.json({ error: '密码修改失败：' + updError.message }, { status: 500 })

  // Supabase revokes existing sessions on password change.
  // Re-authenticate using the shared cookieStore-backed client so new session cookies are written last (no overwrite race).
  const sessionClient = createSessionClient()
  const { error: reAuthError } = await sessionClient.auth.signInWithPassword({ email, password: newPassword })
  if (reAuthError) {
    return NextResponse.json({ ok: true, reLogin: true })
  }

  return NextResponse.json({ ok: true, reLogin: false })
}
