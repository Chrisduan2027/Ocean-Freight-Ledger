import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { getSupabaseUrl, getSupabaseAnonKey } from '@/lib/auth'

export async function POST() {
  const pendingCookies: { name: string; value: string; options: Record<string, unknown> }[] = []
  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll: () => [],
      setAll(cookiesToSet) {
        cookiesToSet.forEach(c => pendingCookies.push(c))
      },
    },
  })

  await supabase.auth.signOut()

  const res = NextResponse.json({ ok: true })
  pendingCookies.forEach(({ name, value, options }) => res.cookies.set(name, value, options as never))
  // Also clear legacy fallback cookie names if any
  res.cookies.set('sb-access-token', '', { maxAge: 0, path: '/' })
  res.cookies.set('sb-refresh-token', '', { maxAge: 0, path: '/' })
  return res
}
