'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { Search, RotateCcw, Wallet, X, Save, ExternalLink, ShieldAlert } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'
import PaymentFields, { paymentStateFromRecord, type PaymentFormValues } from '@/components/PaymentFields'
import { STATUS_CONFIG } from '@/lib/constants'
import { computeProfit, formatProfitText } from '@/lib/profit'

interface PaymentRow {
  id: string
  bl_number: string
  ship_name: string
  customer_id: string
  customer?: { id: string; name: string } | null
  entry_date?: string | null
  ship_date?: string | null
  doc_status: string
  payment_status: string
  fee_status: string
  rmb_fee?: number | null
  usd_fee?: number | null
  rmb_profit?: number | null
  usd_profit?: number | null
  pay_rmb_total?: number | null
  pay_usd_total?: number | null
  pay_rmb_other?: number | null
  pay_usd_other?: number | null
  pay_remark?: string | null
  pay_detail_remark?: string | null
}

export default function PaymentsPage() {
  const { user, loading: authLoading } = useAuth()
  const isSales = user?.role === 'sales'

  const [rows, setRows] = useState<PaymentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [keyword, setKeyword] = useState('')
  const [docStatusFilter, setDocStatusFilter] = useState('all')
  const [payStatusFilter, setPayStatusFilter] = useState('all')
  const [feeStatusFilter, setFeeStatusFilter] = useState('all')

  const [editing, setEditing] = useState<PaymentRow | null>(null)
  const [payForm, setPayForm] = useState<PaymentFormValues>(paymentStateFromRecord(null))
  const [initialSnapshot, setInitialSnapshot] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [toast, setToast] = useState('')

  const loadRows = useCallback(async () => {
    if (!isSales) return
    setLoading(true)
    setLoadError('')
    try {
      const res = await fetch('/api/payments', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        setLoadError(data.error || '加载付款信息失败')
      } else {
        setRows(Array.isArray(data) ? data : [])
      }
    } catch {
      setLoadError('网络错误，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [isSales])

  useEffect(() => {
    if (!authLoading && isSales) loadRows()
    if (!authLoading && user && !isSales) setLoading(false)
  }, [authLoading, isSales, user, loadRows])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return rows.filter(r => {
      if (docStatusFilter !== 'all' && r.doc_status !== docStatusFilter) return false
      if (payStatusFilter !== 'all' && r.payment_status !== payStatusFilter) return false
      if (feeStatusFilter !== 'all' && r.fee_status !== feeStatusFilter) return false
      if (!kw) return true
      return (
        r.bl_number?.toLowerCase().includes(kw) ||
        r.ship_name?.toLowerCase().includes(kw) ||
        r.customer?.name?.toLowerCase().includes(kw)
      )
    })
  }, [rows, keyword, docStatusFilter, payStatusFilter, feeStatusFilter])

  const hasFilters = Boolean(keyword || docStatusFilter !== 'all' || payStatusFilter !== 'all' || feeStatusFilter !== 'all')

  const resetFilters = () => {
    setKeyword('')
    setDocStatusFilter('all')
    setPayStatusFilter('all')
    setFeeStatusFilter('all')
  }

  const openEditor = (row: PaymentRow) => {
    const values = paymentStateFromRecord(row)
    setEditing(row)
    setPayForm(values)
    setInitialSnapshot(JSON.stringify(values))
    setSaveError('')
  }

  const isModalDirty = editing !== null && JSON.stringify(payForm) !== initialSnapshot

  const closeEditor = () => {
    if (isModalDirty && !window.confirm('付款信息尚未保存，确定放弃本次修改吗？')) return
    setEditing(null)
    setSaveError('')
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    setSaveError('')
    try {
      const res = await fetch('/api/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: editing.id, ...payForm }),
      })
      const data = await res.json()
      setSaving(false)
      if (!res.ok) {
        setSaveError(data.error || '保存失败')
        return
      }
      setRows(prev => prev.map(r => (r.id === data.id ? { ...r, ...data } : r)))
      setEditing(null)
      setToast(`提单号 ${data.bl_number} 的付款信息已保存，付款状态已与明细列表同步`)
    } catch {
      setSaving(false)
      setSaveError('网络错误，请重试')
    }
  }

  const badge = (status: string | undefined, map: Record<string, { label: string; class: string }>) => {
    const cfg = (status && map[status]) || undefined
    if (!cfg) return <span className="text-xs text-gray-500">{status || '-'}</span>
    return <span className={`inline-flex px-2 py-0.5 text-xs font-semibold rounded-full ${cfg.class}`}>{cfg.label}</span>
  }

  if (!authLoading && user && !isSales) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AppHeader title="付款管理" />
        <main className="max-w-2xl mx-auto px-4 py-16">
          <div className="card p-8 text-center">
            <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-gray-900 mb-2">无权限访问付款管理</h2>
            <p className="text-sm text-gray-500 mb-6">付款页面与付款信息仅业务员可见，操作员无法查看或修改。</p>
            <Link href="/shipments" className="btn-primary inline-block">返回发货列表</Link>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="付款管理" />

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        {toast && (
          <div className="bg-green-50 border border-green-200 text-green-800 rounded-lg px-4 py-3 text-sm flex items-center justify-between">
            <span>{toast}</span>
            <button onClick={() => setToast('')} className="text-green-600 hover:text-green-800 text-xs">关闭</button>
          </div>
        )}

        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="搜索提单号、船名、客户..."
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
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
            <select value={feeStatusFilter} onChange={e => setFeeStatusFilter(e.target.value)} className="input-field w-auto min-w-[130px]">
              <option value="all">全部费用状态</option>
              <option value="processing">费用：处理中</option>
              <option value="completed">费用：完成</option>
            </select>
            <select value={payStatusFilter} onChange={e => setPayStatusFilter(e.target.value)} className="input-field w-auto min-w-[130px]">
              <option value="all">全部付款状态</option>
              <option value="unpaid">未付款</option>
              <option value="partial">部分付款</option>
              <option value="paid">已付款</option>
            </select>
            {hasFilters && (
              <button onClick={resetFilters} className="text-sm text-gray-600 hover:text-primary-600 flex items-center gap-1 px-2 py-2">
                <RotateCcw className="w-4 h-4" />
                清除筛选
              </button>
            )}
            <button onClick={loadRows} className="btn-secondary text-sm ml-auto">刷新</button>
          </div>
        </div>

        <p className="text-xs text-gray-500">
          共 {filtered.length} 条记录 · 按唯一提单号维护付款信息；付款状态与发货列表「付款状态」实时同步（仅业务员可见）
        </p>

        <div className="card overflow-hidden">
          {loadError ? (
            <div className="p-10 text-center text-red-600 text-sm">{loadError}</div>
          ) : loading || authLoading ? (
            <div className="p-12 text-center text-gray-500">加载中...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <Th>提单号</Th>
                    <Th>客户</Th>
                    <Th>船名</Th>
                    <Th>单据状态</Th>
                    <Th>费用状态</Th>
                    <Th>付款状态</Th>
                    <Th>人民币总价</Th>
                    <Th>美元总价</Th>
                    <Th>人民币利润</Th>
                    <Th>美元利润</Th>
                    <Th>付款备注</Th>
                    <Th>操作</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-6 py-12 text-center text-gray-500">没有符合条件的单据</td>
                    </tr>
                  ) : (
                    filtered.map(r => (
                      <tr key={r.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-primary-700">
                          <button onClick={() => openEditor(r)} className="hover:underline">{r.bl_number}</button>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{r.customer?.name || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{r.ship_name}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{badge(r.doc_status, STATUS_CONFIG.doc)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{badge(r.fee_status || 'processing', STATUS_CONFIG.fee)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{badge(r.payment_status || 'unpaid', STATUS_CONFIG.payment)}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                          {r.pay_rmb_total != null ? `¥${Number(r.pay_rmb_total).toLocaleString()}` : '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                          {r.pay_usd_total != null ? `$${Number(r.pay_usd_total).toLocaleString()}` : '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold">
                          {profitText(computeProfit(r).rmb_profit, '¥')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold">
                          {profitText(computeProfit(r).usd_profit, '$')}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600 max-w-[200px] truncate" title={r.pay_remark || ''}>{r.pay_remark || '-'}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <button onClick={() => openEditor(r)} className="inline-flex items-center gap-1 text-primary-600 hover:underline text-sm font-medium">
                            <Wallet className="w-3.5 h-3.5" />
                            付款信息
                          </button>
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

      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">付款信息 · 提单号 {editing.bl_number}</h3>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                  <span>客户：{editing.customer?.name || '-'}</span>
                  <span className="flex items-center gap-1">单据状态：{badge(editing.doc_status, STATUS_CONFIG.doc)}</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href={`/shipments/${editing.id}/edit`}
                  onClick={e => {
                    if (isModalDirty && !window.confirm('当前付款信息尚未保存，确定离开去发货单吗？')) e.preventDefault()
                  }}
                  className="text-xs text-primary-600 hover:underline flex items-center gap-1"
                >
                  完整发货单 <ExternalLink className="w-3 h-3" />
                </Link>
                <button onClick={closeEditor} className="text-gray-400 hover:text-gray-600 p-1" title="关闭">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="p-6">
              {editing.doc_status === 'cancelled' && (
                <div className="mb-4 bg-gray-100 text-gray-700 text-sm rounded-lg px-3 py-2">
                  该单据状态为「已取消」，付款信息已锁定只读；如需修改请先在发货单中将单据状态恢复为非取消。
                </div>
              )}
              {saveError && <div className="mb-4 text-sm text-red-600 bg-red-50 rounded-lg p-3">{saveError}</div>}

              <PaymentFields
                blNumber={editing.bl_number}
                values={payForm}
                onChange={(key, value) => setPayForm(prev => ({ ...prev, [key]: value }))}
                disabled={editing.doc_status === 'cancelled'}
                showProfit
                rmbFee={editing.rmb_fee}
                usdFee={editing.usd_fee}
              />

              <div className="mt-6 pt-4 border-t border-gray-100 flex justify-end gap-3">
                <button type="button" onClick={closeEditor} className="btn-secondary px-5">取消</button>
                <button
                  type="submit"
                  disabled={saving || editing.doc_status === 'cancelled'}
                  className="btn-primary px-6 flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {saving ? '保存中...' : '保存付款信息'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function profitText(value: number | null, currency: string) {
  if (value === null) return <span className="text-gray-400 font-normal" title="付款金额未填写，暂不计算利润">-</span>
  const cls = value < 0 ? 'text-red-600' : value > 0 ? 'text-emerald-700' : 'text-gray-800'
  return <span className={cls}>{currency}{formatProfitText(value)}</span>
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{children}</th>
}
