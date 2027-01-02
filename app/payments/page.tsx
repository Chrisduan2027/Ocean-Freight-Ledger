'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { Search, RotateCcw, Wallet, X, Save, ExternalLink, ShieldAlert, Download, CheckSquare } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'
import PaymentFields, { paymentStateFromRecord, type PaymentFormValues } from '@/components/PaymentFields'
import { COLLECT_STATUS, FEE_STATUS, PAYMENT_STATUS, STATUS_CONFIG } from '@/lib/constants'
import { computeProfit, formatProfitText } from '@/lib/profit'
import { round2 } from '@/lib/fees'
import { downloadCsv, todayFilename } from '@/lib/export'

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
  collect_status?: string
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

const COL_COUNT = 17

export default function PaymentsPage() {
  const { user, loading: authLoading } = useAuth()
  const isSales = user?.role === 'sales'

  const [rows, setRows] = useState<PaymentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // 筛选条件
  const [keyword, setKeyword] = useState('')
  const [docStatusFilter, setDocStatusFilter] = useState('all')
  const [payStatusFilter, setPayStatusFilter] = useState('all')
  const [collectStatusFilter, setCollectStatusFilter] = useState('all')
  const [feeStatusFilter, setFeeStatusFilter] = useState('all')
  const [shipFrom, setShipFrom] = useState('')
  const [shipTo, setShipTo] = useState('')

  // 勾选状态（筛选变化时自动清空，避免误改未显示的单据）
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // 单条编辑弹窗
  const [editing, setEditing] = useState<PaymentRow | null>(null)
  const [payForm, setPayForm] = useState<PaymentFormValues>(paymentStateFromRecord(null))
  const [collectStatus, setCollectStatus] = useState('uncollected')
  const [feeStatus, setFeeStatus] = useState('processing')
  const [initialSnapshot, setInitialSnapshot] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  // 批量修改弹窗
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchPay, setBatchPay] = useState('')
  const [batchCollect, setBatchCollect] = useState('')
  const [batchSaving, setBatchSaving] = useState(false)
  const [batchError, setBatchError] = useState('')

  const [toast, setToast] = useState('')

  const loadRows = useCallback(async () => {
    if (!isSales) return
    setLoading(true)
    setLoadError('')
    try {
      const res = await fetch('/api/payments', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        setLoadError(data.error || '加载收付款信息失败')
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
    setSelectedIds(new Set())
  }, [keyword, docStatusFilter, payStatusFilter, collectStatusFilter, feeStatusFilter, shipFrom, shipTo])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 5000)
    return () => clearTimeout(timer)
  }, [toast])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return rows.filter(r => {
      if (docStatusFilter !== 'all' && r.doc_status !== docStatusFilter) return false
      if (payStatusFilter !== 'all' && r.payment_status !== payStatusFilter) return false
      if (collectStatusFilter !== 'all' && (r.collect_status || 'uncollected') !== collectStatusFilter) return false
      if (feeStatusFilter !== 'all' && r.fee_status !== feeStatusFilter) return false
      if (shipFrom || shipTo) {
        if (!r.ship_date) return false
        const sd = String(r.ship_date).slice(0, 10)
        if (shipFrom && sd < shipFrom) return false
        if (shipTo && sd > shipTo) return false
      }
      if (!kw) return true
      return (
        r.bl_number?.toLowerCase().includes(kw) ||
        r.ship_name?.toLowerCase().includes(kw) ||
        r.customer?.name?.toLowerCase().includes(kw)
      )
    })
  }, [rows, keyword, docStatusFilter, payStatusFilter, collectStatusFilter, feeStatusFilter, shipFrom, shipTo])

  // 第 34 条：筛选结果金额/费用/利润实时汇总
  const summary = useMemo(() => {
    let rmbFee = 0, usdFee = 0
    let payRmbT = 0, payRmbO = 0, payUsdT = 0, payUsdO = 0
    let rmbP = 0, usdP = 0, rmbMiss = 0, usdMiss = 0
    for (const r of filtered) {
      rmbFee += Number(r.rmb_fee || 0)
      usdFee += Number(r.usd_fee || 0)
      payRmbT += Number(r.pay_rmb_total || 0)
      payRmbO += Number(r.pay_rmb_other || 0)
      payUsdT += Number(r.pay_usd_total || 0)
      payUsdO += Number(r.pay_usd_other || 0)
      const p = computeProfit(r)
      if (p.rmb_profit === null) rmbMiss++
      else rmbP += p.rmb_profit
      if (p.usd_profit === null) usdMiss++
      else usdP += p.usd_profit
    }
    return {
      count: filtered.length,
      rmbFee: round2(rmbFee), usdFee: round2(usdFee),
      payRmbT: round2(payRmbT), payRmbO: round2(payRmbO), payRmbSum: round2(payRmbT + payRmbO),
      payUsdT: round2(payUsdT), payUsdO: round2(payUsdO), payUsdSum: round2(payUsdT + payUsdO),
      rmbP: round2(rmbP), usdP: round2(usdP), rmbMiss, usdMiss,
    }
  }, [filtered])

  const hasFilters = Boolean(
    keyword || docStatusFilter !== 'all' || payStatusFilter !== 'all' || collectStatusFilter !== 'all' ||
    feeStatusFilter !== 'all' || shipFrom || shipTo
  )

  const resetFilters = () => {
    setKeyword('')
    setDocStatusFilter('all')
    setPayStatusFilter('all')
    setCollectStatusFilter('all')
    setFeeStatusFilter('all')
    setShipFrom('')
    setShipTo('')
  }

  const allFilteredSelected = filtered.length > 0 && filtered.every(r => selectedIds.has(r.id))

  const toggleOne = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAllFiltered = () => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (allFilteredSelected) {
        for (const r of filtered) next.delete(r.id)
      } else {
        for (const r of filtered) next.add(r.id)
      }
      return next
    })
  }

  const selectedRows = useMemo(() => rows.filter(r => selectedIds.has(r.id)), [rows, selectedIds])

  const handleExportSelected = () => {
    if (selectedRows.length === 0) return
    const label = (status: string | undefined, group: Record<string, { label: string }>) =>
      (status && group[status]?.label) || status || ''
    const headers = [
      '提单号', '客户', '船名', '船期', '单据状态', '费用状态', '付款状态', '收款状态',
      '人民币总价', '美元总价', '人民币其他', '美元其他',
      '人民币付款合计(总价+其他)', '美元付款合计(总价+其他)',
      '人民币利润', '美元利润', '付款备注', '详细备注',
    ]
    const csvRows = selectedRows.map(r => {
      const p = computeProfit(r)
      const rmbPaySum = round2(Number(r.pay_rmb_total || 0) + Number(r.pay_rmb_other || 0))
      const usdPaySum = round2(Number(r.pay_usd_total || 0) + Number(r.pay_usd_other || 0))
      return [
        r.bl_number, r.customer?.name || '', r.ship_name, r.ship_date ? String(r.ship_date).slice(0, 10) : '',
        label(r.doc_status, STATUS_CONFIG.doc), label(r.fee_status || 'processing', STATUS_CONFIG.fee),
        label(r.payment_status || 'unpaid', STATUS_CONFIG.payment), label(r.collect_status || 'uncollected', STATUS_CONFIG.collect),
        r.pay_rmb_total ?? '', r.pay_usd_total ?? '', r.pay_rmb_other ?? '', r.pay_usd_other ?? '',
        rmbPaySum, usdPaySum,
        p.rmb_profit === null ? '' : p.rmb_profit, p.usd_profit === null ? '' : p.usd_profit,
        r.pay_remark || '', r.pay_detail_remark || '',
      ]
    })
    downloadCsv(todayFilename('收付款管理_勾选'), headers, csvRows)
  }

  const openBatchModal = () => {
    if (selectedIds.size === 0) return
    setBatchPay('')
    setBatchCollect('')
    setBatchError('')
    setBatchOpen(true)
  }

  const handleBatchSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!batchPay && !batchCollect) {
      setBatchError('请至少选择一项要修改的付款状态或收款状态')
      return
    }
    setBatchSaving(true)
    setBatchError('')
    try {
      const body: Record<string, unknown> = { ids: Array.from(selectedIds) }
      if (batchPay) body.payment_status = batchPay
      if (batchCollect) body.collect_status = batchCollect
      const res = await fetch('/api/payments/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      setBatchSaving(false)
      if (!res.ok) {
        setBatchError(data.error || '批量修改失败')
        return
      }
      const updates: Record<string, { payment_status: string; collect_status: string; doc_status: string }> = {}
      for (const u of data.updated || []) updates[u.id] = u
      setRows(prev => prev.map(r => (updates[r.id] ? { ...r, ...updates[r.id] } : r)))
      setSelectedIds(new Set())
      setBatchOpen(false)
      setToast(`批量修改完成：已更新 ${data.updatedCount} 条${data.skippedCancelledCount ? `，跳过已取消 ${data.skippedCancelledCount} 条` : ''}，收付款状态已与发货列表同步`)
    } catch {
      setBatchSaving(false)
      setBatchError('网络错误，请重试')
    }
  }

  const openEditor = (row: PaymentRow) => {
    const values = paymentStateFromRecord(row)
    const cs = row.collect_status || 'uncollected'
    const fs = row.fee_status || 'processing'
    setEditing(row)
    setPayForm(values)
    setCollectStatus(cs)
    setFeeStatus(fs)
    setInitialSnapshot(JSON.stringify({ ...values, collect_status: cs, fee_status: fs }))
    setSaveError('')
  }

  const isModalDirty = editing !== null && JSON.stringify({ ...payForm, collect_status: collectStatus, fee_status: feeStatus }) !== initialSnapshot

  const closeEditor = () => {
    if (isModalDirty && !window.confirm('收付款信息尚未保存，确定放弃本次修改吗？')) return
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
        body: JSON.stringify({ id: editing.id, ...payForm, collect_status: collectStatus, fee_status: feeStatus }),
      })
      const data = await res.json()
      setSaving(false)
      if (!res.ok) {
        setSaveError(data.error || '保存失败')
        return
      }
      setRows(prev => prev.map(r => (r.id === data.id ? { ...r, ...data } : r)))
      setEditing(null)
      setToast(`提单号 ${data.bl_number} 的收付款信息已保存，收付款状态已与明细列表同步`)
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

  const profitColor = (v: number) => (v < 0 ? 'text-red-600' : v > 0 ? 'text-emerald-700' : 'text-gray-900')

  if (!authLoading && user && !isSales) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AppHeader title="收付款管理" />
        <main className="max-w-2xl mx-auto px-4 py-16">
          <div className="card p-8 text-center">
            <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-gray-900 mb-2">无权限访问收付款管理</h2>
            <p className="text-sm text-gray-500 mb-6">收付款页面与金额/利润信息仅业务员可见，操作员无法查看或修改。</p>
            <Link href="/shipments" className="btn-primary inline-block">返回发货列表</Link>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="收付款管理" />

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        {toast && (
          <div className="bg-green-50 border border-green-200 text-green-800 rounded-lg px-4 py-3 text-sm flex items-center justify-between">
            <span>{toast}</span>
            <button onClick={() => setToast('')} className="text-green-600 hover:text-green-800 text-xs">关闭</button>
          </div>
        )}

        {/* 筛选栏 */}
        <div className="card p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="搜索提单号、船名、客户..."
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                className="input-field pl-10"
              />
            </div>
            <select value={docStatusFilter} onChange={e => setDocStatusFilter(e.target.value)} className="input-field w-auto min-w-[125px]">
              <option value="all">全部单据状态</option>
              <option value="pending">待处理</option>
              <option value="processing">处理中</option>
              <option value="completed">完成</option>
              <option value="cancelled">已取消</option>
            </select>
            <select value={payStatusFilter} onChange={e => setPayStatusFilter(e.target.value)} className="input-field w-auto min-w-[125px]">
              <option value="all">全部付款状态</option>
              {PAYMENT_STATUS.map(s => <option key={s} value={s}>{STATUS_CONFIG.payment[s].label}</option>)}
            </select>
            <select value={collectStatusFilter} onChange={e => setCollectStatusFilter(e.target.value)} className="input-field w-auto min-w-[125px]">
              <option value="all">全部收款状态</option>
              {COLLECT_STATUS.map(s => <option key={s} value={s}>{STATUS_CONFIG.collect[s].label}</option>)}
            </select>
            <select value={feeStatusFilter} onChange={e => setFeeStatusFilter(e.target.value)} className="input-field w-auto min-w-[125px]">
              <option value="all">全部费用状态</option>
              <option value="processing">费用：处理中</option>
              <option value="completed">费用：完成</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-600 font-medium mr-1">船期范围</span>
              <input type="date" value={shipFrom} max={shipTo || undefined} onChange={e => setShipFrom(e.target.value)} className="input-field w-auto" title="船期开始日期" />
              <span className="text-gray-400">至</span>
              <input type="date" value={shipTo} min={shipFrom || undefined} onChange={e => setShipTo(e.target.value)} className="input-field w-auto" title="船期结束日期" />
              {(shipFrom || shipTo) && <span className="text-xs text-gray-400 ml-1">（未填船期的不计入）</span>}
              {hasFilters && (
                <button onClick={resetFilters} className="text-sm text-gray-600 hover:text-primary-600 flex items-center gap-1 px-2 py-2">
                  <RotateCcw className="w-4 h-4" />
                  清除筛选
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-600 mr-1">已勾选 <b className="text-primary-700">{selectedIds.size}</b> 条</span>
              <button
                onClick={handleExportSelected}
                disabled={selectedIds.size === 0}
                className="btn-secondary flex items-center gap-1.5 text-sm"
                title={selectedIds.size === 0 ? '请先勾选要导出的单据' : '导出勾选的单据为 CSV'}
              >
                <Download className="w-4 h-4" />
                导出勾选（{selectedIds.size}）
              </button>
              <button
                onClick={openBatchModal}
                disabled={selectedIds.size === 0}
                className="bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg px-4 py-2 text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                title={selectedIds.size === 0 ? '请先勾选要批量修改的单据' : '批量修改付款状态/收款状态'}
              >
                <CheckSquare className="w-4 h-4" />
                批量修改收付款状态（{selectedIds.size}）
              </button>
              <button onClick={loadRows} className="text-sm text-gray-600 hover:text-primary-600 px-2 py-2">刷新</button>
            </div>
          </div>
        </div>

        {/* 第 34 条：当前筛选实时汇总 */}
        <div className="card p-4 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-gray-800">当前筛选汇总（{summary.count} 单）</h3>
            <span className="text-xs text-gray-400">随上方筛选与船期范围自动计算 · 人民币与美元分开汇总</span>
          </div>
          <div className="divide-y divide-gray-100 text-sm">
            <div className="py-2 flex flex-wrap items-center gap-x-8 gap-y-1">
              <span className="text-gray-500 w-24 shrink-0">提单费用合计</span>
              <span className="text-gray-700">RMB：<b className="text-gray-900">¥{formatProfitText(summary.rmbFee)}</b></span>
              <span className="text-gray-700">USD：<b className="text-gray-900">${formatProfitText(summary.usdFee)}</b></span>
            </div>
            <div className="py-2 flex flex-wrap items-center gap-x-8 gap-y-1">
              <span className="text-gray-500 w-24 shrink-0">付款金额合计</span>
              <span className="text-gray-700">
                人民币：总价 ¥{formatProfitText(summary.payRmbT)} + 其他 ¥{formatProfitText(summary.payRmbO)} = <b className="text-gray-900">¥{formatProfitText(summary.payRmbSum)}</b>
              </span>
              <span className="text-gray-700">
                美元：总价 ${formatProfitText(summary.payUsdT)} + 其他 ${formatProfitText(summary.payUsdO)} = <b className="text-gray-900">${formatProfitText(summary.payUsdSum)}</b>
              </span>
            </div>
            <div className="py-2 flex flex-wrap items-center gap-x-8 gap-y-1">
              <span className="text-gray-500 w-24 shrink-0">利润合计</span>
              <span className={profitColor(summary.rmbP)}>人民币利润：<b>{summary.rmbMiss === summary.count && summary.count > 0 ? '-' : `¥${formatProfitText(summary.rmbP)}`}</b></span>
              <span className={profitColor(summary.usdP)}>美元利润：<b>{summary.usdMiss === summary.count && summary.count > 0 ? '-' : `$${formatProfitText(summary.usdP)}`}</b></span>
              {(summary.rmbMiss > 0 || summary.usdMiss > 0) && summary.count > 0 && (
                <span className="text-xs text-amber-600 ml-auto">
                  未填付款未计入利润：{summary.rmbMiss > 0 ? `人民币 ${summary.rmbMiss} 单` : ''}{summary.rmbMiss > 0 && summary.usdMiss > 0 ? '，' : ''}{summary.usdMiss > 0 ? `美元 ${summary.usdMiss} 单` : ''}
                </span>
              )}
            </div>
          </div>
          <p className="text-xs text-gray-400 mt-2">
            注：汇总严格等于下方当前筛选出的单据（「全部单据状态」下含已取消，如需排除请在单据状态筛选里选择对应状态）。
          </p>
        </div>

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
                    <Th>
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleAllFiltered}
                        className="w-4 h-4 accent-primary-600 cursor-pointer"
                        title="全选当前筛选结果"
                      />
                    </Th>
                    <Th>提单号</Th>
                    <Th>客户</Th>
                    <Th>船名</Th>
                    <Th>船期</Th>
                    <Th>单据状态</Th>
                    <Th>费用状态</Th>
                    <Th>付款状态</Th>
                    <Th>收款状态</Th>
                    <Th>RMB费用合计</Th>
                    <Th>USD费用合计</Th>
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
                      <td colSpan={COL_COUNT} className="px-6 py-12 text-center text-gray-500">没有符合条件的单据</td>
                    </tr>
                  ) : (
                    filtered.map(r => {
                      const p = computeProfit(r)
                      const checked = selectedIds.has(r.id)
                      return (
                        <tr key={r.id} className={`hover:bg-gray-50 ${checked ? 'bg-primary-50/40' : ''}`}>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOne(r.id)}
                              className="w-4 h-4 accent-primary-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-primary-700">
                            <button onClick={() => openEditor(r)} className="hover:underline">{r.bl_number}</button>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">{r.customer?.name || '-'}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{r.ship_name}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{r.ship_date ? String(r.ship_date).slice(0, 10) : '-'}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{badge(r.doc_status, STATUS_CONFIG.doc)}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{badge(r.fee_status || 'processing', STATUS_CONFIG.fee)}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{badge(r.payment_status || 'unpaid', STATUS_CONFIG.payment)}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{badge(r.collect_status || 'uncollected', STATUS_CONFIG.collect)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                            {r.rmb_fee != null ? `¥${Number(r.rmb_fee).toLocaleString()}` : '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                            {r.usd_fee != null ? `$${Number(r.usd_fee).toLocaleString()}` : '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                            {r.pay_rmb_total != null ? `¥${Number(r.pay_rmb_total).toLocaleString()}` : '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                            {r.pay_usd_total != null ? `$${Number(r.pay_usd_total).toLocaleString()}` : '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold">
                            {profitText(p.rmb_profit, '¥')}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold">
                            {profitText(p.usd_profit, '$')}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600 max-w-[180px] truncate" title={r.pay_remark || ''}>{r.pay_remark || '-'}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button onClick={() => openEditor(r)} className="inline-flex items-center gap-1 text-primary-600 hover:underline text-sm font-medium">
                              <Wallet className="w-3.5 h-3.5" />
                              收付款信息
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                {filtered.length > 0 && (
                  <tfoot className="bg-gray-100 border-t-2 border-gray-300 text-sm font-semibold text-gray-900">
                    <tr>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3 whitespace-nowrap">合计（{summary.count} 单）</td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3 whitespace-nowrap">¥{formatProfitText(summary.rmbFee)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">${formatProfitText(summary.usdFee)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">¥{formatProfitText(summary.payRmbT)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">${formatProfitText(summary.payUsdT)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className={summary.rmbP < 0 ? 'text-red-600' : 'text-emerald-700'}>
                          {summary.rmbMiss === summary.count ? '-' : `¥${formatProfitText(summary.rmbP)}`}
                        </div>
                        {summary.rmbMiss > 0 && <div className="text-[11px] font-normal text-amber-600">{summary.rmbMiss} 单未计</div>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className={summary.usdP < 0 ? 'text-red-600' : 'text-emerald-700'}>
                          {summary.usdMiss === summary.count ? '-' : `$${formatProfitText(summary.usdP)}`}
                        </div>
                        {summary.usdMiss > 0 && <div className="text-[11px] font-normal text-amber-600">{summary.usdMiss} 单未计</div>}
                      </td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      </main>

      {/* 批量修改收付款状态弹窗 */}
      {batchOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">批量修改收付款状态（已选 {selectedRows.length} 条）</h3>
              <button onClick={() => setBatchOpen(false)} className="text-gray-400 hover:text-gray-600 p-1" title="关闭">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBatchSave} className="p-6 space-y-5">
              <div className="bg-gray-50 rounded-lg border border-gray-200 p-3">
                <p className="text-xs font-medium text-gray-600 mb-2">本次将处理以下提单（可核对）：</p>
                <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5">
                  {selectedRows.map(r => (
                    <span key={r.id} className={`text-xs px-2 py-1 rounded border ${r.doc_status === 'cancelled' ? 'bg-gray-100 text-gray-400 border-gray-200 line-through' : 'bg-white text-gray-800 border-gray-200'}`}>
                      {r.bl_number}{r.doc_status === 'cancelled' ? '（已取消跳过）' : ''}
                    </span>
                  ))}
                </div>
              </div>

              <p className="text-xs text-gray-500">
                只改下面选择的收付款状态（默认「不修改」的项保持不变）；<b>不会修改单据状态、基础信息和费用金额</b>。已取消的单据会自动跳过。
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">付款状态</label>
                  <select value={batchPay} onChange={e => setBatchPay(e.target.value)} className="input-field">
                    <option value="">不修改</option>
                    {PAYMENT_STATUS.map(s => <option key={s} value={s}>{STATUS_CONFIG.payment[s].label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">收款状态</label>
                  <select value={batchCollect} onChange={e => setBatchCollect(e.target.value)} className="input-field">
                    <option value="">不修改</option>
                    {COLLECT_STATUS.map(s => <option key={s} value={s}>{STATUS_CONFIG.collect[s].label}</option>)}
                  </select>
                </div>
              </div>

              {batchError && <div className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{batchError}</div>}

              <div className="pt-2 border-t border-gray-100 flex justify-end gap-3">
                <button type="button" onClick={() => setBatchOpen(false)} disabled={batchSaving} className="btn-secondary px-5">取消</button>
                <button type="submit" disabled={batchSaving} className="bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg px-6 py-2 transition-colors disabled:opacity-50 font-medium">
                  {batchSaving ? '提交中...' : '确认批量修改'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 单条收付款信息编辑弹窗 */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between z-10">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">收付款信息 · 提单号 {editing.bl_number}</h3>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                  <span>客户：{editing.customer?.name || '-'}</span>
                  <span>船期：{editing.ship_date ? String(editing.ship_date).slice(0, 10) : '-'}</span>
                  <span className="flex items-center gap-1">单据状态：{badge(editing.doc_status, STATUS_CONFIG.doc)}</span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href={`/shipments/${editing.id}/edit`}
                  onClick={e => {
                    if (isModalDirty && !window.confirm('当前收付款信息尚未保存，确定离开去发货单吗？')) e.preventDefault()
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
                  该单据状态为「已取消」，收付款信息已锁定只读；如需修改请先在发货单中将单据状态恢复为非取消。
                </div>
              )}
              {saveError && <div className="mb-4 text-sm text-red-600 bg-red-50 rounded-lg p-3">{saveError}</div>}

              {/* 费用状态与收款状态（与明细列表同步；付款状态在下方组件内） */}
              <div className="mb-5 rounded-lg bg-gray-50 border border-gray-200 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">费用状态</label>
                    <select value={feeStatus} onChange={e => setFeeStatus(e.target.value)} disabled={editing.doc_status === 'cancelled'} className="input-field bg-white">
                      {FEE_STATUS.map(s => <option key={s} value={s}>{STATUS_CONFIG.fee[s].label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">收款状态</label>
                    <select value={collectStatus} onChange={e => setCollectStatus(e.target.value)} disabled={editing.doc_status === 'cancelled'} className="input-field bg-white">
                      {COLLECT_STATUS.map(s => <option key={s} value={s}>{STATUS_CONFIG.collect[s].label}</option>)}
                    </select>
                  </div>
                </div>
                <p className="text-xs text-gray-500">费用状态、上方收款状态与下方付款状态均与发货列表对应列自动同步，且不影响单据状态。</p>
              </div>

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
                  {saving ? '保存中...' : '保存收付款信息'}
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
