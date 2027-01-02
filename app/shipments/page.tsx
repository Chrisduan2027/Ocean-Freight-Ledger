'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Plus, Search, Pencil, Download, RotateCcw } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'
import { STATUS_CONFIG, formatContainerSummary, containerTotalQty } from '@/lib/constants'
import { downloadCsv, todayFilename } from '@/lib/export'
import { RMB_FEE_ITEMS, summarizeRmbItems } from '@/lib/fees'
import { computeProfit } from '@/lib/profit'
import type { ShipmentRecord } from '@/components/ShipmentForm'

function LogisticsTags({ s }: { s: ShipmentRecord }) {
  const tags: { label: string; cls: string }[] = []
  if (s.customs_declared) tags.push({ label: `报关${s.customs_qty ? `×${s.customs_qty}` : ''}`, cls: 'bg-blue-50 text-blue-700' })
  if (s.is_stuffed) tags.push({ label: '装箱', cls: 'bg-green-50 text-green-700' })
  if (s.is_factory_stuff) tags.push({ label: '产装', cls: 'bg-purple-50 text-purple-700' })
  if (tags.length === 0) return <span className="text-gray-400 text-xs">-</span>
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map(t => (
        <span key={t.label} className={`text-xs px-1.5 py-0.5 rounded ${t.cls}`}>{t.label}</span>
      ))}
    </div>
  )
}

