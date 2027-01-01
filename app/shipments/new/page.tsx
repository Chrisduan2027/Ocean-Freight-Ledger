'use client'

import AppHeader from '@/components/AppHeader'
import ShipmentForm from '@/components/ShipmentForm'

export default function NewShipmentPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <AppHeader title="新建发货单" backHref="/shipments" />
      <main className="max-w-4xl mx-auto px-4 py-6">
        <ShipmentForm />
      </main>
    </div>
  )
}
