export const CONTAINER_TYPES = [
  '20GP', '40GP', '40HQ', '45HQ', '20OT', '40OT', '20FR', '40FR', '20RF', '40RF',
  '40OQ', '40FQ', '20OC', '40RQ',
] as const

export const DOC_STATUS = ['pending', 'processing', 'completed', 'cancelled'] as const
export const FEE_STATUS = ['processing', 'completed'] as const
export const PAYMENT_STATUS = ['unpaid', 'partial', 'paid'] as const
export const COLLECT_STATUS = ['uncollected', 'partial', 'collected'] as const
export const CUSTOMER_STATUS = ['active', 'disabled'] as const
export const ISSUE_TYPES = ['正本提单', '电放', '海运单', '异地放单']
export const LOAD_TYPES = ['FCL', 'LCL', '散货']

export type Role = 'sales' | 'operator'

export const ROLE_LABELS: Record<Role, string> = {
  sales: '业务员',
  operator: '操作员',
}

export const STATUS_CONFIG = {
  doc: {
    pending: { label: '待处理', class: 'bg-yellow-100 text-yellow-800' },
    processing: { label: '处理中', class: 'bg-blue-100 text-blue-800' },
    completed: { label: '完成', class: 'bg-green-100 text-green-800' },
    cancelled: { label: '已取消', class: 'bg-gray-100 text-gray-800' },
  },
  fee: {
    processing: { label: '处理中', class: 'bg-blue-100 text-blue-800' },
    completed: { label: '完成', class: 'bg-green-100 text-green-800' },
  },
  payment: {
    unpaid: { label: '未付款', class: 'bg-red-100 text-red-800' },
    partial: { label: '部分付款', class: 'bg-yellow-100 text-yellow-800' },
    paid: { label: '已付款', class: 'bg-green-100 text-green-800' },
  },
  collect: {
    uncollected: { label: '未收款', class: 'bg-red-100 text-red-800' },
    partial: { label: '部分收款', class: 'bg-yellow-100 text-yellow-800' },
    collected: { label: '已收款', class: 'bg-green-100 text-green-800' },
  },
  customer: {
    active: { label: '启用', class: 'bg-green-100 text-green-800' },
    disabled: { label: '停用', class: 'bg-gray-100 text-gray-600' },
  },
} as const

export const PASSWORD_RULE_TEXT = '密码至少 8 位，且必须同时包含大写字母、小写字母、数字和特殊字符（如 !@#$%）'

export function validatePassword(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) return PASSWORD_RULE_TEXT
  if (password.length > 128) return '密码不能超过 128 位'
  const hasLower = /[a-z]/.test(password)
  const hasUpper = /[A-Z]/.test(password)
  const hasDigit = /\d/.test(password)
  const hasSpecial = /[^A-Za-z0-9]/.test(password)
  if (!hasLower || !hasUpper || !hasDigit || !hasSpecial) return PASSWORD_RULE_TEXT
  if (/\s/.test(password)) return '密码不能包含空格'
  return null
}

export const USERNAME_RULE_TEXT = '用户名需为 2-32 位，仅限字母、数字、下划线或短横线（不区分大小写）'

export function validateUsername(username: string): string | null {
  if (!username || !/^[a-zA-Z0-9_-]{2,32}$/.test(username)) return USERNAME_RULE_TEXT
  return null
}

export interface ContainerDetail {
  type: string
  qty: number
}

export function normalizeContainerDetails(input: unknown): { details: ContainerDetail[]; types: string[]; error?: string } {
  if (!Array.isArray(input) || input.length === 0) {
    return { details: [], types: [], error: '请至少选择一种货柜类型并填写数量' }
  }
  const details: ContainerDetail[] = []
  for (const item of input) {
    const type = String((item as ContainerDetail)?.type || '')
    const qty = Number((item as ContainerDetail)?.qty)
    if (!(CONTAINER_TYPES as readonly string[]).includes(type)) {
      return { details: [], types: [], error: `无效的货柜类型：${type}` }
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 9999) {
      return { details: [], types: [], error: `货柜类型 ${type} 的数量必须是 1-9999 的整数` }
    }
    const existing = details.find(d => d.type === type)
    if (existing) {
      existing.qty += qty
    } else {
      details.push({ type, qty })
    }
  }
  // Keep CONTAINER_TYPES canonical ordering
  details.sort((a, b) => (CONTAINER_TYPES as readonly string[]).indexOf(a.type) - (CONTAINER_TYPES as readonly string[]).indexOf(b.type))
  const types: string[] = []
  for (const d of details) {
    for (let i = 0; i < d.qty; i++) types.push(d.type)
  }
  return { details, types }
}

export function formatContainerSummary(shipment: {
  container_details?: ContainerDetail[] | null
  container_types?: string[] | null
}): string {
  if (Array.isArray(shipment.container_details) && shipment.container_details.length > 0) {
    return shipment.container_details.map(d => `${d.type}×${d.qty}`).join('，')
  }
  if (Array.isArray(shipment.container_types) && shipment.container_types.length > 0) {
    const counts: Record<string, number> = {}
    for (const t of shipment.container_types) counts[t] = (counts[t] || 0) + 1
    return Object.entries(counts).map(([t, n]) => `${t}×${n}`).join('，')
  }
  return '-'
}

export function containerTotalQty(shipment: {
  container_details?: ContainerDetail[] | null
  container_types?: string[] | null
}): number {
  if (Array.isArray(shipment.container_details) && shipment.container_details.length > 0) {
    return shipment.container_details.reduce((s, d) => s + Number(d.qty || 0), 0)
  }
  return shipment.container_types?.length || 0
}
