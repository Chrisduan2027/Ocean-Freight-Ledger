'use client'

import { useState, useEffect } from 'react'
import { X } from 'lucide-react'

export interface Customer {
  id: string
  name: string
  contact: string | null
  phone: string | null
  email: string | null
  address: string | null
  status: 'active' | 'disabled'
}

export default function CustomerModal({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean
  initial?: Customer | null
  onClose: () => void
  onSaved: (customer: Customer) => void
}) {
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [status, setStatus] = useState<'active' | 'disabled'>('active')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setName(initial?.name || '')
      setContact(initial?.contact || '')
      setPhone(initial?.phone || '')
      setEmail(initial?.email || '')
      setAddress(initial?.address || '')
      setStatus(initial?.status || 'active')
      setError('')
    }
  }, [open, initial])

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!name.trim()) return setError('请填写客户名称')
    setSaving(true)
    try {
      const res = await fetch(initial ? `/api/customers/${initial.id}` : '/api/customers', {
        method: initial ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, contact, phone, email, address, status }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || '保存失败')
      } else {
        onSaved(data)
        onClose()
      }
    } catch {
      setError('网络错误，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-gray-900">{initial ? '编辑客户' : '新增客户'}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              客户名称 <span className="text-red-500">*</span>
            </label>
            <input type="text" value={name} onChange={e => setName(e.target.value)} className="input-field" required placeholder="如：深圳贸易公司" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">联系人</label>
              <input type="text" value={contact} onChange={e => setContact(e.target.value)} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">电话</label>
              <input type="text" value={phone} onChange={e => setPhone(e.target.value)} className="input-field" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">邮箱</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">地址</label>
            <input type="text" value={address} onChange={e => setAddress(e.target.value)} className="input-field" />
          </div>

          {initial && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">客户状态</label>
              <select value={status} onChange={e => setStatus(e.target.value as 'active' | 'disabled')} className="input-field">
                <option value="active">启用</option>
                <option value="disabled">停用（停用后新建发货单不再显示）</option>
              </select>
            </div>
          )}

          {error && <div className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</div>}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              取消
            </button>
            <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
