'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Ship } from 'lucide-react'

const CONTAINER_TYPES = [
  '20GP', '40GP', '40HQ', '45HQ', '20OT', '40OT', '20FR', '40FR', '20RF', '40RF'
]

const DOC_STATUS = ['pending', 'processing', 'completed', 'cancelled']
const PAYMENT_STATUS = ['unpaid', 'partial', 'paid']
const COLLECT_STATUS = ['uncollected', 'partial', 'collected']
const ISSUE_TYPES = ['正本提单', '电放', '海运单', '异地放单']
const LOAD_TYPES = ['FCL', 'LCL', '散货']

interface Customer {
  id: string
  name: string
}

export default function NewShipment() {
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [selectedContainers, setSelectedContainers] = useState<string[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(true)

  useEffect(() => {
    fetchCustomers()
  }, [])

  const fetchCustomers = async () => {
    try {
      const response = await fetch('/api/customers')
      if (response.ok) {
        const data = await response.json()
        setCustomers(data)
      }
    } catch (error) {
      console.error('Failed to fetch customers:', error)
    } finally {
      setIsLoadingCustomers(false)
    }
  }

  const toggleContainer = (type: string) => {
    setSelectedContainers(prev =>
      prev.includes(type)
        ? prev.filter(t => t !== type)
        : [...prev, type]
    )
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)
    
    const formData = new FormData(e.currentTarget)
    const data = {
      bl_number: formData.get('blNumber'),
      ship_name: formData.get('shipName'),
      ship_owner: formData.get('shipOwner') || null,
      customer_id: formData.get('customerId'),
      entry_date: formData.get('entryDate'),
      ship_date: formData.get('shipDate') || null,
      destination: formData.get('destination') || null,
      product_name: formData.get('productName') || null,
      issue_type: formData.get('issueType') || null,
      load_type: formData.get('loadType') || null,
      operator: formData.get('operator') || null,
      doc_status: formData.get('docStatus'),
      payment_status: formData.get('paymentStatus'),
      collect_status: formData.get('collectStatus'),
      container_types: selectedContainers,
      remark: formData.get('remark') || null,
    }

    try {
      const response = await fetch('/api/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      if (response.ok) {
        router.push('/shipments')
      } else {
        const error = await response.json()
        alert('保存失败: ' + error.error)
      }
    } catch (error) {
      alert('保存失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-4">
          <Link href="/" className="text-gray-500 hover:text-gray-700">
            <ArrowLeft className="w-6 h-6" />
          </Link>
          <Ship className="w-6 h-6 text-primary-600" />
          <h1 className="text-xl font-bold text-gray-900">新建发货单</h1>
        </div>
      </header>

      {/* Form */}
      <main className="max-w-4xl mx-auto px-4 py-8">
        <form onSubmit={handleSubmit} className="card p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 提单号 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                提单号 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="blNumber"
                required
                className="input-field"
                placeholder="请输入提单号"
              />
            </div>

            {/* 船名 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                船名 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="shipName"
                required
                className="input-field"
                placeholder="请输入船名"
              />
            </div>

            {/* 船东 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                船东
              </label>
              <input
                type="text"
                name="shipOwner"
                className="input-field"
                placeholder="请输入船东"
              />
            </div>

            {/* 客户 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                客户 <span className="text-red-500">*</span>
              </label>
              <select name="customerId" required className="input-field" disabled={isLoadingCustomers}>
                <option value="">{isLoadingCustomers ? '加载中...' : '请选择客户'}</option>
                {customers.map(customer => (
                  <option key={customer.id} value={customer.id}>{customer.name}</option>
                ))}
              </select>
            </div>

            {/* 录入日期 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                录入日期 <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                name="entryDate"
                required
                defaultValue={new Date().toISOString().split('T')[0]}
                className="input-field"
              />
            </div>

            {/* 船期 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                船期
              </label>
              <input
                type="date"
                name="shipDate"
                className="input-field"
              />
            </div>

            {/* 目的港 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                目的港
              </label>
              <input
                type="text"
                name="destination"
                className="input-field"
                placeholder="请输入目的港"
              />
            </div>

            {/* 品名 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                品名
              </label>
              <input
                type="text"
                name="productName"
                className="input-field"
                placeholder="请输入品名"
              />
            </div>

            {/* 出单方式 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                出单方式
              </label>
              <select name="issueType" className="input-field">
                <option value="">请选择</option>
                {ISSUE_TYPES.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            {/* 装载类型 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                装载类型
              </label>
              <select name="loadType" className="input-field">
                <option value="">请选择</option>
                {LOAD_TYPES.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            {/* 操作员 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                操作员
              </label>
              <input
                type="text"
                name="operator"
                className="input-field"
                placeholder="请输入操作员"
              />
            </div>

            {/* 单据状态 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                单据状态
              </label>
              <select name="docStatus" className="input-field">
                {DOC_STATUS.map(status => (
                  <option key={status} value={status}>
                    {status === 'pending' && '待处理'}
                    {status === 'processing' && '处理中'}
                    {status === 'completed' && '已完成'}
                    {status === 'cancelled' && '已取消'}
                  </option>
                ))}
              </select>
            </div>

            {/* 支付状态 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                支付状态
              </label>
              <select name="paymentStatus" className="input-field">
                {PAYMENT_STATUS.map(status => (
                  <option key={status} value={status}>
                    {status === 'unpaid' && '未支付'}
                    {status === 'partial' && '部分支付'}
                    {status === 'paid' && '已支付'}
                  </option>
                ))}
              </select>
            </div>

            {/* 收款状态 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                收款状态
              </label>
              <select name="collectStatus" className="input-field">
                {COLLECT_STATUS.map(status => (
                  <option key={status} value={status}>
                    {status === 'uncollected' && '未收款'}
                    {status === 'partial' && '部分收款'}
                    {status === 'collected' && '已收款'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 货柜类型 */}
          <div className="mt-6">
            <label className="block text-sm font-medium text-gray-700 mb-3">
              货柜类型 <span className="text-red-500">*</span>（可多选）
            </label>
            <div className="flex flex-wrap gap-3">
              {CONTAINER_TYPES.map(type => (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleContainer(type)}
                  className={`px-4 py-2 rounded-lg border transition-colors ${
                    selectedContainers.includes(type)
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:border-primary-400'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
            <input type="hidden" name="containerTypes" value={selectedContainers.join(',')} />
          </div>

          {/* 备注 */}
          <div className="mt-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              备注
            </label>
            <textarea
              name="remark"
              rows={3}
              className="input-field"
              placeholder="请输入备注信息"
            />
          </div>

          {/* Submit Buttons */}
          <div className="mt-8 flex gap-4">
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary disabled:opacity-50"
            >
              {isSubmitting ? '保存中...' : '保存'}
            </button>
            <Link href="/" className="btn-secondary">
              取消
            </Link>
          </div>
        </form>
      </main>
    </div>
  )
}
