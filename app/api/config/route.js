import { NextResponse } from 'next/server'
import { getConfig, saveConfig } from '@/lib/config'

export const dynamic = 'force-dynamic'

const KEYS = ['baseUrl', 'apiKey', 'model', 'comfyUrl', 'outputDir']

export async function GET() {
  const cfg = getConfig() || {}
  const out = {}
  for (const k of KEYS) out[k] = cfg[k] || ''
  return NextResponse.json(out)
}

export async function POST(req) {
  try {
    const body = await req.json()
    const cfg = getConfig() || {}
    for (const k of KEYS) {
      if (typeof body[k] === 'string') cfg[k] = body[k]
    }
    saveConfig(cfg)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
