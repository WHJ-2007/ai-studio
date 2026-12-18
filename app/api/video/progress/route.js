import { addVideoClient } from '@/lib/videoProgress'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const runtime = 'nodejs'

/* 把 WanGP 任务的真实阶段进度转给视频卡，前端收到后直接映射成百分比。 */
export async function GET(req) {
  const cid = new URL(req.url).searchParams.get('cid') || ''
  if (!cid) return new Response('missing cid', { status: 400 })

  const encoder = new TextEncoder()
  let controller = null
  let cleanup = () => {}
  let heartbeat = null
  let closed = false

  const close = () => {
    if (closed) return
    closed = true
    if (heartbeat) clearInterval(heartbeat)
    cleanup()
    try { controller?.close() } catch {}
  }

  const stream = new ReadableStream({
    start(c) {
      controller = c
      const push = (obj) => {
        if (closed) return
        try { c.enqueue(encoder.encode('data: ' + JSON.stringify(obj) + '\n\n')) } catch {}
      }
      cleanup = addVideoClient(cid, (p) => push({ type: 'video', ...p }))
      push({ type: 'video', phase: 'connected', progress: 0 })
      heartbeat = setInterval(() => {
        if (closed) return
        try { c.enqueue(encoder.encode(': ping\n\n')) } catch {}
      }, 15000)
      req.signal?.addEventListener?.('abort', close)
    },
    cancel() { close() },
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
