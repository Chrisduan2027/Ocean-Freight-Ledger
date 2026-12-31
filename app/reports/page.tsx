'use client'

import Link from 'next/link'
import { ArrowLeft, BarChart3, TrendingUp, Package, DollarSign } from 'lucide-react'

export default function ReportsPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center gap-4">
          <Link href="/" className="text-gray-500 hover:text-gray-700">
            <ArrowLeft className="w-6 h-6" />
          </Link>
          <BarChart3 className="w-6 h-6 text-primary-600" />
          <h1 className="text-xl font-bold text-gray-900">统计报表</h1>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <SummaryCard
            title="本月发货量"
            value="25"
            unit="单"
            icon={<Package className="w-6 h-6 text-blue-600" />}
            trend="+12%"
          />
          <SummaryCard
            title="本月收入"
            value="¥256,000"
            unit=""
            icon={<DollarSign className="w-6 h-6 text-green-600" />}
            trend="+8%"
          />
          <SummaryCard
            title="待收款"
            value="¥45,000"
            unit=""
            icon={<DollarSign className="w-6 h-6 text-orange-600" />}
            trend="3笔"
          />
          <SummaryCard
            title="活跃客户"
            value="8"
            unit="家"
            icon={<TrendingUp className="w-6 h-6 text-purple-600" />}
            trend="+2"
          />
        </div>

        {/* Charts Placeholder */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">月度发货趋势</h2>
            <div className="h-64 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
              图表区域 - 月度发货量统计
            </div>
          </div>

          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">客户发货占比</h2>
            <div className="h-64 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
              图表区域 - 客户发货量占比
            </div>
          </div>

          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">目的港分布</h2>
            <div className="h-64 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
              图表区域 - 目的港分布统计
            </div>
          </div>

          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">柜型使用统计</h2>
            <div className="h-64 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
              图表区域 - 柜型使用频率
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

function SummaryCard({
  title,
  value,
  unit,
  icon,
  trend,
}: {
  title: string
  value: string
  unit: string
  icon: React.ReactNode
  trend: string
}) {
  return (
    <div className="card p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center">
          {icon}
        </div>
        <span className="text-sm font-medium text-green-600">{trend}</span>
      </div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1">
        {value}
        {unit && <span className="text-sm font-normal text-gray-500 ml-1">{unit}</span>}
      </p>
    </div>
  )
}
