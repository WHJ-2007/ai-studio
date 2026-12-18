import { NextResponse } from 'next/server'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { getConfig } from '@/lib/config'

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp',
}

function send(file) {
  const type = MIME[path.extname(file).toLowerCase()] || 'image/png'
  return new NextResponse(fs.readFileSync(file), {
    headers: { 'Content-Type': type, 'Cache-Control': 'no-store' },
  })
}

function safeName(name) {
  return name && !name.includes('..') && !name.includes('/') && !name.includes('\\')
}

function exists(file) {
  try { return !!file && !file.includes('..') && fs.existsSync(file) } catch { return false }
}

/* 粘贴图可能落在：正式目录（userData/pasted）、旧版系统临时目录 */
function pasteDirs() {
  const dirs = [process.env.AI_STUDIO_PASTE_DIR]
  if (process.env.APPDATA) dirs.push(path.join(process.env.APPDATA, 'ai-studio', 'pasted'))
  dirs.push(path.join(os.tmpdir(), 'ai-studio-paste'))
  return dirs.filter(Boolean)
}

export async function GET(req) {
  const sp = new URL(req.url).searchParams
  const name = sp.get('name') || ''
  const explicit = sp.get('p') || sp.get('path') || ''

  /* 1. 调用方给的绝对路径 */
  if (exists(explicit)) return send(explicit)

  /* 2. 输出目录里的同名文件 */
  if (safeName(name)) {
    const cfg = getConfig()
    const dir = (cfg?.outputDir || '').replace(/\\/g, '/')
    if (dir) {
      const f = path.join(dir, path.basename(name))
      if (exists(f)) return send(f)
    }
    /* 3. 粘贴目录里的同名文件 */
    for (const d of pasteDirs()) {
      const f = path.join(d, path.basename(name))
      if (exists(f)) return send(f)
    }
  }

  return new NextResponse('not found', { status: 404 })
}
