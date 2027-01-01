'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, RotateCcw, AlertTriangle, Save } from 'lucide-react'
import { useAuth } from './AuthContext'
import CustomerModal, { type Customer } from './CustomerModal'
import {
  CONTAINER_TYPES,
  DOC_STATUS,
  PAYMENT_STATUS,
  COLLECT_STATUS,
  ISSUE_TYPES,
  LOAD_TYPES,
  STATUS_CONFIG,
} from '@/lib/constants'
import {
  RMB_FEE_ITEMS,
  buildLegacyFeeGroups,
  createFeeGroup,
  defaultRmbForQty,
  groupRmbSubtotal,
  groupUsdSubtotal,
  round2,
  syncFeeGroups,
  type ContainerFeeGroup,
  type RmbKey,
} from '@/lib/fees'

export interface ShipmentRecord {
  id: string
  bl_number: string
  ship_name: string
  ship_owner?: string | null // 界面标签：配载公司
  customer_id: string
  customer?: { id: string; name: string; status: string; contact?: string | null } | null
  customer_contact?: string | null
  entry_date: string
  ship_date?: string | null
  destination?: string | null
  product_name?: string | null
  issue_type?: string | null
  load_type?: string | null
  operator?: string | null
  manifest_qty?: number | null
  bl_qty?: number | null
  customs_declared?: boolean
  customs_qty?: number | null
  is_stuffed?: boolean
  yard_address?: string | null
  is_factory_stuff?: boolean
  factory_address?: string | null
  doc_status: string
  payment_status?: string
  collect_status?: string
  rmb_fee?: number | null
  usd_fee?: number | null
  declare_fee_usd?: number | null
  amend_declare_fee_usd?: number | null
  other_surcharge_usd?: number | null
  container_types?: string[]
  container_details?: { type: string; qty: number }[] | null
  container_fees?: ContainerFeeGroup[] | null
  remark?: string | null
}

function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function initialQtyMap(initial?: ShipmentRecord | null): Record<string, number> {
  const map: Record<string, number> = {}
  if (initial?.container_details && initial.container_details.length > 0) {
    for (const d of initial.container_details) map[d.type] = Number(d.qty) || 1
  } else if (initial?.container_types) {
    for (const t of initial.container_types) map[t] = (map[t] || 0) + 1
  }
  return map
}

function mapToDetails(qtyMap: Record<string, number>): { type: string; qty: number }[] {
  return CONTAINER_TYPES.filter(t => qtyMap[t] !== undefined).map(t => ({ type: t, qty: Number(qtyMap[t]) || 0 }))
}

