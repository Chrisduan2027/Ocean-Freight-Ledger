import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { getAdminClient } from './supabase'
import type { Role } from './constants'

export interface AuthContext {
  id: string
  username: string
  role: Role
}

export function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) throw new Error('缺少 NEXT_PUBLIC_SUPABASE_URL')
  return url
}

export function getSupabaseAnonKey(): string {
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!key) throw new Error('缺少 NEXT_PUBLIC_SUPABASE_ANON_KEY')
  return key
}

/** Browser-agnostic server client that reads/sets auth cookies via next/headers. */
export function createSessionClient() {
  const cookieStore = cookies()
  return createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component where cookies cannot be set; safe to ignore.
        }
      },
    },
  })
}

export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@tinshin.local`
}

export async function getProfileByAuthId(userId: string) {
  const admin = getAdminClient()
  const { data, error } = await admin
    .from('profiles')
    .select('id, username, role, active')
    .eq('id', userId)
    .maybeSingle()
  if (error || !data) return null
  return data as { id: string; username: string; role: Role; active: boolean }
}

export async function getAuthContext(): Promise<AuthContext | null> {
  try {
    const sessionClient = createSessionClient()
    const { data, error } = await sessionClient.auth.getUser()
    if (error || !data?.user) return null
    const profile = await getProfileByAuthId(data.user.id)
    if (!profile || !profile.active) return null
    return { id: profile.id, username: profile.username, role: profile.role }
  } catch {
    return null
  }
}

export async function requireAuth(): Promise<{ ctx: AuthContext; error?: undefined } | { ctx?: undefined; error: NextResponse }> {
  const ctx = await getAuthContext()
  if (!ctx) {
    return { error: NextResponse.json({ error: '请先登录' }, { status: 401 }) }
  }
  return { ctx }
}

export async function requireSales(): Promise<{ ctx: AuthContext; error?: undefined } | { ctx?: undefined; error: NextResponse }> {
  const auth = await requireAuth()
  if (auth.error) return { error: auth.error }
  if (auth.ctx.role !== 'sales') {
    return { error: NextResponse.json({ error: '无权限执行此操作（仅业务员可用）' }, { status: 403 }) }
  }
  return { ctx: auth.ctx }
}
