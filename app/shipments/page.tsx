'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Plus, Search, Pencil, Download, RotateCcw } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'
import { STATUS_CONFIG, formatContainerSummary, containerTotalQty } from '@/lib/constants'
import { downloadCsv, todayFilename } from '@/lib/export'
import type { ShipmentRecord } from '@/components/ShipmentForm'

export default function ShipmentsListPage() {
  const { user } = useAuth()
  const isSales = user?.role === 'sales'

  const [shipments, setShipments] = useState<ShipmentRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [docStatusFilter, setDocStatusFilter] = useState('all')
  const [customerFilter, setCustomerFilter] = useState('all')
  const [shipFrom, setShipFrom] = useState('')
  const [shipTo, setShipTo] = useState('')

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
      // 船期范围筛选（闭区间，未填船期的记录不参与日期筛选）
      if (shipFrom || shipTo) {
        if (!s.ship_date) return false
        const sd = s.ship_date.slice(0, 10)
        if (shipFrom && sd < shipFrom) return false
        if (shipTo && sd > shipTo) return false
      }
      if (!kw) return true
      return (
        s.bl_number?.toLowerCase().includes(kw) ||
        s.ship_name?.toLowerCase().includes(kw) ||
        s.customer?.name?.toLowerCase().includes(kw) ||
        s.destination?.toLowerCase().includes(kw) ||
        s.product_name?.toLowerCase().includes(kw)
      )
    })
  }, [shipments, searchTerm, docStatusFilter, customerFilter, shipFrom, shipTo])

  const hasFilters = Boolean(searchTerm || docStatusFilter !== 'all' || customerFilter !== 'all' || shipFrom || shipTo)

  const resetFilters = () => {
    setSearchTerm('')
    setDocStatusFilter('all')
    setCustomerFilter('all')
    setShipFrom('')
    setShipTo('')
  }

  const handleExport = () => {
    const label = (status: string | undefined, group: Record<string, { label: string }>) =>
      (status && group[status]?.label) || status || ''

    const headers = [
      '提单号', '客户', '船名', '船东', '录入日期', '船期', '目的港', '品名',
      '出单方式', '装载类型', '操作员', '单据状态', '货柜明细', '总箱数',
      ...(isSales ? ['RMB费用', 'USD费用', '支付状态', '收款状态'] : []),
      '备注',
    ]

    const rows = filteredShipments.map(s => [
      s.bl_number,
      s.customer?.name || '',
      s.ship_name,
      s.ship_owner || '',
      (s.entry_date || '').slice(0, 10),
      s.ship_date ? s.ship_date.slice(0, 10) : '',
      s.destination || '',
      s.product_name || '',
      s.issue_type || '',
      s.load_type || '',
      s.operator || '',
      label(s.doc_status, STATUS_CONFIG.doc),
      formatContainerSummary(s) === '-' ? '' : formatContainerSummary(s),
      containerTotalQty(s),
      ...(isSales
        ? [
            s.rmb_fee != null ? s.rmb_fee : '',
            s.usd_fee != null ? s.usd_fee : '',
            label(s.payment_status || 'unpaid', STATUS_CONFIG.payment),
            label(s.collect_status || 'uncollected', STATUS_CONFIG.collect),
          ]
        : []),
      s.remark || '',
    ])

    downloadCsv(todayFilename('发货列表'), headers, rows)
  }

  const badge = (status: string, map: Record<string, { label: string; class: string }>) => {
    const cfg = map[status]
    if (!cfg) return <span className="text-xs text-gray-500">{status || '-'}</span>
    return <span className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full ${cfg.class}`}>{cfg.label}</span>
  }

  const colCount = isSales ? 14 : 10

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="发货列表" />

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* 筛选区 */}
        <div className="card p-4 mb-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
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
            {hasFilters && (
              <button onClick={resetFilters} className="text-sm text-gray-600 hover:text-primary-600 flex items-center gap-1 px-2 py-2">
                <RotateCcw className="w-4 h-4" />
                清除筛选
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-gray-100">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-600 font-medium mr-1">船期范围</span>
              <input
                type="date"
                value={shipFrom}
                max={shipTo || undefined}
                onChange={e => setShipFrom(e.target.value)}
                className="input-field w-auto"
                title="船期开始日期"
              />
              <span className="text-gray-400">至</span>
              <input
                type="date"
                value={shipTo}
                min={shipFrom || undefined}
                onChange={e => setShipTo(e.target.value)}
                className="input-field w-auto"
                title="船期结束日期"
              />
              {(shipFrom || shipTo) && (
                <span className="text-xs text-gray-400 ml-1">（未填船期的单据不计入）</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button onClick={handleExport} className="btn-secondary flex items-center gap-2 text-sm" title="导出当前筛选结果">
                <Download className="w-4 h-4" />
                导出（{filteredShipments.length} 条）
              </button>
              <Link href="/shipments/new" className="btn-primary flex items-center gap-2 text-sm">
                <Plus className="w-4 h-4" />
                新建发货单
              </Link>
            </div>
          </div>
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
                        {shipments.length === 0 ? '暂无发货记录，点击「新建发货单」开始录入' : '没有符合当前筛选条件的发货记录'}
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
