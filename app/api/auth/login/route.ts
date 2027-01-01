import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { getSupabaseUrl, getSupabaseAnonKey, usernameToEmail } from '@/lib/auth'
import { getAdminClient } from '@/lib/supabase'
import type { Role } from '@/lib/constants'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const username = String(body.username || '').trim().toLowerCase()
    const password = String(body.password || '')
    if (!username || !password) {
      return NextResponse.json({ error: '请输入用户名和密码' }, { status: 400 })
    }

    const pendingCookies: { name: string; value: string; options: Record<string, unknown> }[] = []
    const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      cookies: {
        getAll: () => [],
        setAll(cookiesToSet) {
          cookiesToSet.forEach(c => pendingCookies.push(c))
        },
      },
    })

    const { data, error } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(username),
      password,
    })

    if (error || !data?.user || !data?.session) {
      return NextResponse.json({ error: '用户名或密码错误' }, { status: 401 })
    }

    const admin = getAdminClient()
    const { data: profile } = await admin
      .from('profiles')
      .select('id, username, role, active')
      .eq('id', data.user.id)
      .maybeSingle()

    if (!profile) {
      // Fallback to user_metadata username if profile row wasn't created yet
      await admin.from('profiles').insert({
        id: data.user.id,
        username: (data.user.user_metadata?.username || username).toLowerCase(),
        role: 'operator',
        active: true,
      })
    }

    const finalProfile = profile || { username: username, role: 'operator' as Role, active: true }

    if (!finalProfile.active) {
      return NextResponse.json({ error: '该账号已被停用，请联系业务员管理员' }, { status: 403 })
    }

    const res = NextResponse.json({
      ok: true,
      username: finalProfile.username,
      role: finalProfile.role,
    })
    pendingCookies.forEach(({ name, value, options }) => res.cookies.set(name, value, options as never))
    return res
  } catch (e) {
    return NextResponse.json({ error: '登录服务异常：' + (e instanceof Error ? e.message : String(e)) }, { status: 500 })
  }
}
