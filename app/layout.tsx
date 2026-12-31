import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '海运发货台账 - Ocean Freight Ledger',
  description: '海运发货台账管理系统',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen">
        {children}
      </body>
    </html>
  )
}
