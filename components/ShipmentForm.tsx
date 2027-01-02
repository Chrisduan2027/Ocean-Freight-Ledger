'use client'

import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, RotateCcw, AlertTriangle, Save, CheckCircle, LockKeyhole, Unlock } from 'lucide-react'
import { useAuth } from './AuthContext'
import CustomerModal, { type Customer } from './CustomerModal'
import PaymentFields, { paymentStateFromRecord, type PaymentFormValues } from './PaymentFields'
import {
  CONTAINER_TYPES,
  DOC_STATUS,
  FEE_STATUS,
  ISSUE_TYPES,
  LOAD_TYPES,
  STATUS_CONFIG,
  type Role,
} from '@/lib/constants'
import {
  PER_TYPE_RMB_ITEMS,
  PER_BL_RMB_ITEMS,
  buildInitialFeeState,
  defaultPerBlRmb,
  defaultPerTypeRmb,
  groupRmbSubtotal,
  perBlRmbTotal,
  round2,
  syncFeeGroups,
  type ContainerFeeGroup,
  type PerBlRmb,
  type PerBlRmbKey,
  type PerTypeRmbKey,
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
  fee_status?: string
  payment_status?: string
  collect_status?: string
  rmb_fee?: number | null
  usd_fee?: number | null
  declare_fee_usd?: number | null
  amend_declare_fee_usd?: number | null
  other_surcharge_usd?: number | null
  pay_rmb_total?: number | null
  pay_usd_total?: number | null
  pay_rmb_other?: number | null
  pay_usd_other?: number | null
  pay_remark?: string | null
  pay_detail_remark?: string | null
  container_types?: string[]
  container_details?: { type: string; qty: number }[] | null
  container_fees?: ContainerFeeGroup[] | null
  per_bl_rmb_fees?: Partial<PerBlRmb> | null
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

function makeFormState(initial?: ShipmentRecord | null) {
  return {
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
    doc_status: initial?.doc_status || 'processing',
    fee_status: initial?.fee_status || 'processing',
    collect_status: initial?.collect_status || 'uncollected',
    declare_fee_usd: initial?.declare_fee_usd != null ? String(initial.declare_fee_usd) : '',
    amend_declare_fee_usd: initial?.amend_declare_fee_usd != null ? String(initial.amend_declare_fee_usd) : '',
    other_surcharge_usd: initial?.other_surcharge_usd != null ? String(initial.other_surcharge_usd) : '',
    remark: initial?.remark || '',
  }
}

type FormState = ReturnType<typeof makeFormState>

function buildSnapshot(
  form: FormState,
  qtyMap: Record<string, number>,
  feeGroups: ContainerFeeGroup[],
  perBlRmb: PerBlRmb,
  payForm: PaymentFormValues,
  role?: Role
): string {
  const isSales = role === 'sales'
  const cleanForm: Record<string, unknown> = { ...form }
  if (!isSales) {
    for (const k of ['collect_status', 'declare_fee_usd', 'amend_declare_fee_usd', 'other_surcharge_usd']) cleanForm[k] = ''
  }
  return JSON.stringify({
    form: cleanForm,
    qtyMap,
    feeGroups: isSales ? feeGroups : [],
    perBlRmb: isSales ? perBlRmb : null,
    payForm: isSales ? payForm : null,
  })
}

export default function ShipmentForm({ initial }: { initial?: ShipmentRecord | null }) {
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const role = user?.role
  const isSales = role === 'sales'
  const recordId = initial?.id || null
  const isEdit = Boolean(recordId)

  const [serverDocStatus, setServerDocStatus] = useState<string>(initial?.doc_status || 'processing')
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(() => {
    if (!initial) return true
    if (role === 'sales') return false
    return initial.doc_status === 'processing' || initial.doc_status === 'pending'
  })
  const [manualDocStatus, setManualDocStatus] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState('')

  // 权限初始化（用户信息加载完成后按角色校准一次初始锁定状态）
  const permInitRef = useRef(false)
  useEffect(() => {
    if (authLoading || permInitRef.current) return
    permInitRef.current = true
    if (!initial) {
      setMaintenanceMode(true)
    } else {
      setMaintenanceMode(role === 'operator' && (initial.doc_status === 'processing' || initial.doc_status === 'pending'))
    }
  }, [authLoading, role, initial])

  const [customers, setCustomers] = useState<Customer[]>([])
  const [loadingCustomers, setLoadingCustomers] = useState(true)
  const [customerModalOpen, setCustomerModalOpen] = useState(false)

  const [form, setForm] = useState<FormState>(() => makeFormState(initial))
  const [payForm, setPayForm] = useState<PaymentFormValues>(() => paymentStateFromRecord(initial))
  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => initialQtyMap(initial))

  const [feeGroups, setFeeGroups] = useState<ContainerFeeGroup[]>(() => buildInitialFeeState(initial).feeGroups)
  const [perBlRmb, setPerBlRmb] = useState<PerBlRmb>(() => buildInitialFeeState(initial).perBlRmb)

  // 编辑权限计算
  const basicEditable = !isEdit || maintenanceMode
  const financeEditable = isSales && (!isEdit || serverDocStatus === 'completed' || maintenanceMode)

  const draftKey = useMemo(
    () => (user?.username ? `shipment_draft_${recordId || 'new'}_${user.username}` : null),
    [user?.username, recordId]
  )
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null)
  const [draftReady, setDraftReady] = useState(false)
  const [pendingEditDraft, setPendingEditDraft] = useState<{
    savedAt: string
    data: {
      form: FormState
      qtyMap: Record<string, number>
      feeGroups: ContainerFeeGroup[]
      perBlRmb?: PerBlRmb
      payForm?: PaymentFormValues
      manualDocStatus?: string | null
      maintenanceMode?: boolean
    }
  } | null>(null)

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
            if (parsed.data.perBlRmb && typeof parsed.data.perBlRmb === 'object') {
              setPerBlRmb({ ...defaultPerBlRmb(), ...parsed.data.perBlRmb })
            }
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
  }, [user?.username, draftKey, draftReady])

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null)
  const leaveTargetRef = useRef<string | null>(null)
  const savedRef = useRef(false)
  const baselineRef = useRef<string | null>(null)

  // 脏数据（未保存改动）计算
  const currentSnapshot = useMemo(
    () => buildSnapshot(form, qtyMap, feeGroups, perBlRmb, payForm, role),
    [form, qtyMap, feeGroups, perBlRmb, payForm, role]
  )
  const isDirty = !authLoading && baselineRef.current !== null && currentSnapshot !== baselineRef.current

  // 自动保存草稿到 localStorage（仅在有未保存改动时写入）
  useEffect(() => {
    if (!draftKey || !draftReady || authLoading || !isDirty) return
    try {
      const payload = JSON.stringify({
        savedAt: new Date().toISOString(),
        data: {
          form,
          qtyMap,
          feeGroups: isSales ? feeGroups : [],
          perBlRmb: isSales ? perBlRmb : undefined,
          payForm: isSales ? payForm : undefined,
          manualDocStatus,
          maintenanceMode,
        },
      })
      localStorage.setItem(draftKey, payload)
    } catch {
      // storage full or disabled -> ignore silently
    }
  }, [form, qtyMap, feeGroups, perBlRmb, payForm, draftKey, draftReady, authLoading, isDirty, isSales, manualDocStatus, maintenanceMode])

  useEffect(() => {
    if (!authLoading && baselineRef.current === null) {
      baselineRef.current = currentSnapshot
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, currentSnapshot])

  const clearDraft = () => {
    if (draftKey) {
      try { localStorage.removeItem(draftKey) } catch {}
    }
  }

  const discardNewDraft = () => {
    clearDraft()
    setQtyMap({})
    setFeeGroups([])
    setPerBlRmb(defaultPerBlRmb())
    setForm(makeFormState(null))
    setPayForm(paymentStateFromRecord(null))
    setManualDocStatus(null)
    setMaintenanceMode(true)
    setDraftRestoredAt(null)
  }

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

  const set = (key: string, value: string | boolean) => {
    setSaveMessage('')
    setForm(prev => ({ ...prev, [key]: value }))
  }

  const setPay = (key: keyof PaymentFormValues, value: string) => {
    setSaveMessage('')
    setPayForm(prev => ({ ...prev, [key]: value }))
  }

  const handleDocStatusChange = (v: string) => {
    setSaveMessage('')
    set('doc_status', v)
    setManualDocStatus(v)
    if (v === 'processing' || v === 'pending') {
      setMaintenanceMode(true)
    }
    // 选择「完成 / 已取消」时暂不锁输入框，等保存成功后再按最新状态锁定，避免新建时漏传基础字段
  }

  const handleUnlockBasic = () => {
    setSaveMessage('')
    setMaintenanceMode(true)
    setManualDocStatus('processing')
    setForm(prev => ({ ...prev, doc_status: 'processing' }))
  }

  const handleCustomerChange = (cid: string) => {
    const c = customers.find(x => x.id === cid)
    setForm(prev => ({ ...prev, customer_id: cid, customer_contact: c?.contact || '' }))
  }

  // 同步费用分组与货柜数量
  const syncFeesWithQtyMap = (nextQty: Record<string, number>, prevQty: Record<string, number>) => {
    const details = mapToDetails(nextQty)
    setFeeGroups(prev => {
      const base = syncFeeGroups(details, prev)
      return base.map(g => {
        const prevGroup = prev.find(p => p.type === g.type)
        const oldQ = prevQty[g.type]
        if (prevGroup && oldQ && oldQ !== g.qty && oldQ > 0) {
          const scaled = { ...g.rmb }
          for (const item of PER_TYPE_RMB_ITEMS) {
            scaled[item.key as PerTypeRmbKey] = round2((prevGroup.rmb[item.key as PerTypeRmbKey] * g.qty) / oldQ)
          }
          return { ...g, rmb: scaled }
        }
        return g
      })
    })
  }

  const toggleType = (type: string) => {
    if (!basicEditable) return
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
    if (!basicEditable) return
    const next = { ...qtyMap, [type]: Number.isNaN(qty) ? 0 : qty }
    setQtyMap(next)
    syncFeesWithQtyMap(next, qtyMap)
  }

  const resetGroupDefault = (type: string) => {
    if (!financeEditable) return
    const qty = Number(qtyMap[type]) || 1
    setFeeGroups(prev => prev.map(g => (g.type === type ? { ...g, rmb: defaultPerTypeRmb(type, qty) } : g)))
  }

  const resetAllRmbDefaults = () => {
    if (!financeEditable) return
    if (!window.confirm('将按当前箱型和数量，把整票 RMB 费用重置为默认价（按柜默认价 + 按单文件费500/舱单费100/电放费300，改单费和其他清零）？\n\n已手动修改的 RMB 金额会被默认值替换，美元费用不受影响。')) return
    const details = mapToDetails(qtyMap)
    setFeeGroups(prev => syncFeeGroups(details, prev).map(g => ({
      ...g,
      rmb: defaultPerTypeRmb(g.type, Number(qtyMap[g.type]) || g.qty),
    })))
    setPerBlRmb(defaultPerBlRmb())
  }

  const updatePerBlRmb = (key: PerBlRmbKey, n: number) => {
    if (!financeEditable) return
    setPerBlRmb(prev => ({ ...prev, [key]: Number.isFinite(n) && n >= 0 ? n : 0 }))
  }

  const updateGroupRmb = (type: string, key: PerTypeRmbKey, n: number) => {
    setFeeGroups(prev =>
      prev.map(g => (g.type === type ? { ...g, rmb: { ...g.rmb, [key]: Number.isFinite(n) && n >= 0 ? n : 0 } } : g))
    )
  }

  const updateGroupUsdUnit = (type: string, n: number) => {
    setFeeGroups(prev => prev.map(g => (g.type === type ? { ...g, usd_unit: Number.isFinite(n) && n >= 0 ? n : 0 } : g)))
  }

  const selectedTypes = CONTAINER_TYPES.filter(t => qtyMap[t] !== undefined)
  const totalQty = useMemo(() => selectedTypes.reduce((s, t) => s + Math.max(0, Number(qtyMap[t]) || 0), 0), [selectedTypes, qtyMap])

  const groupRmbSum = useMemo(() => round2(feeGroups.reduce((s, g) => s + groupRmbSubtotal(g), 0)), [feeGroups])
  const perBlSum = useMemo(() => perBlRmbTotal(perBlRmb), [perBlRmb])
  const rmbTotal = useMemo(() => round2(groupRmbSum + perBlSum), [groupRmbSum, perBlSum])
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

  // 保存函数：'save'=业务保存修改；'submit'=提交业务数据（完成）；'finance'=提交财务数据（不改单据状态）
  const doSave = async (action: 'save' | 'submit' | 'finance'): Promise<ShipmentRecord | null> => {
    setError('')
    setSaveMessage('')

    if (action !== 'finance' && basicEditable) {
      if (!form.bl_number.trim()) {
        setError('提单号不能为空')
        return null
      }
      if (!form.ship_name.trim()) {
        setError('船名不能为空')
        return null
      }
      if (!form.customer_id) {
        setError('请选择客户')
        return null
      }
      const details = selectedTypes
        .map(t => ({ type: t, qty: Number(qtyMap[t]) }))
        .sort((a, b) => (CONTAINER_TYPES as readonly string[]).indexOf(a.type) - (CONTAINER_TYPES as readonly string[]).indexOf(b.type))
      if (details.length === 0) {
        setError('请至少选择一种货柜类型')
        return null
      }
      for (const d of details) {
        if (!Number.isInteger(d.qty) || d.qty < 1) {
          setError(`货柜 ${d.type} 的数量必须是大于 0 的整数`)
          return null
        }
      }
      if (form.customs_declared) {
        const cq = Number(form.customs_qty)
        if (!Number.isInteger(cq) || cq < 1) {
          setError('报关选择「是」时，请填写大于 0 的整数报关单数量')
          return null
        }
      }
    }

    const body: Record<string, unknown> = {
      status_action: action,
      unlock_basic: isEdit ? maintenanceMode : action !== 'finance',
    }
    if (action !== 'finance' && manualDocStatus) body.manual_doc_status = manualDocStatus

    if (action !== 'finance' && basicEditable) {
      const details = selectedTypes
        .map(t => ({ type: t, qty: Number(qtyMap[t]) }))
        .sort((a, b) => (CONTAINER_TYPES as readonly string[]).indexOf(a.type) - (CONTAINER_TYPES as readonly string[]).indexOf(b.type))
      Object.assign(body, {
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
        container_details: details,
        remark: form.remark,
      })
    }

    if (isSales && financeEditable) {
      body.declare_fee_usd = form.declare_fee_usd === '' ? null : Number(form.declare_fee_usd)
      body.amend_declare_fee_usd = form.amend_declare_fee_usd === '' ? null : Number(form.amend_declare_fee_usd)
      body.other_surcharge_usd = form.other_surcharge_usd === '' ? null : Number(form.other_surcharge_usd)
      body.fee_status = form.fee_status
      body.per_bl_rmb_fees = perBlRmb
      body.container_fees = feeGroups.map(g => ({
        type: g.type,
        qty: Number(qtyMap[g.type]) || g.qty,
        rmb: g.rmb,
        usd_unit: Number(g.usd_unit) || 0,
      }))
      if (isEdit) {
        body.collect_status = form.collect_status
        Object.assign(body, payForm)
      }
    }

    setSubmitting(true)
    try {
      const res = await fetch(isEdit ? `/api/shipments/${recordId}` : '/api/shipments', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      setSubmitting(false)
      if (!res.ok) {
        setError(data.error || '保存失败')
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return null
      }

      // 用服务端返回的数据同步本地状态（确保合计、状态完全一致）
      const savedRec = data as ShipmentRecord
      const nextForm =
        action === 'finance'
          ? {
              ...form,
              fee_status: savedRec.fee_status || form.fee_status,
              collect_status: savedRec.collect_status || form.collect_status,
              declare_fee_usd: savedRec.declare_fee_usd != null ? String(savedRec.declare_fee_usd) : '',
              amend_declare_fee_usd: savedRec.amend_declare_fee_usd != null ? String(savedRec.amend_declare_fee_usd) : '',
              other_surcharge_usd: savedRec.other_surcharge_usd != null ? String(savedRec.other_surcharge_usd) : '',
            }
          : makeFormState(savedRec)
      if (!isSales) {
        nextForm.collect_status = form.collect_status
        nextForm.declare_fee_usd = form.declare_fee_usd
        nextForm.amend_declare_fee_usd = form.amend_declare_fee_usd
        nextForm.other_surcharge_usd = form.other_surcharge_usd
      }
      const nextQtyMap = action === 'finance' ? qtyMap : initialQtyMap(savedRec)
      const nextFeeGroups = isSales ? buildInitialFeeState(savedRec).feeGroups : feeGroups
      const nextPerBlRmb = isSales ? buildInitialFeeState(savedRec).perBlRmb : perBlRmb
      const nextPayForm = isSales ? paymentStateFromRecord(savedRec) : payForm
      const nextMaintenance =
        action === 'finance'
          ? maintenanceMode
          : action === 'save'
            ? role === 'sales'
              ? savedRec.doc_status === 'completed'
                ? false
                : savedRec.doc_status === 'cancelled'
                  ? false
                  : maintenanceMode
              : savedRec.doc_status === 'processing' || savedRec.doc_status === 'pending'
            : maintenanceMode

      // baseline 更新：纯财务保存时只更新财务部分的基线，保留页面上未保存的基础改动（不清空也不误标为已保存）
      let baselineForm = nextForm
      let baselineQty = nextQtyMap
      if (action === 'finance' && baselineRef.current) {
        try {
          const prevBase = JSON.parse(baselineRef.current)
          if (prevBase && prevBase.form) {
            const financeKeys = ['fee_status', 'collect_status', 'declare_fee_usd', 'amend_declare_fee_usd', 'other_surcharge_usd']
            baselineForm = { ...nextForm }
            for (const k of Object.keys(nextForm)) {
              if (!financeKeys.includes(k) && k in prevBase.form) {
                ;(baselineForm as Record<string, unknown>)[k] = prevBase.form[k]
              }
            }
            if (prevBase.qtyMap) baselineQty = prevBase.qtyMap
          }
        } catch {
          // ignore parse failure, fallback to nextForm
        }
      }

      baselineRef.current = buildSnapshot(baselineForm, baselineQty, nextFeeGroups, nextPerBlRmb, nextPayForm, role)
      setForm(nextForm)
      setQtyMap(nextQtyMap)
      setFeeGroups(nextFeeGroups)
      setPerBlRmb(nextPerBlRmb)
      setPayForm(nextPayForm)
      setServerDocStatus(savedRec.doc_status)
      if (action !== 'finance') setManualDocStatus(null)
      setMaintenanceMode(nextMaintenance)
      savedRef.current = false
      clearDraft()
      setSaveMessage(
        action === 'finance'
          ? `财务数据已保存！单据状态保持「${STATUS_CONFIG.doc[savedRec.doc_status as keyof typeof STATUS_CONFIG.doc]?.label || savedRec.doc_status}」未变`
          : `已保存成功！当前单据状态：${STATUS_CONFIG.doc[savedRec.doc_status as keyof typeof STATUS_CONFIG.doc]?.label || savedRec.doc_status}`
      )
      return savedRec
    } catch {
      setSubmitting(false)
      setError('网络错误，请重试')
      return null
    }
  }

  const handleSaveOnly = async () => {
    const wasEdit = isEdit
    const data = await doSave('save')
    if (!data) return
    if (!wasEdit) {
      // 新建保存后留在该单据的编辑页（切换为正式编辑地址，避免重复新建）
      savedRef.current = true
      clearDraft()
      router.replace(`/shipments/${data.id}/edit`)
      router.refresh()
    }
  }

  const handleSubmitComplete = async () => {
    const data = await doSave('submit')
    if (!data) return
    savedRef.current = true
    clearDraft()
    router.push('/shipments')
    router.refresh()
  }

  const handleSubmitFinance = async () => {
    await doSave('finance')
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
    const data = await doSave(isSales && !basicEditable ? 'finance' : 'save')
    if (data) {
      savedRef.current = true
      clearDraft()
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

  const showBusinessGroup = !isEdit || basicEditable || manualDocStatus !== null
  const showFinanceGroup = isSales && isEdit && financeEditable

  const docLabel = (v: string) => STATUS_CONFIG.doc[v as keyof typeof STATUS_CONFIG.doc]?.label || v

  return (
    <>
      <form
        onSubmit={e => {
          e.preventDefault()
          if (submitting) return
          if (!showBusinessGroup && showFinanceGroup) handleSubmitFinance()
          else handleSaveOnly()
        }}
        className="card p-6 sm:p-8"
      >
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
                  const restoredForm = { ...makeFormState(initial), ...pendingEditDraft.data.form }
                  setForm(restoredForm)
                  setQtyMap(pendingEditDraft.data.qtyMap)
                  if (Array.isArray(pendingEditDraft.data.feeGroups)) setFeeGroups(pendingEditDraft.data.feeGroups)
                  if (pendingEditDraft.data.perBlRmb) setPerBlRmb({ ...defaultPerBlRmb(), ...pendingEditDraft.data.perBlRmb })
                  if (pendingEditDraft.data.payForm && isSales) setPayForm(pendingEditDraft.data.payForm)
                  setMaintenanceMode(pendingEditDraft.data.maintenanceMode !== undefined ? pendingEditDraft.data.maintenanceMode : restoredForm.doc_status !== initial?.doc_status)
                  setManualDocStatus(
                    pendingEditDraft.data.manualDocStatus !== undefined
                      ? pendingEditDraft.data.manualDocStatus
                      : restoredForm.doc_status !== initial?.doc_status
                        ? restoredForm.doc_status
                        : null
                  )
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

        {saveMessage && (
          <div className="mb-5 text-sm bg-green-50 text-green-800 border border-green-200 rounded-lg px-4 py-3 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        {isEdit && !basicEditable && form.doc_status !== 'cancelled' && (
          <div className="mb-5 text-xs bg-gray-50 text-gray-700 border border-gray-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <LockKeyhole className="w-4 h-4 text-gray-500 shrink-0" />
              <span>
                {isSales
                  ? serverDocStatus === 'completed'
                    ? '「完成」单据：基础信息只读，可直接修改下方财务与付款信息，点绿色「提交财务数据」保存（不会改变单据状态）。如需改基础信息请解锁维护。'
                    : '非「完成」单据：业务员默认只读。如需协助维护，请解锁基础信息后再修改。'
                  : '当前单据基础信息已锁定。如需修改基础信息，请解锁维护或将单据状态切换为「处理中」。'}
              </span>
            </span>
            <button
              type="button"
              onClick={handleUnlockBasic}
              className="text-xs font-medium text-primary-700 bg-primary-50 hover:bg-primary-100 border border-primary-200 rounded-md px-2.5 py-1.5 flex items-center gap-1"
            >
              <Unlock className="w-3.5 h-3.5" />
              维护基础信息
            </button>
          </div>
        )}

        {isEdit && maintenanceMode && (
          <div className="mb-5 text-xs bg-amber-50 text-amber-900 border border-amber-200 rounded-lg px-4 py-2.5">
            当前处于「维护模式」：基础信息已解锁可改。「保存修改 / 提交业务数据」会改单据状态；右侧「提交财务数据」只保存财务与付款信息，<strong>不改变单据状态</strong>。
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
            <input type="text" value={form.bl_number} onChange={e => set('bl_number', e.target.value)} disabled={!basicEditable} className="input-field" required placeholder="如 OOLU1234567890" />
          </Field>
          <Field label="船名" required>
            <input type="text" value={form.ship_name} onChange={e => set('ship_name', e.target.value)} disabled={!basicEditable} className="input-field" required />
          </Field>

          <Field label="客户" required>
            <div className="flex gap-2">
              <select value={form.customer_id} onChange={e => handleCustomerChange(e.target.value)} disabled={!basicEditable || loadingCustomers} className="input-field flex-1" required>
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
                disabled={!basicEditable}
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
              disabled={!basicEditable}
              className="input-field"
              placeholder="选择客户后自动带出，可修改"
            />
            {selectedCustomerObj?.phone && <p className="text-xs text-gray-400 mt-1">客户联系电话：{selectedCustomerObj.phone}</p>}
          </Field>

          <Field label="录入日期" required>
            <input type="date" value={form.entry_date} onChange={e => set('entry_date', e.target.value)} disabled={!basicEditable} className="input-field" required />
          </Field>
          <Field label="船期">
            <input type="date" value={form.ship_date} onChange={e => set('ship_date', e.target.value)} disabled={!basicEditable} className="input-field" />
          </Field>

          <Field label="目的港">
            <input type="text" value={form.destination} onChange={e => set('destination', e.target.value)} disabled={!basicEditable} className="input-field" placeholder="如 洛杉矶 / 鹿特丹" />
          </Field>
          <Field label="品名">
            <input type="text" value={form.product_name} onChange={e => set('product_name', e.target.value)} disabled={!basicEditable} className="input-field" />
          </Field>

          {/* 出单方式 + 仓单数量 + 提单数量 */}
          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 bg-gray-50/60 rounded-lg p-3 border border-gray-100">
            <Field label="出单方式">
              <select value={form.issue_type} onChange={e => set('issue_type', e.target.value)} disabled={!basicEditable} className="input-field bg-white">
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
                disabled={!basicEditable}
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
                disabled={!basicEditable}
                className="input-field bg-white"
                placeholder="如 3"
              />
            </Field>
          </div>

          <Field label="装载类型">
            <select value={form.load_type} onChange={e => set('load_type', e.target.value)} disabled={!basicEditable} className="input-field">
              {LOAD_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-700">单据状态</label>
              {isEdit && !basicEditable && (
                <button type="button" onClick={handleUnlockBasic} className="text-xs text-primary-600 hover:underline">
                  转为处理中并维护
                </button>
              )}
            </div>
            <select value={form.doc_status} onChange={e => handleDocStatusChange(e.target.value)} className="input-field">
              {DOC_STATUS.map(s => (
                <option key={s} value={s}>{STATUS_CONFIG.doc[s].label}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">
              {manualDocStatus
                ? `已手动选择「${docLabel(manualDocStatus)}」：点「保存修改」按此状态保存（点「提交」仍设为完成）`
                : '可手动选择（含已取消）；不手动改时点「保存修改」为处理中、点「提交」为完成'}
            </p>
          </div>

          <Field label="操作员">
            <input type="text" value={form.operator} onChange={e => set('operator', e.target.value)} disabled={!basicEditable} className="input-field" placeholder="负责操作的人员姓名" />
          </Field>
          <Field label="配载公司">
            <input type="text" value={form.ship_owner} onChange={e => set('ship_owner', e.target.value)} disabled={!basicEditable} className="input-field" placeholder="如 长荣海运 / 中远海运" />
          </Field>
        </div>

        {/* 报关 / 装箱 / 产装 */}
        <div className="mt-6 border-t border-gray-100 pt-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">报关与装箱信息</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">报关</label>
                <select
                  value={form.customs_declared ? 'yes' : 'no'}
                  onChange={e => set('customs_declared', e.target.value === 'yes')}
                  disabled={!basicEditable}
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
                    disabled={!basicEditable}
                    className="input-field"
                    placeholder="如 1"
                  />
                </Field>
              )}
            </div>

            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">装箱</label>
                <select
                  value={form.is_stuffed ? 'yes' : 'no'}
                  onChange={e => set('is_stuffed', e.target.value === 'yes')}
                  disabled={!basicEditable}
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
                    disabled={!basicEditable}
                    className="input-field"
                    placeholder="请输入堆场详细地址"
                  />
                </Field>
              )}
            </div>

            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">产装</label>
                <select
                  value={form.is_factory_stuff ? 'yes' : 'no'}
                  onChange={e => set('is_factory_stuff', e.target.value === 'yes')}
                  disabled={!basicEditable}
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
                    disabled={!basicEditable}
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
                  disabled={!basicEditable}
                  onClick={() => toggleType(type)}
                  className={`px-3.5 py-2 rounded-lg border text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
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
                    disabled={!basicEditable}
                    onChange={e => setContainerQty(type, parseInt(e.target.value, 10))}
                    className="input-field flex-1 text-center"
                  />
                  <span className="text-sm text-gray-500">个</span>
                  <button type="button" disabled={!basicEditable} onClick={() => toggleType(type)} className="text-gray-400 hover:text-red-500 disabled:opacity-40" title="移除">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 业务员专属：费用明细与合计、费用状态、收款状态 */}
        {isSales && (
          <div className="mt-6 border-t border-gray-100 pt-6">
            <div className="flex flex-wrap items-center justify-between mb-4 gap-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-700">费用明细与合计（仅业务员可见）</h3>
                <p className="text-xs text-gray-500 mt-0.5">按柜收费 = 单价 × 柜数；按单收费整票只收一次</p>
              </div>
              {financeEditable && (
                <button
                  type="button"
                  onClick={resetAllRmbDefaults}
                  className="text-xs font-medium bg-white border border-primary-300 text-primary-700 hover:bg-primary-50 rounded-lg px-3 py-2 flex items-center gap-1.5 shadow-sm"
                  title="把按柜和按单的 RMB 费用全部恢复为默认价（美元费用不变）"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  按默认价重算整票 RMB
                </button>
              )}
            </div>

            {!financeEditable && (
              <p className="mb-4 text-xs bg-gray-100 text-gray-600 rounded-lg px-3 py-2">
                当前状态下财务信息为只读；如需修改费用请点击上方「维护基础信息」解锁。
              </p>
            )}

            <div className="mb-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="费用状态">
                <select value={form.fee_status} onChange={e => set('fee_status', e.target.value)} disabled={!financeEditable} className="input-field">
                  {FEE_STATUS.map(s => (
                    <option key={s} value={s}>{STATUS_CONFIG.fee[s].label}</option>
                  ))}
                </select>
              </Field>
              {isEdit && (
                <Field label="收款状态">
                  <select value={form.collect_status} onChange={e => set('collect_status', e.target.value)} disabled={!financeEditable} className="input-field">
                    {(['uncollected', 'partial', 'collected'] as const).map(s => (
                      <option key={s} value={s}>{STATUS_CONFIG.collect[s].label}</option>
                    ))}
                  </select>
                </Field>
              )}
            </div>

            {/* 申报费 / 改申报费 / 其他附加费（均为美元） */}
            <div className="mb-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="申报费（美元）">
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.declare_fee_usd}
                  disabled={!financeEditable}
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
                  disabled={!financeEditable}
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
                  disabled={!financeEditable}
                  onChange={e => { const v = e.target.value; if (v === '' || /^\d*\.?\d*$/.test(v)) set('other_surcharge_usd', v) }}
                  className="input-field"
                  placeholder="手填美元金额"
                />
              </Field>
            </div>

            <div className="mb-3 text-xs font-medium text-gray-600">按柜收费（按箱型分组，改柜数只影响这一部分）</div>
            {feeGroups.length === 0 ? (
              <p className="text-sm text-gray-400 bg-gray-50 rounded-lg p-4">请先在上面勾选货柜类型，系统会自动生成对应按柜费用明细。</p>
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
                          <span className="text-gray-600">按柜 RMB 小计：<b className="text-gray-900">¥{groupRmbSubtotal(g).toLocaleString()}</b></span>
                          {financeEditable && (
                            <button
                              type="button"
                              onClick={() => resetGroupDefault(g.type)}
                              className="text-xs text-primary-600 hover:underline flex items-center gap-1"
                              title="将本组港杂/THC/铅封恢复为默认单价×数量"
                            >
                              <RotateCcw className="w-3 h-3" />
                              重置本组
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                        {PER_TYPE_RMB_ITEMS.map(item => (
                          <div key={item.key}>
                            <label className="block text-xs text-gray-600 mb-1">{item.label}（元）</label>
                            <MoneyInput
                              value={g.rmb[item.key as PerTypeRmbKey]}
                              onChange={n => updateGroupRmb(g.type, item.key as PerTypeRmbKey, n)}
                              disabled={!financeEditable}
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
                            disabled={!financeEditable}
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

            {/* 按单收费（整票只收一次，不乘柜数、不按箱型重复） */}
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/30 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h4 className="text-sm font-semibold text-gray-800">按单收费（整票一次，不乘柜数）</h4>
                <span className="text-sm text-gray-700">按单 RMB 小计：<b className="text-emerald-800">¥{perBlSum.toLocaleString()}</b></span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {PER_BL_RMB_ITEMS.map(item => (
                  <div key={item.key}>
                    <label className="block text-xs text-gray-600 mb-1">{item.label}（元）</label>
                    <MoneyInput
                      value={perBlRmb[item.key]}
                      onChange={n => updatePerBlRmb(item.key, n)}
                      disabled={!financeEditable}
                      className="input-field text-sm py-1.5 bg-white"
                    />
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-2">
                文件费、舱单费、电放费默认 500 / 100 / 300（改单费、其他默认空，需要时手填）；改柜数不会改变这一区的金额。
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-primary-50 border border-primary-100 p-4">
                <p className="text-xs text-primary-700 mb-1">RMB 费用合计（自动汇总，不可手改）</p>
                <p className="text-2xl font-bold text-primary-800">¥{rmbTotal.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">按柜合计 ¥{groupRmbSum.toLocaleString()} + 按单合计 ¥{perBlSum.toLocaleString()}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4">
                <p className="text-xs text-emerald-700 mb-1">USD 费用合计（自动汇总，含各项美元附加费）</p>
                <p className="text-2xl font-bold text-emerald-800">${usdTotal.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">
                  箱型 USD ${round2(usdDetailSum).toLocaleString()} + 申报费 ${declareUsdNum.toLocaleString()} + 改申报费 ${amendUsdNum.toLocaleString()} + 其他附加费 ${otherSurUsdNum.toLocaleString()}
                </p>
              </div>
            </div>

            {!isEdit && (
              <p className="text-xs text-gray-500 mt-3">
                新建单据默认：按单收费带出文件费 500、舱单费 100、电放费 300；费用状态「处理中」、付款/收款状态默认未付/未收（收付款信息在保存后编辑页或「收付款管理」页维护）。
              </p>
            )}
          </div>
        )}

        {/* 业务员专属：收付款信息（仅编辑已有单据时显示；与收付款管理页共用同一字段，实时同步） */}
        {isSales && isEdit && (
          <div className="mt-6 border-t border-gray-100 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-semibold text-gray-700">收付款信息（仅业务员可见，与「收付款管理」同步）</h3>
              <span className="text-xs text-gray-400">付款状态同步发货列表；收款状态在上方费用区维护</span>
            </div>
            <PaymentFields blNumber={form.bl_number} values={payForm} onChange={setPay} disabled={!financeEditable} showProfit rmbFee={rmbTotal} usdFee={usdTotal} />
          </div>
        )}

        <div className="mt-6">
          <Field label="备注">
            <textarea rows={3} value={form.remark} onChange={e => set('remark', e.target.value)} disabled={!basicEditable} className="input-field" placeholder="其他需要说明的信息" />
          </Field>
        </div>

        <div className="mt-8 flex flex-wrap justify-end items-stretch gap-3 pt-4 border-t border-gray-100">
          <div className="flex items-center">
            <button type="button" onClick={() => requestLeave('/shipments')} disabled={submitting} className="btn-secondary px-6">
              返回/取消
            </button>
          </div>

          {showBusinessGroup && (
            <div className="flex flex-wrap items-center gap-2 bg-blue-50/70 border border-blue-100 rounded-lg px-3 py-2">
              <span className="text-xs font-semibold text-blue-700 px-1">业务数据</span>
              <button
                type="button"
                onClick={handleSaveOnly}
                disabled={submitting}
                className="btn-secondary px-4 border border-primary-300 !bg-white !text-primary-700 hover:!bg-primary-50 flex items-center gap-1.5 text-sm"
                title="业务保存（默认状态：处理中；手动改过状态下拉则按手动状态保存），留在当前页"
              >
                <Save className="w-4 h-4" />
                {submitting ? '处理中...' : '保存修改'}
              </button>
              <button
                type="button"
                onClick={handleSubmitComplete}
                disabled={submitting}
                className="btn-primary px-5 flex items-center gap-1.5 text-sm"
                title="业务数据提交：保存后单据状态设为「完成」，返回发货列表"
              >
                <CheckCircle className="w-4 h-4" />
                {submitting ? '提交中...' : '提交业务数据'}
              </button>
            </div>
          )}

          {showFinanceGroup && (
            <div className="flex flex-wrap items-center gap-2 bg-emerald-50/80 border border-emerald-100 rounded-lg px-3 py-2">
              <span className="text-xs font-semibold text-emerald-700 px-1">财务数据</span>
              <button
                type="button"
                onClick={handleSubmitFinance}
                disabled={submitting}
                className="bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg px-6 py-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-medium"
                title="财务数据提交：只保存费用、收付款状态与付款信息，绝不改变单据状态，保存后留在当前页"
              >
                <Save className="w-4 h-4" />
                {submitting ? '保存中...' : '提交财务数据'}
              </button>
            </div>
          )}

          {!showBusinessGroup && !showFinanceGroup && (
            <span className="text-xs text-gray-500 self-center">当前单据为只读状态，如需修改请先点击上方「维护基础信息」解锁。</span>
          )}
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
            <div className="text-sm text-gray-600 mb-6 space-y-2">
              <p>您有刚录入或修改的内容还未提交保存到系统，是否先保存此单？</p>
              <p className="text-xs text-gray-400">（您的输入已自动保存在本机浏览器草稿中，选择“不保存直接离开”后下次仍可恢复）</p>
            </div>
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
  disabled,
}: {
  value: number
  onChange: (n: number) => void
  className?: string
  placeholder?: string
  disabled?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft !== null ? draft : (value === 0 || value === undefined || value === null ? '' : String(value))

  return (
    <input
      type="text"
      inputMode="decimal"
      value={shown}
      disabled={disabled}
      placeholder={placeholder ?? '0'}
      onFocus={e => {
        if (disabled) return
        const el = e.currentTarget
        const s = value === 0 || value === undefined || value === null ? '' : String(value)
        setDraft(s)
        if (s !== '') requestAnimationFrame(() => { try { el.select() } catch {} })
      }}
      onChange={e => {
        if (disabled) return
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
