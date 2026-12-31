'use client'

import Link from 'next/link'
import { ArrowLeft, Users, Plus, Search, Phone, Mail, MapPin } from 'lucide-react'

const MOCK_CUSTOMERS = [
  {
    id: '1',
    name: '深圳贸易公司',
    contact: '张经理',
    phone: '138-0000-0001',
    email: 'zhang@sztrade.com',
    address: '深圳市南山区科技园',
    shipmentCount: 12,
  },
  {
    id: '2',
    name: '广州进出口',
    contact: '李总',
    phone: '139-0000-0002',
    email: 'li@gzhk.com',
    address: '广州市天河区珠江新城',
    shipmentCount: 8,
  },
  {
    id: '3',
    name: '宁波物流',
    contact: '王经理',
    phone: '137-0000-0003',
    email: 'wang@nblogistics.com',
    address: '宁波市鄞州区',
    shipmentCount: 5,
  },
]

export default function CustomersPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-gray-500 hover:text-gray-700">
              <ArrowLeft className="w-6 h-6" />
            </Link>
            <Users className="w-6 h-6 text-primary-600" />
            <h1 className="text-xl font-bold text-gray-900">客户管理</h1>
          </div>
          <button className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            新增客户
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Search */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="搜索客户名称..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
        </div>

        {/* Customer Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {MOCK_CUSTOMERS.map((customer) => (
            <div key={customer.id} className="card p-6 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">{customer.name}</h3>
                  <p className="text-sm text-gray-500 mt-1">联系人: {customer.contact}</p>
                </div>
                <span className="bg-primary-100 text-primary-800 text-xs font-medium px-2.5 py-0.5 rounded-full">
                  {customer.shipmentCount} 单
                </span>
              </div>

              <div className="space-y-2 text-sm text-gray-600">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-gray-400" />
                  {customer.phone}
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-gray-400" />
                  {customer.email}
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-gray-400" />
                  {customer.address}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
