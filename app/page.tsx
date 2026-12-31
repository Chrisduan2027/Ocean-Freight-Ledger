import Link from 'next/link'
import { Ship, Plus, List, Users, BarChart3 } from 'lucide-react'

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-blue-100">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Ship className="w-8 h-8 text-primary-600" />
            <h1 className="text-2xl font-bold text-gray-900">海运发货台账</h1>
          </div>
          <div className="text-sm text-gray-500">
            Ocean Freight Ledger
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-12">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-12">
          <StatCard title="本月发货" value="12" icon={<Ship className="w-6 h-6" />} />
          <StatCard title="待处理" value="3" icon={<List className="w-6 h-6" />} />
          <StatCard title="客户数量" value="8" icon={<Users className="w-6 h-6" />} />
          <StatCard title="本月收入" value="¥128,000" icon={<BarChart3 className="w-6 h-6" />} />
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Link href="/shipments/new">
            <div className="card p-8 hover:shadow-md transition-shadow cursor-pointer group">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-primary-100 rounded-xl flex items-center justify-center group-hover:bg-primary-200 transition-colors">
                  <Plus className="w-7 h-7 text-primary-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">新建发货单</h2>
                  <p className="text-gray-500 mt-1">录入新的海运发货信息</p>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/shipments">
            <div className="card p-8 hover:shadow-md transition-shadow cursor-pointer group">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-green-100 rounded-xl flex items-center justify-center group-hover:bg-green-200 transition-colors">
                  <List className="w-7 h-7 text-green-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">发货列表</h2>
                  <p className="text-gray-500 mt-1">查看和管理所有发货记录</p>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/customers">
            <div className="card p-8 hover:shadow-md transition-shadow cursor-pointer group">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-orange-100 rounded-xl flex items-center justify-center group-hover:bg-orange-200 transition-colors">
                  <Users className="w-7 h-7 text-orange-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">客户管理</h2>
                  <p className="text-gray-500 mt-1">管理客户资料和联系方式</p>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/reports">
            <div className="card p-8 hover:shadow-md transition-shadow cursor-pointer group">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-purple-100 rounded-xl flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                  <BarChart3 className="w-7 h-7 text-purple-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">统计报表</h2>
                  <p className="text-gray-500 mt-1">查看业务数据统计和分析</p>
                </div>
              </div>
            </div>
          </Link>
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
          <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
        </div>
        <div className="text-primary-600">{icon}</div>
      </div>
    </div>
  )
}
