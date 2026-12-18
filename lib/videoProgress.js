/* 视频生成进度：/api/video 收到桥接进度后按 cid 广播给对应的 SSE 客户端。 */
const clients = new Map()

export function addVideoClient(cid, emit) {
  if (!cid) return () => {}
  let set = clients.get(cid)
  if (!set) { set = new Set(); clients.set(cid, set) }
  set.add(emit)
  return () => {
    set.delete(emit)
    if (!set.size) clients.delete(cid)
  }
}

export function emitVideoProgress(cid, payload) {
  const set = clients.get(cid)
  if (!set) return
  for (const emit of set) {
    try { emit(payload) } catch {}
  }
}

export function removeVideoClient(cid) {
  clients.delete(cid)
}
