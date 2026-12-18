import { NextResponse } from 'next/server'
import { getStats } from '@/lib/stats'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return NextResponse.json(getStats())
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