export default function ShipmentForm({ initial }: { initial?: ShipmentRecord | null }) {
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const role = user?.role
  const isEdit = Boolean(initial)

  const [customers, setCustomers] = useState<Customer[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(true)
  const [customerModalOpen, setCustomerModalOpen] = useState(false)

  const [form, setForm] = useState({
    bl_number: initial?.bl_number || '',
    ship_name: initial?.ship_name || '',
    ship_owner: initial?.ship_owner || '',
    customer_id: initial?.customer_id || '',
    customer_contact: initial?.customer_contact ?? initial?.customer?.contact ?? '',
    entry_date: (initial?.entry_date || todayLocal()).slice(0, 10),
    ship_date: (initial?.ship_date || '').slice(0, 10),
    destination: initial?.destination || '',
    product_name: initial?.product_name || '',
    issue_type: initial?.issue_type || ISSUE_TYPES[0],
    load_type: initial?.load_type || LOAD_TYPES[0],
    operator: initial?.operator || '',
    manifest_qty: initial?.manifest_qty != null ? String(initial.manifest_qty) : '',
    bl_qty: initial?.bl_qty != null ? String(initial.bl_qty) : '',
    customs_declared: Boolean(initial?.customs_declared),
    customs_qty: initial?.customs_qty != null ? String(initial.customs_qty) : '1',
    is_stuffed: Boolean(initial?.is_stuffed),
    yard_address: initial?.yard_address || '',
    is_factory_stuff: Boolean(initial?.is_factory_stuff),
    factory_address: initial?.factory_address || '',
    doc_status: initial?.doc_status || 'pending',
    payment_status: initial?.payment_status || 'unpaid',
    collect_status: initial?.collect_status || 'uncollected',
    declare_fee_usd: initial?.declare_fee_usd != null ? String(initial.declare_fee_usd) : '',
    amend_declare_fee_usd: initial?.amend_declare_fee_usd != null ? String(initial.amend_declare_fee_usd) : '',
    other_surcharge_usd: initial?.other_surcharge_usd != null ? String(initial.other_surcharge_usd) : '',
    remark: initial?.remark || '',
  })

  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => initialQtyMap(initial))

  const [feeGroups, setFeeGroups] = useState<ContainerFeeGroup[]>(() => {
    const details = mapToDetails(initialQtyMap(initial))
    if (!initial) {
      return details.map(d => createFeeGroup(d.type, d.qty))
    }
    if (Array.isArray(initial.container_fees) && initial.container_fees.length > 0) {
      return syncFeeGroups(details, initial.container_fees)
    }
    return buildLegacyFeeGroups(details, initial.rmb_fee, initial.usd_fee)
  })

  const draftKey = useMemo(() => (user?.username ? `shipment_draft_${isEdit ? initial?.id : 'new'}_${user.username}` : null), [user?.username, isEdit, initial?.id])
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null)
  const [draftReady, setDraftReady] = useState(false)
  const [pendingEditDraft, setPendingEditDraft] = useState<{ savedAt: string; data: { form: typeof form; qtyMap: Record<string, number>; feeGroups: ContainerFeeGroup[] } } | null>(null)

  // 加载本机草稿（仅当前登录用户自己的 key）
  useEffect(() => {
    if (!user?.username || !draftKey || draftReady) return
    try {
      const raw = localStorage.getItem(draftKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && parsed.data && parsed.data.form && parsed.data.qtyMap) {
          const timeStr = parsed.savedAt ? new Date(parsed.savedAt).toLocaleString('zh-CN') : ''
          if (!isEdit) {
            setForm(prev => ({ ...prev, ...parsed.data.form }))
            setQtyMap(parsed.data.qtyMap)
            if (Array.isArray(parsed.data.feeGroups)) setFeeGroups(parsed.data.feeGroups)
            setDraftRestoredAt(timeStr || '刚刚')
          } else {
            setPendingEditDraft({ savedAt: timeStr || '', data: parsed.data })
          }
        }
      }
    } catch {
      // ignore broken draft
    }
    setDraftReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.username, draftKey, draftReady, isEdit])

  // 自动保存草稿到 localStorage（按用户隔离）
  useEffect(() => {
    if (!draftKey || !draftReady || savedRef.current || authLoading) return
    try {
      const payload = JSON.stringify({
        savedAt: new Date().toISOString(),
        data: { form, qtyMap, feeGroups: role === 'sales' ? feeGroups : [] },
      })
      localStorage.setItem(draftKey, payload)
    } catch {
      // storage full or disabled -> ignore silently
    }
  }, [form, qtyMap, feeGroups, draftKey, draftReady, authLoading, role])

  const clearDraft = () => {
    if (draftKey) {
      try { localStorage.removeItem(draftKey) } catch {}
    }
  }

  const discardNewDraft = () => {
    clearDraft()
    const blankQty: Record<string, number> = {}
    setQtyMap(blankQty)
    setFeeGroups([])
    setForm({
      bl_number: '', ship_name: '', ship_owner: '', customer_id: '', customer_contact: '',
      entry_date: todayLocal(), ship_date: '', destination: '', product_name: '',
      issue_type: ISSUE_TYPES[0], load_type: LOAD_TYPES[0], operator: '',
      manifest_qty: '', bl_qty: '', customs_declared: false, customs_qty: '1',
      is_stuffed: false, yard_address: '', is_factory_stuff: false, factory_address: '',
      doc_status: 'pending', payment_status: 'unpaid', collect_status: 'uncollected',
      declare_fee_usd: '', amend_declare_fee_usd: '', other_surcharge_usd: '', remark: '',
    })
    setDraftRestoredAt(null)
  }

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null)
  const leaveTargetRef = useRef<string | null>(null)
  const savedRef = useRef(false)
  const baselineRef = useRef<string | null>(null)

  // 脏数据（未保存改动）计算
  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        form: role === 'sales' ? form : { ...form, payment_status: '', collect_status: '', declare_fee_usd: '', amend_declare_fee_usd: '', other_surcharge_usd: '' },
        qtyMap,
        feeGroups: role === 'sales' ? feeGroups : [],
      }),
    [form, qtyMap, feeGroups, role]
  )

  useEffect(() => {
    if (!authLoading && baselineRef.current === null) {
      baselineRef.current = currentSnapshot
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, currentSnapshot])

  const isDirty = !authLoading && baselineRef.current !== null && currentSnapshot !== baselineRef.current

  // 拦截内部链接点击（顶部菜单、返回等）
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!isDirty || savedRef.current || leaveTargetRef.current !== null) return
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const target = e.target as HTMLElement | null
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor) return
      const href = anchor.getAttribute('href') || ''
      if (!href.startsWith('/')) return
      e.preventDefault()
      e.stopPropagation()
      leaveTargetRef.current = href
      setLeaveTarget(href)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [isDirty])

  // 刷新 / 关闭浏览器标签提示
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty || savedRef.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [isDirty])

  const loadCustomers = useCallback(async () => {
    setLoadingCustomers(true)
    try {
      const res = await fetch('/api/customers', { cache: 'no-store' })
      if (res.ok) setCustomers(await res.json())
    } finally {
      setLoadingCustomers(false)
    }
  }, [])

  useEffect(() => {
    loadCustomers()
  }, [loadCustomers])

  const set = (key: string, value: string | boolean) => setForm(prev => ({ ...prev, [key]: value }))

  const handleCustomerChange = (cid: string) => {
    const c = customers.find(x => x.id === cid)
    setForm(prev => ({ ...prev, customer_id: cid, customer_contact: c?.contact || '' }))
  }

  // 同步费用分组与货柜数量
  const syncFeesWithQtyMap = (nextQty: Record<string, number>, prevQty: Record<string, number>) => {
    const details = mapToDetails(nextQty)
    setFeeGroups(prev => {
      const base = syncFeeGroups(details, prev)
      // 对已有箱型数量发生变化的组，按比例调整 RMB 子费用金额（用户后续仍可手改）
      return base.map(g => {
        const prevGroup = prev.find(p => p.type === g.type)
        const oldQ = prevQty[g.type]
        if (prevGroup && oldQ && oldQ !== g.qty && oldQ > 0) {
          const scaled = { ...g.rmb }
          for (const item of RMB_FEE_ITEMS) {
            scaled[item.key as RmbKey] = round2((prevGroup.rmb[item.key as RmbKey] * g.qty) / oldQ)
          }
          return { ...g, rmb: scaled }
        }
        return g
      })
    })
  }

  const toggleType = (type: string) => {
    const next = { ...qtyMap }
    if (next[type] !== undefined) {
      delete next[type]
    } else {
      next[type] = 1
    }
    setQtyMap(next)
    syncFeesWithQtyMap(next, qtyMap)
  }

  const setContainerQty = (type: string, qty: number) => {
    const next = { ...qtyMap, [type]: Number.isNaN(qty) ? 0 : qty }
    setQtyMap(next)
    syncFeesWithQtyMap(next, qtyMap)
  }

  const resetGroupDefault = (type: string) => {
    const qty = Number(qtyMap[type]) || 1
    setFeeGroups(prev => prev.map(g => (g.type === type ? { ...g, rmb: defaultRmbForQty(type, qty) } : g)))
  }

  const updateGroupRmb = (type: string, key: RmbKey, n: number) => {
    setFeeGroups(prev =>
      prev.map(g => (g.type === type ? { ...g, rmb: { ...g.rmb, [key]: Number.isFinite(n) && n >= 0 ? n : 0 } } : g))
    )
  }

  const updateGroupUsdUnit = (type: string, n: number) => {
    setFeeGroups(prev => prev.map(g => (g.type === type ? { ...g, usd_unit: Number.isFinite(n) && n >= 0 ? n : 0 } : g)))
  }

  const selectedTypes = CONTAINER_TYPES.filter(t => qtyMap[t] !== undefined)
  const totalQty = useMemo(() => selectedTypes.reduce((s, t) => s + Math.max(0, Number(qtyMap[t]) || 0), 0), [selectedTypes, qtyMap])

  const rmbTotal = useMemo(() => round2(feeGroups.reduce((s, g) => s + groupRmbSubtotal(g), 0)), [feeGroups])
  const declareUsdNum = Number(form.declare_fee_usd) || 0
  const amendUsdNum = Number(form.amend_declare_fee_usd) || 0
  const otherSurUsdNum = Number(form.other_surcharge_usd) || 0
  const extraUsdTotal = round2(declareUsdNum + amendUsdNum + otherSurUsdNum)
  const usdDetailSum = useMemo(() => feeGroups.reduce((s, g) => s + (Number(g.usd_unit) || 0) * (Number(g.qty) || 0), 0), [feeGroups])
  const usdTotal = useMemo(() => round2(usdDetailSum + extraUsdTotal), [usdDetailSum, extraUsdTotal])

  const customerOptions = useMemo(() => {
    const opts = customers.filter(c => c.status === 'active')
    const currentId = form.customer_id
    if (currentId && !opts.some(o => o.id === currentId)) {
      const found = customers.find(c => c.id === currentId)
      if (found) return [...opts, found]
      if (initial?.customer) {
        return [
          ...opts,
          { id: currentId, name: initial.customer.name, contact: null, phone: null, email: null, address: null, status: 'disabled' as const },
        ]
      }
    }
    return opts
  }, [customers, form.customer_id, initial])

  const selectedCustomerObj = useMemo(() => customers.find(c => c.id === form.customer_id), [customers, form.customer_id])

  // 保存函数（供表单提交和“保存并离开”共用）
  const doSave = async (): Promise<boolean> => {
    setError('')
    const details = selectedTypes
      .map(t => ({ type: t, qty: Number(qtyMap[t]) }))
      .sort((a, b) => (CONTAINER_TYPES as readonly string[]).indexOf(a.type) - (CONTAINER_TYPES as readonly string[]).indexOf(b.type))

    if (details.length === 0) {
      setError('请至少选择一种货柜类型')
      return false
    }
    for (const d of details) {
      if (!Number.isInteger(d.qty) || d.qty < 1) {
        setError(`货柜 ${d.type} 的数量必须是大于 0 的整数`)
        return false
      }
    }
    if (!form.customer_id) {
      setError('请选择客户')
      return false
    }

    const body: Record<string, unknown> = {
      bl_number: form.bl_number,
      ship_name: form.ship_name,
      ship_owner: form.ship_owner,
      customer_id: form.customer_id,
      customer_contact: form.customer_contact,
      entry_date: form.entry_date,
      ship_date: form.ship_date || null,
      destination: form.destination,
      product_name: form.product_name,
      issue_type: form.issue_type,
      load_type: form.load_type,
      operator: form.operator,
      manifest_qty: form.manifest_qty === '' ? null : Number(form.manifest_qty),
      bl_qty: form.bl_qty === '' ? null : Number(form.bl_qty),
      customs_declared: form.customs_declared,
      customs_qty: form.customs_declared ? (form.customs_qty === '' ? null : Number(form.customs_qty)) : null,
      is_stuffed: form.is_stuffed,
      yard_address: form.is_stuffed ? form.yard_address : null,
      is_factory_stuff: form.is_factory_stuff,
      factory_address: form.is_factory_stuff ? form.factory_address : null,
      doc_status: form.doc_status,
      container_details: details,
      remark: form.remark,
    }

    if (role === 'sales') {
      body.declare_fee_usd = form.declare_fee_usd === '' ? null : Number(form.declare_fee_usd)
      body.amend_declare_fee_usd = form.amend_declare_fee_usd === '' ? null : Number(form.amend_declare_fee_usd)
      body.other_surcharge_usd = form.other_surcharge_usd === '' ? null : Number(form.other_surcharge_usd)
      body.container_fees = feeGroups.map(g => ({
        type: g.type,
        qty: Number(qtyMap[g.type]) || g.qty,
        rmb: g.rmb,
        usd_unit: Number(g.usd_unit) || 0,
      }))
      if (isEdit) {
        body.payment_status = form.payment_status
        body.collect_status = form.collect_status
      }
    }

    setSubmitting(true)
    try {
      const res = await fetch(isEdit ? `/api/shipments/${initial!.id}` : '/api/shipments', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      setSubmitting(false)
      if (!res.ok) {
        setError(data.error || '保存失败')
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return false
      }
      savedRef.current = true
      clearDraft()
      baselineRef.current = currentSnapshot
      return true
    } catch {
      setSubmitting(false)
      setError('网络错误，请重试')
      return false
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const ok = await doSave()
    if (ok) {
      router.push('/shipments')
      router.refresh()
    }
  }

  const requestLeave = (href: string) => {
    if (isDirty) {
      leaveTargetRef.current = href
      setLeaveTarget(href)
    } else {
      savedRef.current = true
      router.push(href)
    }
  }

  const handleSaveAndLeave = async () => {
    const target = leaveTarget || '/shipments'
    setLeaveTarget(null)
    leaveTargetRef.current = null
    const ok = await doSave()
    if (ok) {
      router.push(target)
      router.refresh()
    }
  }

  const handleDiscardAndLeave = () => {
    const target = leaveTarget || '/shipments'
    setLeaveTarget(null)
    leaveTargetRef.current = null
    savedRef.current = true
    router.push(target)
    router.refresh()
  }

  const handleStay = () => {
    setLeaveTarget(null)
    leaveTargetRef.current = null
  }

  if (authLoading) {
    return <div className="card p-12 text-center text-gray-500">加载用户信息...</div>
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="card p-6 sm:p-8" onClick={e => {
        // 顶部导航链接已被 document 捕获拦截；此处阻止表单内非提交跳转
      }}>
        {draftRestoredAt && !isEdit && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 bg-blue-50 border border-blue-200 text-blue-800 rounded-lg px-3 py-2 text-sm">
            <span>已恢复上次未提交的草稿（本机保存于 {draftRestoredAt}）</span>
            <button type="button" onClick={discardNewDraft} className="text-xs font-medium text-red-600 hover:underline">
              丢弃草稿，重新填写
            </button>
          </div>
        )}
        {pendingEditDraft && isEdit && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 bg-blue-50 border border-blue-200 text-blue-800 rounded-lg px-3 py-2 text-sm">
            <span>检测到本机有一份未保存的修改草稿（{pendingEditDraft.savedAt}），是否恢复？</span>
            <div className="flex gap-3 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setForm(prev => ({ ...prev, ...pendingEditDraft.data.form }))
                  setQtyMap(pendingEditDraft.data.qtyMap)
                  if (Array.isArray(pendingEditDraft.data.feeGroups)) setFeeGroups(pendingEditDraft.data.feeGroups)
                  setPendingEditDraft(null)
                }}
                className="text-primary-700 hover:underline"
              >
                恢复草稿
              </button>
              <button
                type="button"
                onClick={() => {
                  clearDraft()
                  setPendingEditDraft(null)
                }}
                className="text-red-600 hover:underline"
              >
                忽略并删除草稿
              </button>
            </div>
          </div>
        )}
        {isDirty && (
          <div className="mb-5 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-lg px-3 py-2">
            当前有未保存的修改，离开页面前会提醒您保存。
          </div>
        )}
        {error && <div className="mb-6 text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Field label="提单号" required>
            <input type="text" value={form.bl_number} onChange={e => set('bl_number', e.target.value)} className="input-field" required placeholder="如 OOLU1234567890" />
          </Field>
          <Field label="船名" required>
            <input type="text" value={form.ship_name} onChange={e => set('ship_name', e.target.value)} className="input-field" required />
          </Field>

          <Field label="客户" required>
            <div className="flex gap-2">
              <select value={form.customer_id} onChange={e => handleCustomerChange(e.target.value)} className="input-field flex-1" required disabled={loadingCustomers}>
                <option value="">{loadingCustomers ? '加载客户中...' : '请选择客户'}</option>
                {customerOptions.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.status !== 'active' ? '（已停用）' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setCustomerModalOpen(true)}
                className="btn-secondary whitespace-nowrap flex items-center gap-1 text-sm px-3"
                title="快速新增客户"
              >
                <Plus className="w-4 h-4" />
                新客户
              </button>
            </div>
          </Field>
          <Field label="客户联系人">
            <input
              type="text"
              value={form.customer_contact}
              onChange={e => set('customer_contact', e.target.value)}
              className="input-field"
              placeholder="选择客户后自动带出，可修改"
            />
            {selectedCustomerObj?.phone && <p className="text-xs text-gray-400 mt-1">客户联系电话：{selectedCustomerObj.phone}</p>}
          </Field>

          <Field label="录入日期" required>
            <input type="date" value={form.entry_date} onChange={e => set('entry_date', e.target.value)} className="input-field" required />
          </Field>
          <Field label="船期">
            <input type="date" value={form.ship_date} onChange={e => set('ship_date', e.target.value)} className="input-field" />
          </Field>

          <Field label="目的港">
            <input type="text" value={form.destination} onChange={e => set('destination', e.target.value)} className="input-field" placeholder="如 洛杉矶 / 鹿特丹" />
          </Field>
          <Field label="品名">
            <input type="text" value={form.product_name} onChange={e => set('product_name', e.target.value)} className="input-field" />
          </Field>

          {/* 出单方式 + 仓单数量 + 提单数量（仓单/提单数量紧跟出单方式后） */}
          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 bg-gray-50/60 rounded-lg p-3 border border-gray-100">
            <Field label="出单方式">
              <select value={form.issue_type} onChange={e => set('issue_type', e.target.value)} className="input-field bg-white">
                {ISSUE_TYPES.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="仓单数量（整数）">
              <input
                type="number"
                min="0"
                step="1"
                value={form.manifest_qty}
                onChange={e => set('manifest_qty', e.target.value)}
                className="input-field bg-white"
                placeholder="如 1"
              />
            </Field>
            <Field label="提单数量（整数）">
              <input
                type="number"
                min="0"
                step="1"
                value={form.bl_qty}
                onChange={e => set('bl_qty', e.target.value)}
                className="input-field bg-white"
                placeholder="如 3"
              />
            </Field>
          </div>

          <Field label="装载类型">
            <select value={form.load_type} onChange={e => set('load_type', e.target.value)} className="input-field">
              {LOAD_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="单据状态">
            <select value={form.doc_status} onChange={e => set('doc_status', e.target.value)} className="input-field">
              {DOC_STATUS.map(s => (
                <option key={s} value={s}>{STATUS_CONFIG.doc[s].label}</option>
              ))}
            </select>
          </Field>

          {/* 操作员 → 配载公司（配载公司紧跟操作员之后） */}
          <Field label="操作员">
            <input type="text" value={form.operator} onChange={e => set('operator', e.target.value)} className="input-field" placeholder="负责操作的人员姓名" />
          </Field>
          <Field label="配载公司">
            <input type="text" value={form.ship_owner} onChange={e => set('ship_owner', e.target.value)} className="input-field" placeholder="如 长荣海运 / 中远海运" />
          </Field>
        </div>

        {/* 报关 / 装箱 / 产装 */}
        <div className="mt-6 border-t border-gray-100 pt-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">报关与装箱信息</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* 报关 */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">报关</label>
                <select
                  value={form.customs_declared ? 'yes' : 'no'}
                  onChange={e => set('customs_declared', e.target.value === 'yes')}
                  className="input-field w-24"
                >
                  <option value="no">否</option>
                  <option value="yes">是</option>
                </select>
              </div>
              {form.customs_declared && (
                <Field label="报关单数量（整数）" required>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={form.customs_qty}
                    onChange={e => set('customs_qty', e.target.value)}
                    className="input-field"
                    required
                    placeholder="如 1"
                  />
                </Field>
              )}
            </div>

            {/* 装箱（独立开关） */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">装箱</label>
                <select
                  value={form.is_stuffed ? 'yes' : 'no'}
                  onChange={e => set('is_stuffed', e.target.value === 'yes')}
                  className="input-field w-24"
                >
                  <option value="no">否</option>
                  <option value="yes">是</option>
                </select>
              </div>
              {form.is_stuffed && (
                <Field label="堆场详细地址">
                  <input
                    type="text"
                    value={form.yard_address}
                    onChange={e => set('yard_address', e.target.value)}
                    className="input-field"
                    placeholder="请输入堆场详细地址"
                  />
                </Field>
              )}
            </div>

            {/* 产装（独立开关） */}
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">产装</label>
                <select
                  value={form.is_factory_stuff ? 'yes' : 'no'}
                  onChange={e => set('is_factory_stuff', e.target.value === 'yes')}
                  className="input-field w-24"
                >
                  <option value="no">否</option>
                  <option value="yes">是</option>
                </select>
              </div>
              {form.is_factory_stuff && (
                <Field label="产装详细地址">
                  <input
                    type="text"
                    value={form.factory_address}
                    onChange={e => set('factory_address', e.target.value)}
                    className="input-field"
                    placeholder="请输入产装详细地址"
                  />
                </Field>
              )}
            </div>
          </div>
        </div>

        {/* 货柜类型与数量 */}
        <div className="mt-6 border-t border-gray-100 pt-6">
          <div className="flex flex-wrap items-center justify-between mb-3">
            <label className="text-sm font-medium text-gray-700">
              货柜类型及数量 <span className="text-red-500">*</span>（先勾选箱型，再填写数量）
            </label>
            <span className="text-xs text-gray-500">合计 {totalQty} 个柜</span>
          </div>
          <div className="flex flex-wrap gap-2.5 mb-4">
            {CONTAINER_TYPES.map(type => {
              const active = qtyMap[type] !== undefined
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleType(type)}
                  className={`px-3.5 py-2 rounded-lg border text-sm transition-colors ${
                    active ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 border-gray-300 hover:border-primary-400'
                  }`}
                >
                  {type}
                </button>
              )
            })}
          </div>

          {selectedTypes.length === 0 ? (
            <p className="text-sm text-gray-400 bg-gray-50 rounded-lg p-4">尚未选择货柜类型</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {selectedTypes.map(type => (
                <div key={type} className="flex items-center gap-3 bg-primary-50/50 border border-primary-100 rounded-lg p-3">
                  <span className="font-semibold text-primary-700 w-16">{type}</span>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    step={1}
                    value={qtyMap[type]}
                    onChange={e => setContainerQty(type, parseInt(e.target.value, 10))}
                    className="input-field flex-1 text-center"
                    required
                  />
                  <span className="text-sm text-gray-500">个</span>
                  <button type="button" onClick={() => toggleType(type)} className="text-gray-400 hover:text-red-500" title="移除">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 业务员专属：按箱型分组的费用明细、申报费USD、合计 */}
        {role === 'sales' && (
          <div className="mt-6 border-t border-gray-100 pt-6">
            <div className="flex flex-wrap items-center justify-between mb-4 gap-2">
              <h3 className="text-sm font-semibold text-gray-700">费用明细与合计（仅业务员可见）</h3>
              {feeGroups.length > 0 && (
                <p className="text-xs text-gray-500">每个箱型的子费用默认值 = 单价 × 数量，可直接修改</p>
              )}
            </div>

            {/* 申报费 / 改申报费 / 其他附加费（均为美元，手填，全部计入 USD 费用合计） */}
            <div className="mb-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="申报费（美元）">
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.declare_fee_usd}
                  onChange={e => { const v = e.target.value; if (v === '' || /^\d*\.?\d*$/.test(v)) set('declare_fee_usd', v) }}
                  className="input-field"
                  placeholder="手填美元金额"
                />
              </Field>
              <Field label="改申报费（美元）">
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.amend_declare_fee_usd}
                  onChange={e => { const v = e.target.value; if (v === '' || /^\d*\.?\d*$/.test(v)) set('amend_declare_fee_usd', v) }}
                  className="input-field"
                  placeholder="手填美元金额"
                />
              </Field>
              <Field label="其他附加费（美元）">
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.other_surcharge_usd}
                  onChange={e => { const v = e.target.value; if (v === '' || /^\d*\.?\d*$/.test(v)) set('other_surcharge_usd', v) }}
                  className="input-field"
                  placeholder="手填美元金额"
                />
              </Field>
            </div>

            {feeGroups.length === 0 ? (
              <p className="text-sm text-gray-400 bg-gray-50 rounded-lg p-4">请先在上面勾选货柜类型，系统会自动生成对应费用明细。</p>
            ) : (
              <div className="space-y-4">
                {feeGroups.map(g => {
                  const usdSub = round2((Number(g.usd_unit) || 0) * (Number(g.qty) || 0))
                  return (
                    <div key={g.type} className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="bg-primary-600 text-white text-xs font-semibold px-2.5 py-1 rounded-md">{g.type}</span>
                          <span className="text-sm text-gray-600">数量：<b>{qtyMap[g.type] ?? g.qty}</b> 柜</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm">
                          <span className="text-gray-600">组 RMB 小计：<b className="text-gray-900">¥{groupRmbSubtotal(g).toLocaleString()}</b></span>
                          <button
                            type="button"
                            onClick={() => resetGroupDefault(g.type)}
                            className="text-xs text-primary-600 hover:underline flex items-center gap-1"
                            title="将本组 RMB 子费用恢复为该箱型默认单价×数量"
                          >
                            <RotateCcw className="w-3 h-3" />
                            重置RMB默认价
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                        {RMB_FEE_ITEMS.map(item => (
                          <div key={item.key}>
                            <label className="block text-xs text-gray-600 mb-1">{item.label}（元）</label>
                            <MoneyInput
                              value={g.rmb[item.key as RmbKey]}
                              onChange={n => updateGroupRmb(g.type, item.key as RmbKey, n)}
                              className="input-field text-sm py-1.5 bg-white"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-end gap-4 pt-2 border-t border-gray-200/70">
                        <div className="w-48">
                          <label className="block text-xs text-gray-600 mb-1">USD 单价（每柜，美元）</label>
                          <MoneyInput
                            value={g.usd_unit}
                            onChange={n => updateGroupUsdUnit(g.type, n)}
                            className="input-field text-sm py-1.5 bg-white"
                            placeholder="手填美元单价，如 1200"
                          />
                        </div>
                        <div className="text-sm text-gray-600 pb-2">
                          USD 小计 = 单价 × {g.qty} = <b className="text-gray-900">${usdSub.toLocaleString()}</b>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* 合计栏 */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-primary-50 border border-primary-100 p-4">
                <p className="text-xs text-primary-700 mb-1">RMB 费用合计（自动汇总，不可手改）</p>
                <p className="text-2xl font-bold text-primary-800">¥{rmbTotal.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">等于各箱型 8 项 RMB 子费用之和</p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4">
                <p className="text-xs text-emerald-700 mb-1">USD 费用合计（自动汇总，含各项美元附加费）</p>
                <p className="text-2xl font-bold text-emerald-800">${usdTotal.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">
                  箱型 USD ${round2(usdDetailSum).toLocaleString()} + 申报费 ${declareUsdNum.toLocaleString()} + 改申报费 ${amendUsdNum.toLocaleString()} + 其他附加费 ${otherSurUsdNum.toLocaleString()}
                </p>
              </div>
            </div>

            {/* 支付与收款状态（仅编辑页显示；新建默认未支付/未收款） */}
            {isEdit && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6 pt-5 border-t border-gray-100">
                <Field label="支付状态">
                  <select value={form.payment_status} onChange={e => set('payment_status', e.target.value)} className="input-field">
                    {PAYMENT_STATUS.map(s => (
                      <option key={s} value={s}>{STATUS_CONFIG.payment[s].label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="收款状态">
                  <select value={form.collect_status} onChange={e => set('collect_status', e.target.value)} className="input-field">
                    {COLLECT_STATUS.map(s => (
                      <option key={s} value={s}>{STATUS_CONFIG.collect[s].label}</option>
                    ))}
                  </select>
                </Field>
              </div>
            )}
            {!isEdit && (
              <p className="text-xs text-gray-500 mt-3">
                新建单据的支付状态、收款状态默认分别为「未支付」「未收款」，保存后可在编辑页修改。
              </p>
            )}
          </div>
        )}

        <div className="mt-6">
          <Field label="备注">
            <textarea rows={3} value={form.remark} onChange={e => set('remark', e.target.value)} className="input-field" placeholder="其他需要说明的信息" />
          </Field>
        </div>

        <div className="mt-8 flex justify-end gap-3">
          <button type="button" onClick={() => requestLeave('/shipments')} className="btn-secondary px-6">
            返回/取消
          </button>
          <button type="submit" disabled={submitting} className="btn-primary px-8 disabled:opacity-50">
            {submitting ? '保存中...' : isEdit ? '保存修改' : '保存发货单'}
          </button>
        </div>
      </form>

      <CustomerModal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        onSaved={customer => {
          setCustomers(prev => [...prev, customer].sort((a, b) => a.name.localeCompare(b.name)))
          if (customer.status === 'active') {
            setForm(prev => ({ ...prev, customer_id: customer.id, customer_contact: customer.contact || '' }))
          }
        }}
      />

      {/* 未保存离开确认弹窗 */}
      {leaveTarget !== null && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">当前发货单尚未保存</h3>
            </div>
            <div className="text-sm text-gray-600 mb-6 space-y-2"><p>您有刚录入或修改的内容还未提交保存到系统，是否先保存此单？</p><p className="text-xs text-gray-400">（您的输入已自动保存在本机浏览器草稿中，选择“不保存直接离开”后下次仍可恢复）</p></div>
            <div className="space-y-2.5">
              <button
                onClick={handleSaveAndLeave}
                disabled={submitting}
                className="w-full btn-primary flex items-center justify-center gap-2 py-2.5 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {submitting ? '正在保存...' : '保存此单并离开'}
              </button>
              <button onClick={handleDiscardAndLeave} disabled={submitting} className="w-full btn-secondary py-2.5 text-red-600 hover:bg-red-50 disabled:opacity-50">
                不保存，直接离开
              </button>
              <button onClick={handleStay} disabled={submitting} className="w-full text-gray-600 hover:bg-gray-50 py-2.5 rounded-lg text-sm font-medium">
                继续录入（留在本页）
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** 金额输入框：支持自由清空、输入小数点，不会把空值立即强制变回 0 */
function MoneyInput({
  value,
  onChange,
  className,
  placeholder,
}: {
  value: number
  onChange: (n: number) => void
  className?: string
  placeholder?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft !== null ? draft : (value === 0 || value === undefined || value === null ? '' : String(value))

  return (
    <input
      type="text"
      inputMode="decimal"
      value={shown}
      placeholder={placeholder ?? '0'}
      onFocus={e => {
        const el = e.currentTarget
        const s = value === 0 || value === undefined || value === null ? '' : String(value)
        setDraft(s)
        if (s !== '') requestAnimationFrame(() => { try { el.select() } catch {} })
      }}
      onChange={e => {
        const v = e.target.value
        if (v !== '' && !/^\d*\.?\d{0,4}$/.test(v)) return
        setDraft(v)
        const n = v === '' ? 0 : Number(v)
        onChange(Number.isFinite(n) ? n : 0)
      }}
      onBlur={() => setDraft(null)}
      className={className || 'input-field'}
    />
  )
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  )
}
