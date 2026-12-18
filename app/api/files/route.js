import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

export async function POST(req) {
  const { folder } = await req.json()
  if (!folder || !fs.existsSync(folder)) return NextResponse.json({ files: [] })
  try {
    const names = fs.readdirSync(folder)
      .filter(n => /\.(png|jpg|jpeg|webp)$/i.test(n))
      .map(n => {
        const st = fs.statSync(path.join(folder, n))
        return { name: n, size: st.size, time: st.mtime.toISOString(), path: path.join(folder, n).replace(/\\/g, '/') }
      })
      .sort((a, b) => b.time.localeCompare(a.time))
    return NextResponse.json({ files: names })
  } catch {
    return NextResponse.json({ files: [] })
  }
}
