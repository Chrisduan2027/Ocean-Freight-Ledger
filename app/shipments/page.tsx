'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Plus, Search, Pencil } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'
import { STATUS_CONFIG, formatContainerSummary } from '@/lib/constants'
import type { ShipmentRecord } from '@/components/ShipmentForm'

export default function ShipmentsListPage() {
  const { user } = useAuth()
  const isSales = user?.role === 'sales'

  const [shipments, setShipments] = useState<ShipmentRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [docStatusFilter, setDocStatusFilter] = useState('all')
  const [customerFilter, setCustomerFilter] = useState('all')

  useEffect(() => {
    const fetchShipments = async () => {
      try {
        const response = await fetch('/api/shipments', { cache: 'no-store' })
        if (response.ok) setShipments(await response.json())
      } catch (error) {
        console.error('Failed to fetch shipments:', error)
      } finally {
        setIsLoading(false)
      }
    }
    fetchShipments()
  }, [])

  const customerList = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of shipments) {
      if (s.customer_id && s.customer?.name) map.set(s.customer_id, s.customer.name)
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]))
  }, [shipments])

  const filteredShipments = useMemo(() => {
    const kw = searchTerm.toLowerCase().trim()
    return shipments.filter(s => {
      if (docStatusFilter !== 'all' && s.doc_status !== docStatusFilter) return false
      if (customerFilter !== 'all' && s.customer_id !== customerFilter) return false
      if (!kw) return true
      return (
        s.bl_number?.toLowerCase().includes(kw) ||
        s.ship_name?.toLowerCase().includes(kw) ||
        s.customer?.name?.toLowerCase().includes(kw) ||
        s.destination?.toLowerCase().includes(kw) ||
        s.product_name?.toLowerCase().includes(kw)
      )
    })
  }, [shipments, searchTerm, docStatusFilter, customerFilter])

  const colCount = isSales ? 14 : 10

  const badge = (status: string, map: Record<string, { label: string; class: string }>) => {
    const cfg = map[status]
    if (!cfg) return <span className="text-xs text-gray-500">{status || '-'}</span>
    return <span className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full ${cfg.class}`}>{cfg.label}</span>
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="发货列表" />

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="搜索提单号、船名、客户、目的港、品名..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <select value={docStatusFilter} onChange={e => setDocStatusFilter(e.target.value)} className="input-field w-auto min-w-[130px]">
            <option value="all">全部单据状态</option>
            <option value="pending">待处理</option>
            <option value="processing">处理中</option>
            <option value="completed">已完成</option>
            <option value="cancelled">已取消</option>
          </select>
          <select value={customerFilter} onChange={e => setCustomerFilter(e.target.value)} className="input-field w-auto min-w-[140px]">
            <option value="all">全部客户</option>
            {customerList.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <Link href="/shipments/new" className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            新建发货单
          </Link>
        </div>

        <p className="text-xs text-gray-500 mb-3">
          共 {filteredShipments.length} 条记录 · 单据不直接删除，不再执行的业务可通过编辑将单据状态改为「已取消」
        </p>

        <div className="card overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-gray-500">加载中...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <Th>提单号</Th>
                    <Th>客户</Th>
                    <Th>船名</Th>
                    <Th>录入日期</Th>
                    <Th>船期</Th>
                    <Th>目的港</Th>
                    <Th>品名</Th>
                    <Th>货柜明细</Th>
                    <Th>单据</Th>
                    {isSales && (
                      <>
                        <Th>RMB费用</Th>
                        <Th>USD费用</Th>
                        <Th>支付</Th>
                        <Th>收款</Th>
                      </>
                    )}
                    <Th>操作</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredShipments.length === 0 ? (
                    <tr>
                      <td colSpan={colCount} className="px-6 py-12 text-center text-gray-500">
                        暂无发货记录，点击右上角「新建发货单」开始录入
                      </td>
                    </tr>
                  ) : (
                    filteredShipments.map(s => (
                      <tr key={s.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{s.bl_number}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{s.customer?.name || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{s.ship_name}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{(s.entry_date || '').slice(0, 10)}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{s.ship_date ? s.ship_date.slice(0, 10) : '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{s.destination || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{s.product_name || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{formatContainerSummary(s)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{badge(s.doc_status, STATUS_CONFIG.doc)}</td>
                        {isSales && (
                          <>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                              {s.rmb_fee != null ? `¥${Number(s.rmb_fee).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                              {s.usd_fee != null ? `$${Number(s.usd_fee).toLocaleString()}` : '-'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">{badge(s.payment_status || 'unpaid', STATUS_CONFIG.payment)}</td>
                            <td className="px-4 py-3 whitespace-nowrap">{badge(s.collect_status || 'uncollected', STATUS_CONFIG.collect)}</td>
                          </>
                        )}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Link href={`/shipments/${s.id}/edit`} className="inline-flex items-center gap-1 text-primary-600 hover:underline text-sm">
                            <Pencil className="w-3.5 h-3.5" />
                            编辑
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{children}</th>
}
