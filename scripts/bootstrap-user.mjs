// 初始账号 / 密码重置脚本（服务端运行，使用 service_role key）
// 用法:
//   node scripts/bootstrap-user.mjs <用户名> <密码> <sales|operator>
// 例:
//   node scripts/bootstrap-user.mjs chris 'Admin@2027!' sales
// 会自动读取 .env.local 中的 NEXT_PUBLIC_SUPABASE_URL 与 SUPABASE_SERVICE_ROLE_KEY

import fs from 'fs'
import path from 'path'
import { createClient } from '@supabase/supabase-js'

function loadEnvLocal() {
  const p = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(p)) return
  for (const raw of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx === -1) continue
    const k = line.slice(0, idx).trim()
    let v = line.slice(idx + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (!process.env[k]) process.env[k] = v
  }
}

loadEnvLocal()

const [usernameArg, password, roleArg = 'sales'] = process.argv.slice(2)
const username = String(usernameArg || '').trim().toLowerCase()

function fail(msg) {
  console.error('错误：' + msg)
  process.exit(1)
}

if (!/^[a-z0-9_-]{2,32}$/.test(username)) fail('用户名需为 2-32 位字母/数字/下划线/短横线')
if (!roleArg || !['sales', 'operator'].includes(roleArg)) fail('角色必须是 sales 或 operator')
if (
  typeof password !== 'string' ||
  password.length < 8 ||
  !/[a-z]/.test(password) ||
  !/[A-Z]/.test(password) ||
  !/\d/.test(password) ||
  !/[^A-Za-z0-9]/.test(password)
) {
  fail('密码至少 8 位，且需包含大写字母、小写字母、数字和特殊字符')
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) fail('请在 .env.local 中配置 SUPABASE_SERVICE_ROLE_KEY')

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
const email = `${username}@tinshin.local`

const main = async () => {
  const { data: existing } = await admin.from('profiles').select('id, username').eq('username', username).maybeSingle()

  let userId
  if (existing) {
    userId = existing.id
    const { error } = await admin.auth.admin.updateUserById(userId, { password })
    if (error) fail('重置密码失败：' + error.message)
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { username, role: roleArg },
    })
    if (error || !data?.user) fail('创建 Auth 用户失败：' + (error?.message || '未知'))
    userId = data.user.id
  }

  const { error: upErr } = await admin.from('profiles').upsert(
    { id: userId, username, role: roleArg, active: true, updated_at: new Date().toISOString() },
    { onConflict: 'id' }
  )
  if (upErr) fail('写入 profiles 失败：' + upErr.message)

  console.log(`成功！用户名: ${username}，角色: ${roleArg === 'sales' ? '业务员' : '操作员'}（已激活）`)
}

main().catch(e => fail(e.message || String(e)))
