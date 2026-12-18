import { getConfig } from '@/lib/config'
import WebSocket from 'ws'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

/*
 * 把 ComfyUI 的 /ws 进度转发给浏览器。
 * 浏览器直连 8188 会被 ComfyUI 的 origin 校验挡掉（端口不同 → 403），
 * 所以由服务端连 ws（没有 Origin 头），再以 SSE 吐给页面。
 */
export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const cid = searchParams.get('cid') || ''
  if (!cid) return new Response('missing cid', { status: 400 })

  const cfg = getConfig() || {}
  const base = String(cfg.comfyUrl || 'http://127.0.0.1:8188').replace(/^http/, 'ws')
  const encoder = new TextEncoder()

  let socket = null
  let heartbeat = null
  let closed = false

  const stream = new ReadableStream({
    start(controller) {
      const push = (obj) => {
        if (closed) return
        try { controller.enqueue(encoder.encode('data: ' + JSON.stringify(obj) + '\n\n')) } catch {}
      }
      const stop = () => {
        if (closed) return
        closed = true
        if (heartbeat) clearInterval(heartbeat)
        try { socket?.close() } catch {}
        try { controller.close() } catch {}
      }

      try {
        socket = new WebSocket(`${base}/ws?clientId=${encodeURIComponent(cid)}`)
      } catch {
        stop()
        return
      }

      socket.on('message', (raw, isBinary) => {
        if (isBinary) return
        let m = null
        try { m = JSON.parse(raw.toString()) } catch { return }
        if (!m || !m.type) return
        if (m.type === 'progress' || m.type === 'executing' || m.type === 'executed' || m.type === 'execution_error' || m.type === 'status') {
          push({ type: m.type, data: m.data })
        }
      })
      socket.on('error', stop)
      socket.on('close', stop)

      heartbeat = setInterval(() => {
        if (closed) return
        try { controller.enqueue(encoder.encode(': ping\n\n')) } catch {}
      }, 15000)

      req.signal?.addEventListener?.('abort', stop)
    },
    cancel() {
      closed = true
      if (heartbeat) clearInterval(heartbeat)
      try { socket?.close() } catch {}
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
