import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { getSupabaseUrl, getSupabaseAnonKey } from '@/lib/auth'

export async function POST(request: Request) {
  const cookieStore = cookies()
  const pendingCookies: { name: string; value: string; options: Record<string, unknown> }[] = []

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(c => pendingCookies.push(c))
      },
    },
  })

  // 尝试让 Supabase Auth 服务端注销（吊销 refresh token）；即使失败也必须清掉浏览器 Cookie
  try {
    await supabase.auth.signOut()
  } catch {
    // ignore network/revoke errors; always clear cookies below
  }

  const res = NextResponse.json({ ok: true })

  const clearOpts = { path: '/', maxAge: 0, expires: new Date(0), sameSite: 'lax' as const }

  // 1. 应用 Supabase SSR 发出的删除 Cookie 指令
  pendingCookies.forEach(({ name, value, options }) => {
    res.cookies.set(name, value, { ...(options as Record<string, unknown>), path: '/', maxAge: 0 } as never)
  })

  // 2. 兜底：遍历当前请求中的所有 sb- 开头的 Cookie（含 .0/.1 分片和 code-verifier）强制清空
  const cookieHeader = request.headers.get('cookie') || ''
  const names = new Set<string>()
  cookieStore.getAll().forEach(c => names.add(c.name))
  cookieHeader.split(';').forEach(part => {
    const idx = part.indexOf('=')
    if (idx > 0) {
      const n = part.slice(0, idx).trim()
      if (n.startsWith('sb-')) names.add(n)
    }
  })

  names.forEach(name => {
    if (name.startsWith('sb-') || name === 'sb-access-token' || name === 'sb-refresh-token') {
      res.cookies.set(name, '', { ...clearOpts, httpOnly: true })
    }
  })

  // 确保老格式 cookie 也被清理
  res.cookies.set('sb-access-token', '', clearOpts)
  res.cookies.set('sb-refresh-token', '', clearOpts)

  return res
}
