import { createClient, SupabaseClient } from '@supabase/supabase-js'

let adminClient: SupabaseClient | null = null

/**
 * Server-only Supabase admin client (bypasses RLS).
 * NEVER import this in a client component and NEVER expose SUPABASE_SERVICE_ROLE_KEY to the browser.
 */
export function getAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error('缺少服务端环境变量 SUPABASE_SERVICE_ROLE_KEY，请在 Vercel / .env.local 中配置')
  }
  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  }
  return adminClient
}
