'use client'

import { useState, useEffect } from 'react'
import { Package, DollarSign, Clock, Users, TrendingUp } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'

interface StatsData {
  monthCount: number
  totalCount: number
  pendingCount: number
  activeCustomers: number
  monthlyTrend: { month: string; count: number }[]
  customerTop: { name: string; count: number }[]
  destinationDist: { name: string; count: number }[]
  containerDist: { name: string; count: number }[]
  rmbMonth?: number
  usdMonth?: number
  uncollectedCount?: number
}

export default function ReportsPage() {
  const { user } = useAuth()
  const isSales = user?.role === 'sales'
  const [stats, setStats] = useState<StatsData | null>(null)

  useEffect(() => {
    fetch('/api/stats', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setStats(d))
      .catch(() => {})
  }, [])

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="统计报表" />

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isSales ? 'lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-4'} gap-5 mb-8`}>
          {isSales ? (
            <>
              <SummaryCard title="本月发货量" value={String(stats?.monthCount ?? '-')} unit="单" icon={<Package className="w-6 h-6 text-blue-600" />} />
              <SummaryCard title="本月 RMB 费用" value={`¥${(stats?.rmbMonth ?? 0).toLocaleString()}`} unit="" icon={<DollarSign className="w-6 h-6 text-green-600" />} />
              <SummaryCard title="本月 USD 费用" value={`$${(stats?.usdMonth ?? 0).toLocaleString()}`} unit="" icon={<DollarSign className="w-6 h-6 text-emerald-600" />} />
              <SummaryCard title="未收款单据" value={String(stats?.uncollectedCount ?? '-')} unit="单" icon={<Clock className="w-6 h-6 text-orange-600" />} />
            </>
          ) : (
            <>
              <SummaryCard title="本月发货量" value={String(stats?.monthCount ?? '-')} unit="单" icon={<Package className="w-6 h-6 text-blue-600" />} />
              <SummaryCard title="累计有效发货" value={String(stats?.totalCount ?? '-')} unit="单" icon={<TrendingUp className="w-6 h-6 text-green-600" />} />
              <SummaryCard title="待处理单据" value={String(stats?.pendingCount ?? '-')} unit="单" icon={<Clock className="w-6 h-6 text-orange-600" />} />
              <SummaryCard title="启用客户" value={String(stats?.activeCustomers ?? '-')} unit="家" icon={<Users className="w-6 h-6 text-purple-600" />} />
            </>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <BarCard title="近 6 个月发货趋势" items={(stats?.monthlyTrend || []).map(m => ({ name: m.month, count: m.count }))} unit="单" />
          <BarCard title="客户发货排行（有效单据）" items={stats?.customerTop || []} unit="单" />
          <BarCard title="目的港分布" items={stats?.destinationDist || []} unit="单" />
          <BarCard title="柜型使用统计（箱数）" items={stats?.containerDist || []} unit="个" />
        </div>
      </main>
    </div>
  )
}

function SummaryCard({ title, value, unit, icon }: { title: string; value: string; unit: string; icon: React.ReactNode }) {
  return (
    <div className="card p-5">
      <div className="w-11 h-11 bg-gray-50 rounded-xl flex items-center justify-center mb-3">{icon}</div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1">
        {value}
        {unit && <span className="text-sm font-normal text-gray-500 ml-1">{unit}</span>}
      </p>
    </div>
  )
}

function BarCard({ title, items, unit }: { title: string; items: { name: string; count: number }[]; unit: string }) {
  const max = Math.max(1, ...items.map(i => i.count))
  return (
    <div className="card p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-5">{title}</h2>
      {items.length === 0 || items.every(i => i.count === 0) ? (
        <div className="h-48 flex items-center justify-center text-gray-400 text-sm">暂无统计数据</div>
      ) : (
        <div className="space-y-3">
          {items.map(item => (
            <div key={item.name}>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-700 truncate max-w-[70%]">{item.name}</span>
                <span className="font-semibold text-gray-900">
                  {item.count} {unit}
                </span>
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-primary-500 rounded-full transition-all" style={{ width: `${(item.count / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
