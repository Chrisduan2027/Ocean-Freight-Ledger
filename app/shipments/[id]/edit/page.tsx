'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import ShipmentForm, { type ShipmentRecord } from '@/components/ShipmentForm'

export default function EditShipmentPage() {
  const params = useParams<{ id: string }>()
  const [shipment, setShipment] = useState<ShipmentRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/shipments/${params.id}`, { cache: 'no-store' })
        const data = await res.json()
        if (!res.ok) {
          setError(data.error || '加载失败')
        } else {
          setShipment(data)
        }
      } catch {
        setError('网络错误')
      } finally {
        setLoading(false)
      }
    }
    if (params?.id) load()
  }, [params?.id])

  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="编辑发货单" backHref="/shipments" />
      <main className="max-w-4xl mx-auto px-4 py-6">
        {loading ? (
          <div className="card p-12 text-center text-gray-500">加载中...</div>
        ) : error || !shipment ? (
          <div className="card p-12 text-center text-red-500">{error || '未找到该发货单'}</div>
        ) : (
          <ShipmentForm initial={shipment} />
        )}
      </main>
    </div>
  )
}
