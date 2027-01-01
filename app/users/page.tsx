'use client'

import { useState, useEffect, useCallback } from 'react'
import { UserPlus, KeyRound, RefreshCw, Copy, Ban, CheckCircle, ShieldAlert, X } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'
import { ROLE_LABELS, PASSWORD_RULE_TEXT, USERNAME_RULE_TEXT, type Role } from '@/lib/constants'

interface UserRow {
  id: string
  username: string
  role: Role
  active: boolean
  created_at: string
}

function generateStrongPassword(length = 12): string {
  const lowers = 'abcdefghijkmnopqrstuvwxyz'
  const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const digits = '23456789'
  const specials = '!@#$%&*'
  const all = lowers + uppers + digits + specials
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)]
  const chars = [pick(lowers), pick(uppers), pick(digits), pick(specials)]
  while (chars.length < length) chars.push(pick(all))
  // shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

export default function UsersPage() {
  const { user: currentUser, loading: authLoading } = useAuth()
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)

  const [createOpen, setCreateOpen] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<Role>('operator')
  const [createdInfo, setCreatedInfo] = useState<{ username: string; password: string } | null>(null)

  const [resetTarget, setResetTarget] = useState<UserRow | null>(null)
  const [resetPassword, setResetPassword] = useState('')

  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchUsers = useCallback(async () => {
    const res = await fetch('/api/users', { cache: 'no-store' })
    if (res.ok) {
      setUsers(await res.json())
    } else {
      const d = await res.json()
      setError(d.error || '加载用户失败')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (currentUser?.role === 'sales') fetchUsers()
  }, [currentUser, fetchUsers])

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AppHeader title="用户管理" />
        <main className="max-w-5xl mx-auto px-4 py-12 text-center text-gray-500">加载中...</main>
      </div>
    )
  }

  if (currentUser?.role !== 'sales') {
    return (
      <div className="min-h-screen bg-gray-50">
        <AppHeader title="用户管理" />
        <main className="max-w-5xl mx-auto px-4 py-12 text-center">
          <div className="card p-10 max-w-md mx-auto">
            <ShieldAlert className="w-12 h-12 text-orange-500 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-gray-900 mb-2">无权限访问</h2>
            <p className="text-sm text-gray-500">用户管理仅对业务员开放。</p>
          </div>
        </main>
      </div>
    )
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newUsername, password: newPassword, role: newRole }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || '创建失败')
      } else {
        setCreatedInfo({ username: data.username, password: newPassword })
        setNewUsername('')
        setNewPassword('')
        setNewRole('operator')
        fetchUsers()
      }
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetTarget) return
    setError('')
    setSaving(true)
    try {
      const res = await fetch(`/api/users/${resetTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: resetPassword }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || '重置失败')
      } else {
        alert(`已重置「${resetTarget.username}」的密码，请将新密码告知本人`)
        setResetTarget(null)
        setResetPassword('')
      }
    } finally {
      setSaving(false)
    }
  }

  const updateUser = async (u: UserRow, updates: Record<string, unknown>, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return
    const res = await fetch(`/api/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    })
    const data = await res.json()
    if (!res.ok) {
      alert(data.error || '操作失败')
    } else {
      fetchUsers()
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="用户管理" backHref="/" />

      <main className="max-w-5xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-5">
          <p className="text-sm text-gray-600">共 {users.length} 个用户 · 停用后的账号将立即无法登录系统</p>
          <button
            onClick={() => {
              setError('')
              setCreatedInfo(null)
              setNewPassword(generateStrongPassword())
              setCreateOpen(true)
            }}
            className="btn-primary flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            新增用户
          </button>
        </div>

        {error && !createOpen && !resetTarget && (
          <div className="mb-4 text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</div>
        )}

        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-gray-500">加载中...</div>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500">用户名</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500">角色</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500">状态</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500">创建时间</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map(u => {
                  const isSelf = u.id === currentUser.id
                  return (
                    <tr key={u.id} className={`${!u.active ? 'bg-gray-50/60 text-gray-400' : ''} hover:bg-gray-50`}>
                      <td className="px-5 py-3.5 text-sm font-medium">
                        {u.username}
                        {isSelf && <span className="ml-2 text-xs text-primary-600 bg-primary-50 px-1.5 py-0.5 rounded">当前登录</span>}
                      </td>
                      <td className="px-5 py-3.5 text-sm">
                        <select
                          value={u.role}
                          disabled={isSelf}
                          onChange={e => updateUser(u, { role: e.target.value }, `确定将「${u.username}」的角色改为${ROLE_LABELS[e.target.value as Role]}吗？`)}
                          className="border border-gray-200 rounded-md px-2 py-1 text-xs bg-white disabled:bg-gray-100 disabled:text-gray-500"
                        >
                          <option value="sales">业务员</option>
                          <option value="operator">操作员</option>
                        </select>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex px-2 py-0.5 text-xs rounded-full ${u.active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>
                          {u.active ? '启用' : '已停用'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-500">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString('zh-CN') : '-'}
                      </td>
                      <td className="px-5 py-3.5 text-sm whitespace-nowrap">
                        <button
                          onClick={() => {
                            setResetTarget(u)
                            setResetPassword(generateStrongPassword())
                            setError('')
                          }}
                          className="text-primary-600 hover:underline inline-flex items-center gap-1 mr-4"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          重置密码
                        </button>
                        {!isSelf && (
                          <button
                            onClick={() =>
                              updateUser(
                                u,
                                { active: !u.active },
                                u.active ? `确定停用「${u.username}」吗？停用后将无法登录。` : `确定重新启用「${u.username}」吗？`
                              )
                            }
                            className={u.active ? 'text-orange-600 hover:underline inline-flex items-center gap-1' : 'text-green-600 hover:underline inline-flex items-center gap-1'}
                          >
                            {u.active ? <Ban className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
                            {u.active ? '停用' : '启用'}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>

      {/* 新增用户弹窗 */}
      {createOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold">新增用户</h3>
              <button onClick={() => setCreateOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdInfo ? (
              <div className="space-y-4">
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-sm text-green-800">
                  用户创建成功！请将以下账号信息发给本人（关闭后密码不再显示）：
                </div>
                <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
                  <div>
                    <span className="text-gray-500">用户名：</span>
                    <span className="font-semibold">{createdInfo.username}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-gray-500">初始密码：</span>
                      <span className="font-mono font-semibold">{createdInfo.password}</span>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(createdInfo.password)
                        alert('密码已复制')
                      }}
                      className="text-primary-600 flex items-center gap-1 text-xs"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      复制密码
                    </button>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setCreatedInfo(null)
                    }}
                    className="btn-secondary"
                  >
                    继续新增
                  </button>
                  <button onClick={() => setCreateOpen(false)} className="btn-primary">
                    完成
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">用户名 *</label>
                  <input type="text" value={newUsername} onChange={e => setNewUsername(e.target.value)} className="input-field" required placeholder="如 zhangsan" />
                  <p className="text-xs text-gray-500 mt-1">{USERNAME_RULE_TEXT}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">角色 *</label>
                  <select value={newRole} onChange={e => setNewRole(e.target.value as Role)} className="input-field">
                    <option value="operator">操作员（隐藏费用、支付、收款字段）</option>
                    <option value="sales">业务员（全部字段 + 用户管理）</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-sm font-medium text-gray-700">初始密码 *</label>
                    <button type="button" onClick={() => setNewPassword(generateStrongPassword())} className="text-xs text-primary-600 flex items-center gap-1">
                      <RefreshCw className="w-3 h-3" />
                      随机生成
                    </button>
                  </div>
                  <input
                    type="text"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="input-field font-mono"
                    required
                    autoComplete="off"
                  />
                  <p className="text-xs text-gray-500 mt-1">{PASSWORD_RULE_TEXT}</p>
                </div>

                {error && <div className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</div>}

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
                    取消
                  </button>
                  <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
                    {saving ? '创建中...' : '创建用户'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 重置密码弹窗 */}
      {resetTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold">重置密码：{resetTarget.username}</h3>
              <button onClick={() => setResetTarget(null)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-medium text-gray-700">新密码</label>
                  <button type="button" onClick={() => setResetPassword(generateStrongPassword())} className="text-xs text-primary-600 flex items-center gap-1">
                    <RefreshCw className="w-3 h-3" />
                    随机生成
                  </button>
                </div>
                <input type="text" value={resetPassword} onChange={e => setResetPassword(e.target.value)} className="input-field font-mono" required autoComplete="off" />
                <p className="text-xs text-gray-500 mt-1">{PASSWORD_RULE_TEXT}</p>
              </div>
              {error && <div className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</div>}
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setResetTarget(null)} className="btn-secondary">
                  取消
                </button>
                <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
                  {saving ? '提交中...' : '确认重置'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