export default function ShipmentsListPage() {
  const { user } = useAuth()
  const isSales = user?.role === 'sales'

  const [shipments, setShipments] = useState<ShipmentRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [docStatusFilter, setDocStatusFilter] = useState('all')
  const [feeStatusFilter, setFeeStatusFilter] = useState('all')
  const [customerFilter, setCustomerFilter] = useState('all')
  const [shipFrom, setShipFrom] = useState('')
  const [shipTo, setShipTo] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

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
      if (isSales && feeStatusFilter !== 'all' && (s.fee_status || 'processing') !== feeStatusFilter) return false
      if (customerFilter !== 'all' && s.customer_id !== customerFilter) return false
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
        s.customer_contact?.toLowerCase().includes(kw) ||
        s.destination?.toLowerCase().includes(kw) ||
        s.product_name?.toLowerCase().includes(kw)
      )
    })
  }, [shipments, searchTerm, docStatusFilter, feeStatusFilter, customerFilter, shipFrom, shipTo, isSales])

  // 第 35 条：筛选条件变化时自动清空勾选，避免误导出未显示的单据
  useEffect(() => {
    setSelectedIds(new Set())
  }, [searchTerm, docStatusFilter, feeStatusFilter, customerFilter, shipFrom, shipTo])

  const hasFilters = Boolean(searchTerm || docStatusFilter !== 'all' || (isSales && feeStatusFilter !== 'all') || customerFilter !== 'all' || shipFrom || shipTo)

  const resetFilters = () => {
    setSearchTerm('')
    setDocStatusFilter('all')
    setFeeStatusFilter('all')
    setCustomerFilter('all')
    setShipFrom('')
    setShipTo('')
  }

  const exportList = (listToExport: ShipmentRecord[]) => {
    const label = (status: string | undefined, group: Record<string, { label: string }>) =>
      (status && group[status]?.label) || status || ''
    const yn = (v?: boolean) => (v ? '是' : '否')

    const headers = [
      '提单号', '客户', '客户联系人', '船名', '配载公司', '录入日期', '船期', '目的港', '品名',
      '出单方式', '仓单数量', '提单数量', '报关', '报关单数量', '装箱', '堆场详细地址', '产装', '产装详细地址',
      '装载类型', '操作员', '单据状态',
      ...(isSales ? ['费用状态'] : []),
      '货柜明细', '总箱数',
      ...(isSales
        ? [
            ...RMB_FEE_ITEMS.map(i => `${i.label}(元)`),
            'RMB费用合计',
            'USD费用合计(含附加费)',
            '申报费(美元)',
            '改申报费(美元)',
            '其他附加费(美元)',
            '付款状态',
            '收款状态',
            '付款-人民币总价',
            '付款-美元总价',
            '付款-人民币其他',
            '付款-美元其他',
            '付款备注',
            '付款详细备注',
            '人民币利润',
            '美元利润',
          ]
        : []),
      '备注',
    ]

    const rows = listToExport.map(s => {
      const feeSum = summarizeRmbItems(s)
      const profit = computeProfit(s)
      const baseRow: unknown[] = [
        s.bl_number,
        s.customer?.name || '',
        s.customer_contact || '',
        s.ship_name,
        s.ship_owner || '',
        (s.entry_date || '').slice(0, 10),
        s.ship_date ? s.ship_date.slice(0, 10) : '',
        s.destination || '',
        s.product_name || '',
        s.issue_type || '',
        s.manifest_qty ?? '',
        s.bl_qty ?? '',
        yn(s.customs_declared),
        s.customs_declared ? s.customs_qty ?? '' : '',
        yn(s.is_stuffed),
        s.is_stuffed ? s.yard_address || '' : '',
        yn(s.is_factory_stuff),
        s.is_factory_stuff ? s.factory_address || '' : '',
        s.load_type || '',
        s.operator || '',
        label(s.doc_status, STATUS_CONFIG.doc),
        ...(isSales ? [label(s.fee_status || 'processing', STATUS_CONFIG.fee)] : []),
        formatContainerSummary(s) === '-' ? '' : formatContainerSummary(s),
        containerTotalQty(s),
      ]
      const feeRow: unknown[] = isSales
        ? [
            ...RMB_FEE_ITEMS.map(i => (feeSum.items[i.key] || 0) || ''),
            feeSum.total || '',
            s.usd_fee ?? '',
            s.declare_fee_usd ?? '',
            s.amend_declare_fee_usd ?? '',
            s.other_surcharge_usd ?? '',
          ]
        : []
      const payRow: unknown[] = isSales
        ? [
            label(s.payment_status || 'unpaid', STATUS_CONFIG.payment),
            label(s.collect_status || 'uncollected', STATUS_CONFIG.collect),
            s.pay_rmb_total ?? '',
            s.pay_usd_total ?? '',
            s.pay_rmb_other ?? '',
            s.pay_usd_other ?? '',
            s.pay_remark || '',
            s.pay_detail_remark || '',
            profit.rmb_profit === null ? '' : profit.rmb_profit,
            profit.usd_profit === null ? '' : profit.usd_profit,
          ]
        : []
      return [...baseRow, ...feeRow, ...payRow, s.remark || '']
    })

    downloadCsv(todayFilename('发货列表'), headers, rows)
  }

  const selectedFilteredCount = useMemo(
    () => filteredShipments.filter(s => selectedIds.has(s.id)).length,
    [filteredShipments, selectedIds]
  )
  const allFilteredSelected = filteredShipments.length > 0 && selectedFilteredCount === filteredShipments.length

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAllFiltered = () => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (allFilteredSelected) {
        for (const s of filteredShipments) next.delete(s.id)
      } else {
        for (const s of filteredShipments) next.add(s.id)
      }
      return next
    })
  }

  const badge = (status: string, map: Record<string, { label: string; class: string }>) => {
    const cfg = map[status]
    if (!cfg) return <span className="text-xs text-gray-500">{status || '-'}</span>
    return <span className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full ${cfg.class}`}>{cfg.label}</span>
  }

  const colCount = isSales ? 16 : 13

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="发货列表" />

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="card p-4 mb-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="搜索提单号、船名、客户、联系人、目的港、品名..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="input-field pl-10"
              />
            </div>
            <select value={docStatusFilter} onChange={e => setDocStatusFilter(e.target.value)} className="input-field w-auto min-w-[130px]">
              <option value="all">全部单据状态</option>
              <option value="pending">待处理</option>
              <option value="processing">处理中</option>
              <option value="completed">完成</option>
              <option value="cancelled">已取消</option>
            </select>
            {isSales && (
              <select value={feeStatusFilter} onChange={e => setFeeStatusFilter(e.target.value)} className="input-field w-auto min-w-[130px]">
                <option value="all">全部费用状态</option>
                <option value="processing">费用：处理中</option>
                <option value="completed">费用：完成</option>
              </select>
            )}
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
              <input type="date" value={shipFrom} max={shipTo || undefined} onChange={e => setShipFrom(e.target.value)} className="input-field w-auto" title="船期开始日期" />
              <span className="text-gray-400">至</span>
              <input type="date" value={shipTo} min={shipFrom || undefined} onChange={e => setShipTo(e.target.value)} className="input-field w-auto" title="船期结束日期" />
              {(shipFrom || shipTo) && <span className="text-xs text-gray-400 ml-1">（未填船期的单据不计入）</span>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedIds.size > 0 && (
                <span className="text-xs text-gray-600 mr-1">已勾选 <b className="text-primary-700">{selectedIds.size}</b> 条</span>
              )}
              <button
                onClick={() => exportList(filteredShipments.filter(s => selectedIds.has(s.id)))}
                disabled={selectedIds.size === 0}
                className="btn-secondary flex items-center gap-1.5 text-sm"
                title={selectedIds.size === 0 ? '请先勾选要导出的单据' : '只导出当前勾选的提单'}
              >
                <Download className="w-4 h-4" />
                导出勾选（{selectedIds.size}）
              </button>
              <button onClick={() => exportList(filteredShipments)} className="btn-secondary flex items-center gap-1.5 text-sm" title="导出当前筛选出的全部结果">
                <Download className="w-4 h-4" />
                导出筛选（{filteredShipments.length}）
              </button>
              <Link href="/shipments/new" className="btn-primary flex items-center gap-2 text-sm">
                <Plus className="w-4 h-4" />
                新建发货单
              </Link>
            </div>
          </div>
        </div>

        <p className="text-xs text-gray-500 mb-3">
          共 {filteredShipments.length} 条记录 · 可勾选左侧方框后点「导出勾选」导出指定提单 · 完整字段请点击「编辑」查看
        </p>

        <div className="card overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-gray-500">加载中...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <Th>
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        className="w-4 h-4 accent-primary-600 cursor-pointer"
                        title="全选当前筛选结果"
                      />
                    </Th>
                    <Th>提单号</Th>
                    <Th>客户</Th>
                    <Th>客户联系人</Th>
                    <Th>船名</Th>
                    <Th>录入日期</Th>
                    <Th>船期</Th>
                    <Th>目的港</Th>
                    <Th>品名</Th>
                    <Th>货柜明细</Th>
                    <Th>报关/装箱</Th>
                    <Th>单据状态</Th>
                    {isSales && (
                      <>
                        <Th>费用状态</Th>
                        <Th>付款状态</Th>
                        <Th>收款状态</Th>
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
                      <tr key={s.id} className={`hover:bg-gray-50 ${selectedIds.has(s.id) ? 'bg-primary-50/40' : ''}`}>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(s.id)}
                            onChange={() => toggleSelectOne(s.id)}
                            className="w-4 h-4 accent-primary-600 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-primary-700">
                          <Link href={`/shipments/${s.id}/edit`} className="hover:underline">{s.bl_number}</Link>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{s.customer?.name || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{s.customer_contact || s.customer?.contact || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{s.ship_name}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{(s.entry_date || '').slice(0, 10)}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{s.ship_date ? s.ship_date.slice(0, 10) : '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{s.destination || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{s.product_name || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{formatContainerSummary(s)}</td>
                        <td className="px-4 py-3"><LogisticsTags s={s} /></td>
                        <td className="px-4 py-3 whitespace-nowrap">{badge(s.doc_status, STATUS_CONFIG.doc)}</td>
                        {isSales && (
                          <>
                            <td className="px-4 py-3 whitespace-nowrap">{badge(s.fee_status || 'processing', STATUS_CONFIG.fee)}</td>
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
