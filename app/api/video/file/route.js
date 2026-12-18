import fs from 'fs'
import path from 'path'

export async function GET(req) {
  const sp = new URL(req.url).searchParams
  const p = sp.get('p') || ''
  if (!p || p.includes('..') || !path.isAbsolute(p) || !fs.existsSync(p)) {
    return new Response('not found', { status: 404 })
  }
  const stat = fs.statSync(p)
  if (!stat.isFile()) return new Response('not found', { status: 404 })
  const size = stat.size
  const range = req.headers.get('range')
  const type = 'video/mp4'
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range)
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0
      const end = m[2] ? parseInt(m[2], 10) : size - 1
      if (start >= size) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
      }
      const chunk = fs.createReadStream(p, { start, end })
      const headers = {
        'Content-Type': type,
        'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
      }
      return new Response(chunk, { status: 206, headers })
    }
  }
  return new Response(fs.createReadStream(p), {
    headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' },
  })
}
