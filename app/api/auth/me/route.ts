import { NextResponse } from 'next/server'
import { getAuthContext } from '@/lib/auth'

export async function GET() {
  const ctx = await getAuthContext()
  if (!ctx) {
    return NextResponse.json({ error: '请先登录' }, { status: 401 })
  }
  return NextResponse.json(ctx)
}
