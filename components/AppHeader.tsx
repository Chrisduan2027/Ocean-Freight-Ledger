'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Ship, KeyRound, LogOut, UserCircle } from 'lucide-react'
import { useAuth } from './AuthContext'
import { ROLE_LABELS } from '@/lib/constants'
import ChangePasswordModal from './ChangePasswordModal'

export default function AppHeader({ title, backHref = '/' }: { title?: string; backHref?: string }) {
  const { user, loading, logout } = useAuth()
  const [showPwdModal, setShowPwdModal] = useState(false)
  const pathname = usePathname()

  const navItems = [
    { href: '/', label: '首页' },
    { href: '/shipments', label: '发货列表' },
    ...(user?.role === 'sales' ? [{ href: '/payments', label: '收付款管理' }] : []),
    { href: '/customers', label: '客户管理' },
    { href: '/reports', label: '统计报表' },
    ...(user?.role === 'sales' ? [{ href: '/users', label: '用户管理' }] : []),
  ]

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/'
    return pathname === href || pathname.startsWith(href + '/')
  }

  return (
    <header className="bg-white shadow-sm">
      <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3">
            <Ship className="w-7 h-7 text-primary-600" />
            <span className="text-base sm:text-xl font-bold text-gray-900">鼎新货运代理台账系统</span>
          </Link>
          {title && (
            <>
              <span className="text-gray-300">|</span>
              <span className="text-base font-medium text-gray-700">{title}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!loading && user && (
            <span className="flex items-center gap-1.5 text-sm text-gray-700 bg-gray-100 rounded-lg px-3 py-1.5 mr-1">
              <UserCircle className="w-4 h-4 text-gray-500" />
              <span className="font-medium">{user.username}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded ${user.role === 'sales' ? 'bg-primary-100 text-primary-700' : 'bg-blue-100 text-blue-700'}`}>
                {ROLE_LABELS[user.role]}
              </span>
            </span>
          )}
          <button onClick={() => setShowPwdModal(true)} className="text-sm text-gray-600 hover:text-primary-600 flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-gray-50">
            <KeyRound className="w-4 h-4" />
            改密码
          </button>
          <button onClick={logout} className="text-sm text-gray-600 hover:text-red-600 flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-red-50">
            <LogOut className="w-4 h-4" />
            退出
          </button>
        </div>
      </div>

      <nav className="border-t border-gray-100">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto">
          {navItems.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                isActive(item.href)
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-gray-600 hover:text-primary-600 hover:border-primary-300'
              }`}
            >
              {item.label}
            </Link>
          ))}
          {title && (
            <Link href={backHref} className="ml-auto px-4 py-2.5 text-sm text-gray-500 hover:text-primary-600 whitespace-nowrap">
              ← 返回
            </Link>
          )}
        </div>
      </nav>

      <ChangePasswordModal open={showPwdModal} onClose={() => setShowPwdModal(false)} />
    </header>
  )
}
