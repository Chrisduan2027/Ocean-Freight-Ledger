'use client'

import { PAYMENT_STATUS, STATUS_CONFIG } from '@/lib/constants'
import { round2 } from '@/lib/fees'
import { computeProfit, formatProfitText } from '@/lib/profit'

export interface PaymentFormValues {
  payment_status: string
  pay_rmb_total: string
  pay_usd_total: string
  pay_rmb_other: string
  pay_usd_other: string
  pay_remark: string
  pay_detail_remark: string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function paymentStateFromRecord(rec: Record<string, any> | null | undefined): PaymentFormValues {
  const s = (v: unknown) => (v !== null && v !== undefined && v !== '' ? String(v) : '')
  return {
    payment_status: String(rec?.payment_status || 'unpaid'),
    pay_rmb_total: s(rec?.pay_rmb_total),
    pay_usd_total: s(rec?.pay_usd_total),
    pay_rmb_other: s(rec?.pay_rmb_other),
    pay_usd_other: s(rec?.pay_usd_other),
    pay_remark: rec?.pay_remark ? String(rec.pay_remark) : '',
    pay_detail_remark: rec?.pay_detail_remark ? String(rec.pay_detail_remark) : '',
  }
}

export default function PaymentFields({
  blNumber,
  values,
  onChange,
  disabled = false,
  showProfit = false,
  rmbFee,
  usdFee,
}: {
  blNumber: string
  values: PaymentFormValues
  onChange: (key: keyof PaymentFormValues, value: string) => void
  disabled?: boolean
  showProfit?: boolean
  rmbFee?: number | string | null
  usdFee?: number | string | null
}) {
  const rmbRef = round2((Number(values.pay_rmb_total) || 0) + (Number(values.pay_rmb_other) || 0))
  const usdRef = round2((Number(values.pay_usd_total) || 0) + (Number(values.pay_usd_other) || 0))
  const profit = computeProfit({ rmb_fee: rmbFee, usd_fee: usdFee, ...values })

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">提单号（唯一）</label>
        <input type="text" value={blNumber} readOnly className="input-field bg-gray-100 text-gray-800 font-medium cursor-default" />
        <p className="text-xs text-gray-400 mt-1">自动关联发货单提单号，不可修改</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">付款状态</label>
        <select
          value={values.payment_status}
          onChange={e => onChange('payment_status', e.target.value)}
          disabled={disabled}
          className="input-field"
        >
          {PAYMENT_STATUS.map(s => (
            <option key={s} value={s}>{STATUS_CONFIG.payment[s].label}</option>
          ))}
        </select>
        <p className="text-xs text-gray-400 mt-1">与发货列表的「付款状态」自动同步</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">人民币总价（元）</label>
        <DecimalInput value={values.pay_rmb_total} onChange={v => onChange('pay_rmb_total', v)} disabled={disabled} placeholder="手填人民币总价" />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">美元总价（美元）</label>
        <DecimalInput value={values.pay_usd_total} onChange={v => onChange('pay_usd_total', v)} disabled={disabled} placeholder="手填美元总价" />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">人民币其他（元）</label>
        <DecimalInput value={values.pay_rmb_other} onChange={v => onChange('pay_rmb_other', v)} disabled={disabled} placeholder="手填其他人民币金额" />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">美元其他（美元）</label>
        <DecimalInput value={values.pay_usd_other} onChange={v => onChange('pay_usd_other', v)} disabled={disabled} placeholder="手填其他美元金额" />
      </div>

      <div className="md:col-span-2 rounded-lg bg-gray-50 border border-gray-200 px-4 py-3 flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
        <span className="text-gray-600">
          人民币参考合计（总价+其他）：<b className="text-gray-900">¥{rmbRef.toLocaleString()}</b>
        </span>
        <span className="text-gray-600">
          美元参考合计（总价+其他）：<b className="text-gray-900">${usdRef.toLocaleString()}</b>
        </span>
        <span className="text-xs text-gray-400 w-full">仅作核对展示，不会改动上方「费用明细与合计」里的费用合计</span>
      </div>

      {showProfit && (
        <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ProfitCard
            title="人民币利润"
            currency="¥"
            value={profit.rmb_profit}
            formula={`提单 RMB 合计 ¥${Number(rmbFee || 0).toLocaleString()} − 付款人民币合计（总价+其他）`}
          />
          <ProfitCard
            title="美元利润"
            currency="$"
            value={profit.usd_profit}
            formula={`提单 USD 合计 $${Number(usdFee || 0).toLocaleString()} − 付款美元合计（总价+其他）`}
          />
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">备注（付款备注）</label>
        <input
          type="text"
          value={values.pay_remark}
          onChange={e => onChange('pay_remark', e.target.value)}
          disabled={disabled}
          className="input-field"
          placeholder="付款相关简要备注（不影响发货单原备注）"
        />
      </div>
      <div className="md:col-span-2">
        <label className="block text-sm font-medium text-gray-700 mb-2">详细备注</label>
        <textarea
          rows={3}
          value={values.pay_detail_remark}
          onChange={e => onChange('pay_detail_remark', e.target.value)}
          disabled={disabled}
          className="input-field"
          placeholder="付款明细、水单说明、特殊约定等详细备注"
        />
      </div>
    </div>
  )
}

function ProfitCard({ title, currency, value, formula }: { title: string; currency: string; value: number | null; formula: string }) {
  const valClass = value === null ? 'text-gray-400' : value < 0 ? 'text-red-600' : value > 0 ? 'text-emerald-700' : 'text-gray-800'
  return (
    <div className="rounded-lg bg-emerald-50/60 border border-emerald-100 px-4 py-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">{title}（自动计算只读）</span>
        <span className={`text-xl font-bold ${valClass}`}>
          {value === null ? '-' : `${currency}${formatProfitText(value)}`}
        </span>
      </div>
      <p className="text-xs text-gray-500 mt-1">{formula}</p>
      {value === null && <p className="text-xs text-amber-600 mt-0.5">付款金额未填写，暂不计算利润</p>}
      {value !== null && value < 0 && <p className="text-xs text-red-500 mt-0.5">负数表示亏损</p>}
    </div>
  )
}

function DecimalInput({
  value,
  onChange,
  disabled,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      value={value}
      disabled={disabled}
      onChange={e => {
        const v = e.target.value
        if (v === '' || /^\d*\.?\d{0,4}$/.test(v)) onChange(v)
      }}
      onBlur={() => {
        if (value !== '' && !Number.isNaN(Number(value))) {
          const n = Number(value)
          if (String(n) !== value) onChange(String(n))
        }
      }}
      className="input-field"
      placeholder={placeholder}
    />
  )
}
