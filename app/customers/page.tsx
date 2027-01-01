'use client'

import { useState, useEffect, useCallback } from 'react'
import { Plus, Search, Phone, Mail, MapPin, Pencil, Ban, CheckCircle, Download } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import CustomerModal, { type Customer } from '@/components/CustomerModal'
import { STATUS_CONFIG } from '@/lib/constants'
import { downloadCsv, todayFilename } from '@/lib/export'

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)

  const fetchCustomers = useCallback(async () => {
    try {
      const res = await fetch('/api/customers', { cache: 'no-store' })
      if (res.ok) setCustomers(await res.json())
    } catch (e) {
      console.error('Failed to fetch customers:', e)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  const toggleStatus = async (c: Customer) => {
    const next = c.status === 'active' ? 'disabled' : 'active'
    const label = next === 'disabled' ? '停用' : '启用'
    if (!confirm(`确定要${label}客户「${c.name}」吗？`)) return
    const res = await fetch(`/api/customers/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    })
    if (res.ok) {
      fetchCustomers()
    } else {
      const d = await res.json()
      alert(d.error || `${label}失败`)
    }
  }

  const filteredCustomers = customers.filter(c => {
    const matchStatus = statusFilter === 'all' || c.status === statusFilter
    const kw = searchTerm.toLowerCase()
    const matchKw =
      c.name?.toLowerCase().includes(kw) ||
      c.contact?.toLowerCase().includes(kw) ||
      c.phone?.toLowerCase().includes(kw)
    return matchStatus && matchKw
  })

  const handleExport = () => {
    const headers = ['客户名称', '联系人', '电话', '邮箱', '地址', '状态']
    const rows = filteredCustomers.map(c => [
      c.name,
      c.contact || '',
      c.phone || '',
      c.email || '',
      c.address || '',
      c.status === 'active' ? '启用' : '停用',
    ])
    downloadCsv(todayFilename('客户列表'), headers, rows)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="客户管理" />

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="搜索客户名称、联系人、电话..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="input-field pl-10"
              />
            </div>
            <div className="flex rounded-lg border border-gray-200 bg-white overflow-hidden">
              {([
                { k: 'all', l: '全部' },
                { k: 'active', l: '启用' },
                { k: 'disabled', l: '停用' },
              ] as const).map(item => (
                <button
                  key={item.k}
                  onClick={() => setStatusFilter(item.k)}
                  className={`px-3 py-2 text-sm ${statusFilter === item.k ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                  {item.l}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleExport} className="btn-secondary flex items-center gap-2 text-sm" title="导出当前筛选结果">
              <Download className="w-4 h-4" />
              导出（{filteredCustomers.length} 家）
            </button>
            <button
              onClick={() => {
                setEditing(null)
                setModalOpen(true)
              }}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              新增客户
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-12 text-gray-500">加载中...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCustomers.length === 0 ? (
              <div className="col-span-full card p-12 text-center text-gray-500">
                暂无客户数据，点击右上角「新增客户」添加
              </div>
            ) : (
              filteredCustomers.map(customer => {
                const badge = STATUS_CONFIG.customer[customer.status] || STATUS_CONFIG.customer.active
                return (
                  <div key={customer.id} className={`card p-5 hover:shadow-md transition-shadow ${customer.status === 'disabled' ? 'opacity-70' : ''}`}>
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">{customer.name}</h3>
                        <p className="text-sm text-gray-500 mt-0.5">联系人: {customer.contact || '未设置'}</p>
                      </div>
                      <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${badge.class}`}>{badge.label}</span>
                    </div>

                    <div className="space-y-2 text-sm text-gray-600 mb-4">
                      {customer.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-gray-400" />
                          {customer.phone}
                        </div>
                      )}
                      {customer.email && (
                        <div className="flex items-center gap-2">
                          <Mail className="w-4 h-4 text-gray-400" />
                          {customer.email}
                        </div>
                      )}
                      {customer.address && (
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-gray-400" />
                          {customer.address}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => {
                          setEditing(customer)
                          setModalOpen(true)
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 text-sm text-primary-600 hover:bg-primary-50 py-1.5 rounded-lg"
                      >
                        <Pencil className="w-4 h-4" />
                        编辑
                      </button>
                      <button
                        onClick={() => toggleStatus(customer)}
                        className={`flex-1 flex items-center justify-center gap-1.5 text-sm py-1.5 rounded-lg ${
                          customer.status === 'active'
                            ? 'text-orange-600 hover:bg-orange-50'
                            : 'text-green-600 hover:bg-green-50'
                        }`}
                      >
                        {customer.status === 'active' ? (
                          <>
                            <Ban className="w-4 h-4" />
                            停用
                          </>
                        ) : (
                          <>
                            <CheckCircle className="w-4 h-4" />
                            启用
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )}
      </main>

      <CustomerModal
        open={modalOpen}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => fetchCustomers()}
      />
    </div>
  )
}
