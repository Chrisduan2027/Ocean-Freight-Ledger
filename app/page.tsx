'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Ship, Plus, List, Users, BarChart3, ShieldCheck, DollarSign, Wallet } from 'lucide-react'
import AppHeader from '@/components/AppHeader'
import { useAuth } from '@/components/AuthContext'

export default function Home() {
  const { user } = useAuth()
  const isSales = user?.role === 'sales'
  const [stats, setStats] = useState<Record<string, number> | null>(null)

  useEffect(() => {
    fetch('/api/stats', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setStats(d))
      .catch(() => {})
  }, [])

  const fmt = (v: unknown) => (typeof v === 'number' ? v.toLocaleString() : '-')

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-blue-100">
      <AppHeader />

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-gray-900">欢迎使用鼎新货运代理台账系统</h2>
          <p className="text-sm text-gray-500 mt-1">
            {user ? `${user.username}，当前角色：${isSales ? '业务员' : '操作员'}` : '加载中...'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-10">
          <StatCard title="本月发货" value={`${fmt(stats?.monthCount)} 单`} icon={<Ship className="w-6 h-6" />} />
          <StatCard title="待处理单据" value={`${fmt(stats?.pendingCount)} 单`} icon={<List className="w-6 h-6" />} />
          {isSales ? (
            <>
              <StatCard title="本月 RMB 费用" value={`¥${fmt(stats?.rmbMonth)}`} icon={<DollarSign className="w-6 h-6" />} />
              <StatCard title="本月 USD 费用" value={`$${fmt(stats?.usdMonth)}`} icon={<DollarSign className="w-6 h-6" />} />
            </>
          ) : (
            <>
              <StatCard title="有效发货总数" value={`${fmt(stats?.totalCount)} 单`} icon={<Ship className="w-6 h-6" />} />
              <StatCard title="启用客户数" value={`${fmt(stats?.activeCustomers)} 家`} icon={<Users className="w-6 h-6" />} />
            </>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ActionCard href="/shipments/new" icon={<Plus className="w-7 h-7 text-primary-600" />} bg="bg-primary-100" title="新建发货单" desc="录入新的海运发货信息" />
          <ActionCard href="/shipments" icon={<List className="w-7 h-7 text-green-600" />} bg="bg-green-100" title="发货列表" desc="查看和管理所有发货记录" />
          <ActionCard href="/customers" icon={<Users className="w-7 h-7 text-orange-600" />} bg="bg-orange-100" title="客户管理" desc="维护客户资料与启用状态" />
          <ActionCard href="/reports" icon={<BarChart3 className="w-7 h-7 text-purple-600" />} bg="bg-purple-100" title="统计报表" desc="查看业务数据统计和分析" />
          {isSales && (
            <ActionCard href="/payments" icon={<Wallet className="w-7 h-7 text-emerald-600" />} bg="bg-emerald-100" title="收付款管理" desc="船期查询、收付款状态与金额利润汇总" />
          )}
          {isSales && (
            <ActionCard href="/users" icon={<ShieldCheck className="w-7 h-7 text-indigo-600" />} bg="bg-indigo-100" title="用户管理" desc="新增用户、分配角色、重置密码" />
          )}
        </div>
      </main>
    </div>
  )
}

function StatCard({ title, value, icon }: { title: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="card p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-2">{value}</p>
        </div>
        <div className="text-primary-600">{icon}</div>
      </div>
    </div>
  )
}

function ActionCard({ href, icon, bg, title, desc }: { href: string; icon: React.ReactNode; bg: string; title: string; desc: string }) {
  return (
    <Link href={href}>
      <div className="card p-6 sm:p-8 hover:shadow-md transition-shadow cursor-pointer group h-full">
        <div className="flex items-center gap-4">
          <div className={`w-14 h-14 ${bg} rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform shrink-0`}>
            {icon}
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
            <p className="text-gray-500 text-sm mt-1">{desc}</p>
          </div>
        </div>
      </div>
    </Link>
  )
}
