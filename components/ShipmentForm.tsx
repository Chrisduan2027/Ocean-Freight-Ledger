'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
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

export interface ShipmentRecord {
  id: string
  bl_number: string
  ship_name: string
  ship_owner?: string | null
  customer_id: string
  customer?: { id: string; name: string; status: string } | null
  entry_date: string
  ship_date?: string | null
  destination?: string | null
  product_name?: string | null
  issue_type?: string | null
  load_type?: string | null
  operator?: string | null
  doc_status: string
  payment_status?: string
  collect_status?: string
  rmb_fee?: number | null
  usd_fee?: number | null
  container_types?: string[]
  container_details?: { type: string; qty: number }[] | null
  remark?: string | null
}

function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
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
    entry_date: (initial?.entry_date || todayLocal()).slice(0, 10),
    ship_date: (initial?.ship_date || '').slice(0, 10),
    destination: initial?.destination || '',
    product_name: initial?.product_name || '',
    issue_type: initial?.issue_type || ISSUE_TYPES[0],
    load_type: initial?.load_type || LOAD_TYPES[0],
    operator: initial?.operator || '',
    doc_status: initial?.doc_status || 'pending',
    payment_status: initial?.payment_status || 'unpaid',
    collect_status: initial?.collect_status || 'uncollected',
    rmb_fee: initial?.rmb_fee != null ? String(initial.rmb_fee) : '',
    usd_fee: initial?.usd_fee != null ? String(initial.usd_fee) : '',
    remark: initial?.remark || '',
  })

  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    if (initial?.container_details && initial.container_details.length > 0) {
      for (const d of initial.container_details) map[d.type] = d.qty
    } else if (initial?.container_types) {
      for (const t of initial.container_types) map[t] = (map[t] || 0) + 1
    }
    return map
  })

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const loadCustomers = async () => {
    setLoadingCustomers(true)
    try {
      const res = await fetch('/api/customers', { cache: 'no-store' })
      if (res.ok) setCustomers(await res.json())
    } finally {
      setLoadingCustomers(false)
    }
  }

  useEffect(() => {
    loadCustomers()
  }, [])

  const set = (key: string, value: string) => setForm(prev => ({ ...prev, [key]: value }))

  const selectedTypes = CONTAINER_TYPES.filter(t => qtyMap[t] !== undefined)

  const toggleType = (type: string) => {
    setQtyMap(prev => {
      const next = { ...prev }
      if (next[type] !== undefined) {
        delete next[type]
      } else {
        next[type] = 1
      }
      return next
    })
  }

  const setQty = (type: string, qty: number) => {
    setQtyMap(prev => ({ ...prev, [type]: Number.isNaN(qty) ? 0 : qty }))
  }

  const totalQty = useMemo(
    () => selectedTypes.reduce((s, t) => s + Math.max(0, Number(qtyMap[t]) || 0), 0),
    [selectedTypes, qtyMap]
  )

  // Include current customer in options even if it was later disabled (edit case)
  const customerOptions = useMemo(() => {
    const opts = customers.filter(c => c.status === 'active')
    const currentId = form.customer_id
    if (currentId && !opts.some(o => o.id === currentId)) {
      const found = customers.find(c => c.id === currentId)
      if (found) return [...opts, found]
      if (initial?.customer) {
        return [...opts, { id: currentId, name: initial.customer.name, contact: null, phone: null, email: null, address: null, status: 'disabled' as const }]
      }
    }
    return opts
  }, [customers, form.customer_id, initial])

  if (authLoading) {
    return <div className="card p-12 text-center text-gray-500">加载用户信息...</div>
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    const details = selectedTypes
      .map(t => ({ type: t, qty: Number(qtyMap[t]) }))
      .sort((a, b) => (CONTAINER_TYPES as readonly string[]).indexOf(a.type) - (CONTAINER_TYPES as readonly string[]).indexOf(b.type))

    if (details.length === 0) return setError('请至少选择一种货柜类型')
    for (const d of details) {
      if (!Number.isInteger(d.qty) || d.qty < 1) {
        return setError(`货柜 ${d.type} 的数量必须是大于 0 的整数`)
      }
    }
    if (!form.customer_id) return setError('请选择客户')

    const body: Record<string, unknown> = {
      bl_number: form.bl_number,
      ship_name: form.ship_name,
      ship_owner: form.ship_owner,
      customer_id: form.customer_id,
      entry_date: form.entry_date,
      ship_date: form.ship_date || null,
      destination: form.destination,
      product_name: form.product_name,
      issue_type: form.issue_type,
      load_type: form.load_type,
      operator: form.operator,
      doc_status: form.doc_status,
      container_details: details,
      remark: form.remark,
    }

    // Sales only fields (create: payment/collect status are not sent; server defaults to unpaid/uncollected)
    if (role === 'sales') {
      body.rmb_fee = form.rmb_fee === '' ? null : Number(form.rmb_fee)
      body.usd_fee = form.usd_fee === '' ? null : Number(form.usd_fee)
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
      if (!res.ok) {
        setError(data.error || '保存失败')
        setSubmitting(false)
        return
      }
      router.push('/shipments')
      router.refresh()
    } catch {
      setError('网络错误，请重试')
      setSubmitting(false)
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="card p-6 sm:p-8">
        {error && <div className="mb-6 text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Field label="提单号" required>
            <input type="text" value={form.bl_number} onChange={e => set('bl_number', e.target.value)} className="input-field" required placeholder="如 OOLU1234567890" />
          </Field>
          <Field label="船名" required>
            <input type="text" value={form.ship_name} onChange={e => set('ship_name', e.target.value)} className="input-field" required />
          </Field>
          <Field label="船东">
            <input type="text" value={form.ship_owner} onChange={e => set('ship_owner', e.target.value)} className="input-field" placeholder="如 长荣海运 / 中远海运" />
          </Field>
          <Field label="客户" required>
            <div className="flex gap-2">
              <select
                value={form.customer_id}
                onChange={e => set('customer_id', e.target.value)}
                className="input-field flex-1"
                required
                disabled={loadingCustomers}
              >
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
          <Field label="出单方式">
            <select value={form.issue_type} onChange={e => set('issue_type', e.target.value)} className="input-field">
              {ISSUE_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="装载类型">
            <select value={form.load_type} onChange={e => set('load_type', e.target.value)} className="input-field">
              {LOAD_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="操作员">
            <input type="text" value={form.operator} onChange={e => set('operator', e.target.value)} className="input-field" placeholder="负责操作的人员姓名" />
          </Field>
          <Field label="单据状态">
            <select value={form.doc_status} onChange={e => set('doc_status', e.target.value)} className="input-field">
              {DOC_STATUS.map(s => (
                <option key={s} value={s}>{STATUS_CONFIG.doc[s].label}</option>
              ))}
            </select>
          </Field>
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
                    active
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:border-primary-400'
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
                    onChange={e => setQty(type, parseInt(e.target.value, 10))}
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

        {/* 业务员专属：费用、支付状态、收款状态 */}
        {role === 'sales' && (
          <div className="mt-6 border-t border-gray-100 pt-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">费用与结算（仅业务员可见）</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Field label="RMB 费用（元）">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.rmb_fee}
                  onChange={e => set('rmb_fee', e.target.value)}
                  className="input-field"
                  placeholder="如 8500"
                />
              </Field>
              <Field label="USD 费用（美元）">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.usd_fee}
                  onChange={e => set('usd_fee', e.target.value)}
                  className="input-field"
                  placeholder="如 1200"
                />
              </Field>
              {isEdit && (
                <>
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
                </>
              )}
            </div>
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
          <button type="button" onClick={() => router.push('/shipments')} className="btn-secondary px-6">
            取消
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
          if (customer.status === 'active') set('customer_id', customer.id)
        }}
      />
    </>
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
