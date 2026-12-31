'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { ArrowLeft, Ship, Plus, Search, Filter } from 'lucide-react'

interface Shipment {
  id: string
  bl_number: string
  ship_name: string
  customer: { name: string }
  entry_date: string
  destination: string
  doc_status: string
  payment_status: string
  collect_status: string
  container_types: string[]
}

const STATUS_CONFIG = {
  doc: {
    pending: { label: '待处理', class: 'bg-yellow-100 text-yellow-800' },
    processing: { label: '处理中', class: 'bg-blue-100 text-blue-800' },
    completed: { label: '已完成', class: 'bg-green-100 text-green-800' },
    cancelled: { label: '已取消', class: 'bg-gray-100 text-gray-800' },
  },
  payment: {
    unpaid: { label: '未支付', class: 'bg-red-100 text-red-800' },
    partial: { label: '部分支付', class: 'bg-yellow-100 text-yellow-800' },
    paid: { label: '已支付', class: 'bg-green-100 text-green-800' },
  },
  collect: {
    uncollected: { label: '未收款', class: 'bg-red-100 text-red-800' },
    partial: { label: '部分收款', class: 'bg-yellow-100 text-yellow-800' },
    collected: { label: '已收款', class: 'bg-green-100 text-green-800' },
  },
}

export default function ShipmentsList() {
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    fetchShipments()
  }, [])

  const fetchShipments = async () => {
    try {
      const response = await fetch('/api/shipments')
      if (response.ok) {
        const data = await response.json()
        setShipments(data)
      }
    } catch (error) {
      console.error('Failed to fetch shipments:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const filteredShipments = shipments.filter(shipment =>
    shipment.bl_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    shipment.ship_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    shipment.customer?.name?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-gray-500 hover:text-gray-700">
              <ArrowLeft className="w-6 h-6" />
            </Link>
            <Ship className="w-6 h-6 text-primary-600" />
            <h1 className="text-xl font-bold text-gray-900">发货列表</h1>
          </div>
          <Link href="/shipments/new" className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            新建发货单
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Search Bar */}
        <div className="mb-6 flex gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="搜索提单号、船名、客户..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <button className="btn-secondary flex items-center gap-2">
            <Filter className="w-4 h-4" />
            筛选
          </button>
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-gray-500">加载中...</div>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    提单号
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    船名
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    客户
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    录入日期
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    目的港
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    柜型
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    单据
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    支付
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    收款
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredShipments.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-8 text-center text-gray-500">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  filteredShipments.map((shipment) => (
                    <tr key={shipment.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-primary-600">
                        {shipment.bl_number}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {shipment.ship_name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {shipment.customer?.name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {shipment.entry_date}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {shipment.destination}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {shipment.container_types?.join(', ')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          STATUS_CONFIG.doc[shipment.doc_status as keyof typeof STATUS_CONFIG.doc]?.class
                        }`}>
                          {STATUS_CONFIG.doc[shipment.doc_status as keyof typeof STATUS_CONFIG.doc]?.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          STATUS_CONFIG.payment[shipment.payment_status as keyof typeof STATUS_CONFIG.payment]?.class
                        }`}>
                          {STATUS_CONFIG.payment[shipment.payment_status as keyof typeof STATUS_CONFIG.payment]?.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          STATUS_CONFIG.collect[shipment.collect_status as keyof typeof STATUS_CONFIG.collect]?.class
                        }`}>
                          {STATUS_CONFIG.collect[shipment.collect_status as keyof typeof STATUS_CONFIG.collect]?.label}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  )
}
