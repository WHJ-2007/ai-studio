'use client'
import { useState, useRef, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react'

/* 画布视野按任务记忆：独立键即时落盘，关闭窗口也能保住最后一次位置 */
const VIEW_KEY = 'aistudio_view_v1'
const DEFAULT_VIEW = { x: 80, y: 70, k: 1 }
const normView = (v) => {
  if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.k)) return null
  return { x: v.x, y: v.y, k: Math.min(3, Math.max(0.2, v.k)) }
}
function readView(id) {
  if (!id || typeof window === 'undefined') return null
  try {
    const all = JSON.parse(window.localStorage.getItem(VIEW_KEY) || '{}')
    return normView(all[id])
  } catch { return null }
}
function writeView(id, v) {
  if (!id || typeof window === 'undefined') return
  const nv = normView(v)
  if (!nv) return
  try {
    const all = JSON.parse(window.localStorage.getItem(VIEW_KEY) || '{}')
    all[id] = nv
    window.localStorage.setItem(VIEW_KEY, JSON.stringify(all))
  } catch {}
}

const G = {
  text: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M4 6V4h16v2M12 4v16M9 20h6"/></svg>,
  table: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/></svg>,
  image: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>,
  video: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4Z"/></svg>,
  audio: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M4 10v4M8 6v12M12 9v6M16 5v14M20 10v4"/></svg>,
  subject: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/></svg>,
  stage: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="2.4"/></svg>,
  clip: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="7" width="18" height="12" rx="2"/><path d="m8 3 4 4 4-4"/></svg>,
  upload: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>,
  add: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>,
  undo: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="m8 5-4 4 4 4"/></svg>,
  redo: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 9H9a5 5 0 0 0 0 10h6"/><path d="m16 5 4 4-4 4"/></svg>,
  minus: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14"/></svg>,
  plus: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>,
  fit: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>,
  fsDown: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3.4 18 7.9 6l4.5 12"/><path d="M5.1 14h5.6"/><path d="M16 15h5.8"/></svg>,
  fsUp: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3.4 18 7.9 6l4.5 12"/><path d="M5.1 14h5.6"/><path d="M18.9 11.6v6.6M15.6 14.9h6.6"/></svg>,
  x: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>,
  arrow: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 18 6-6-6-6"/></svg>,
  chevL: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m14.5 18-6-6 6-6"/></svg>,
  chevR: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9.5 6 6 6-6 6"/></svg>,
  copy: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>,
  folder: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>,
  trash: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6"/></svg>,
  tiny: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.4"/><path d="m21 15-5-5L5 21"/></svg>,
  more: <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>,
  fstart: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16"/></svg>,
  fend: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M16 4v16"/></svg>,
}

/* 生成队列条：卡片下方外侧，序号 + 冻结参数 + 移除 */
const QueueRail = ({ jobs, leaving, onRemove }) => (
  <div className={'nqueue' + (jobs.length ? ' open' : '')} onPointerDown={e => e.stopPropagation()} onContextMenu={e => e.stopPropagation()}>
    {jobs.map((j, i) => (
      <div key={j.id} className={'qitem' + (leaving[j.id] ? ' leave' : '')}>
        <span className="qnum">{i + 1}</span>
        <span className="qbody">
          <b>{String(j.prompt || '').trim().split('\n')[0].slice(0, 18)}</b>
          <i>{j.kind === 'video' ? `${j.ratio || '16:9'} · ${j.seconds || 5}s` : `${j.ratio || '1:1'} · ${j.size || 1024}`}</i>
        </span>
        <button className="qx" onPointerDown={e => e.stopPropagation()} onClick={() => onRemove(j.id)}>{G.x}</button>
      </div>
    ))}
  </div>
)

const TYPES = {
  text: { label: '文本', w: 300, h: 230, icon: G.text },
  table: { label: '表格', w: 320, h: 250, icon: G.table },
  image: { label: '图片', w: 420, h: 700, icon: G.image },
  video: { label: '视频', w: 520, h: 700, icon: G.video },
  source: { label: '图片', w: 347, h: 300, icon: G.image },
}

/* 比例 → 清晰度 两行参数：比例固定常用 5 种，尺寸一律对齐 16（模型分块要求） */
const RATIOS = [
  { k: '1:1', r: 1 },
  { k: '4:3', r: 4 / 3 },
  { k: '3:4', r: 3 / 4 },
  { k: '16:9', r: 16 / 9 },
  { k: '9:16', r: 9 / 16 },
]
const IMG_Q = [768, 1024, 1280, 1536, 2048]   /* 图片：清晰度 = 长边像素（2048 是 8G 显存的实际天花板） */
const VID_Q = [384, 480, 720]     /* 视频：清晰度 = 短边像素 */
const a16 = (v) => Math.max(16, Math.round(v / 16) * 16)
const ratioVal = (k) => (RATIOS.find(x => x.k === k) || RATIOS[0]).r
const imgDims = (ratio, long) => {
  const r = ratioVal(ratio)
  const l = Number(long) || 1024
  return r >= 1 ? [a16(l), a16(l / r)] : [a16(l * r), a16(l)]
}
const vidDims = (ratio, short) => {
  const r = ratioVal(ratio)
  const s = Number(short) || 480
  return r >= 1 ? [a16(s * r), a16(s)] : [a16(s), a16(s / r)]
}

/* 卡片宽度按类型固定，不吃画布里存下的旧宽度，否则老节点缩不回来：
   图片卡片 420（头部图标/文件名/目录/生成/更多 一行放得下），素材卡 347 */
const nodeW = (n) => ((n.type === 'image' || n.type === 'source')
  ? TYPES[n.type].w
  : (n.type === 'video' ? Math.max(n.w || 0, TYPES.video.w) : n.w))

const MAX_REFS = 3

const ADD_ITEMS = [
  { k: 'image', label: '图片', icon: G.image },
  { k: 'text', label: '文本', icon: G.text },
  { k: 'table', label: '表格', icon: G.table },
  { sep: true },
  { k: 'video', label: '视频', icon: G.video, tag: 'MiniMax H3' },
  { k: 'audio', label: '音频', icon: G.audio, disabled: true },
  { k: 'subject', label: '主体', icon: G.subject, disabled: true },
  { k: 'stage', label: '导演台', icon: G.stage, disabled: true },
  { k: 'clip', label: '视频剪辑', icon: G.clip, disabled: true },
  { sep: true },
  { k: 'upload', label: '上传文件', icon: G.upload },
]

const nid = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const lid = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

function blank(type, ctx) {
  if (type === 'image') return { prompt: '', negative: '', ratio: '1:1', size: 1024, strength: 0.4, filename: '', image: null, refs: [], ref: null, status: 'idle', queue: [], versions: [], vIdx: -1 }
  if (type === 'source') return { image: null }
  if (type === 'video') return { prompt: '', ratio: '16:9', quality: 480, seconds: 5, filename: '', video: null, refs: [], start: null, end: null, status: 'idle', queue: [] }
  if (type === 'text') return { text: '' }
  if (type === 'table') return { rows: [['', '', ''], ['', '', ''], ['', '', '']] }
  return {}
}

/* 连线规则：文本可接到正向/负向/参考；首尾帧和参考只收图片（图片节点或素材图）；图片可接到参考 */
const isImg = (t) => t === 'image' || t === 'source'
function accepts(srcType, port) {
  if (port === 'start' || port === 'end') return isImg(srcType)
  if (port === 'ref') return isImg(srcType) || srcType === 'text'
  return srcType === 'text'
}

/* 网络层失败（fetch 抛 TypeError: Failed to fetch）统一说人话，其余错误原样截断 */
const netMsg = (e, n = 60) => /failed to fetch|networkerror|load failed|err_/i.test(String(e))
  ? '本地服务已断开，请重启客户端'
  : String(e).replace(/^TypeError:\s*/, '').slice(0, n)

/* 快照去掉进行中的生成态，撤销回来不会卡在转圈 */
const plain = (n) => n.status === 'busy' ? { ...n, status: 'idle' } : n

/* 提示词框按整行撑高，避免底部露出半截字 */
const LINE_H = 18, BOX_PAD = 22
const MAX_VERS = 12
const verIdx = (n) => Number.isInteger(n.vIdx) && n.vIdx >= 0 ? n.vIdx : Math.max(0, (n.versions?.length || 1) - 1)
const TF_MIN = 0.6, TF_MAX = 2.4, TF_STEP = 0.1
/* 卡片宽度与顶栏控件只跟着放到 1.55 倍，正文可以放到 2.4 倍，避免控件把卡片撑爆 */
const wScale = (tf) => Math.min(1.55, Math.max(0.85, tf))
function fitText(el, tf = 1) {
  if (!el) return
  el.style.height = 'auto'
  const lh = LINE_H * tf
  const lines = Math.min(8, Math.max(3, Math.round((el.scrollHeight - BOX_PAD) / lh)))
  el.style.height = (lines * lh + BOX_PAD) + 'px'
}

const CanvasBoard = forwardRef(function CanvasBoard({ initial, ctx, viewId, onViewChange, onDocChange, onToast, onHistory }, ref) {
  const [nodes, setNodes] = useState((initial && initial.nodes) || [])
  const [links, setLinks] = useState((initial && initial.links) || [])
  const [vp, setVp] = useState(() => normView(initial?.view) || { ...DEFAULT_VIEW })
  /* 选中：数组，右键拖框可一次选多个 */
  const [sel, setSel] = useState([])
  const [marq, setMarq] = useState(null)
  const [menu, setMenu] = useState(null)
  const [sub, setSub] = useState(false)
  const [hist, setHist] = useState({ p: 0, f: 0 })
  const [ports, setPorts] = useState({})
  const [pending, setPending] = useState(null)
  const [tf, setTf] = useState(1)
  const [prog, setProg] = useState({})
  const [qLeaving, setQLeaving] = useState({})
  const qTimers = useRef({})
  const [badUrl, setBadUrl] = useState({})
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [panning, setPanning] = useState(false)

  const boardRef = useRef(null)
  const nodesRef = useRef(nodes)
  const linksRef = useRef(links)
  const vpRef = useRef(vp)
  const selRef = useRef([])
  const marquee = useRef(null)
  const noCtx = useRef(false)
  const portEls = useRef(new Map())
  const nodeEls = useRef(new Map())
  const boxes = useRef(new Set())
  const past = useRef([])
  const future = useRef([])
  const base = useRef(null)
  const drag = useRef(null)
  const pan = useRef(null)
  const linking = useRef(null)
  const histCb = useRef(onHistory)
  const tfRef = useRef(1)
  const progRef = useRef({})
  const creepRef = useRef(new Map())
  const miniT = useRef(null)

  useEffect(() => { vpRef.current = vp }, [vp])
  useEffect(() => { selRef.current = sel }, [sel])

  /* 视野记忆：独立的即时快照优先，主状态里的备份兜底 */
  useEffect(() => {
    if (!viewId) return
    const saved = readView(viewId)
    if (saved) setVp(saved)
  }, [viewId])
  useEffect(() => {
    if (!viewId) return
    const t = setTimeout(() => {
      writeView(viewId, vp)
      onViewChange?.(vp)
    }, 180)
    return () => clearTimeout(t)
  }, [vp, viewId, onViewChange])
  useEffect(() => {
    if (!viewId) return
    const flush = () => writeView(viewId, vpRef.current)
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => {
      flush()
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
    }
  }, [viewId])
  useEffect(() => { histCb.current = onHistory }, [onHistory])
  useEffect(() => { histCb.current?.(hist) }, [hist])

  /* 画布可视区尺寸，缩略图按它算视口框 */
  useEffect(() => {
    const el = boardRef.current
    if (!el) return
    const sync = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* 缩略图：拖动时显形，松手后淡出，不挡任何指针事件 */
  const showMini = useCallback(() => {
    if (miniT.current) { clearTimeout(miniT.current); miniT.current = null }
    setPanning(true)
  }, [])
  const hideMini = useCallback(() => {
    if (miniT.current) clearTimeout(miniT.current)
    miniT.current = setTimeout(() => { setPanning(false); miniT.current = null }, 560)
  }, [])
  useEffect(() => () => { if (miniT.current) clearTimeout(miniT.current) }, [])

  const commit = useCallback((ns, ls) => {
    nodesRef.current = ns
    linksRef.current = ls
    setNodes(ns)
    setLinks(ls)
    onDocChange?.({ nodes: ns, links: ls })
  }, [onDocChange])

  const snapshot = useCallback(() => ({
    nodes: nodesRef.current.map(plain),
    links: linksRef.current,
  }), [])

  /* 编辑会话起点：先记基线，真改了才落进撤销栈 */
  const begin = useCallback(() => {
    if (!base.current) base.current = snapshot()
  }, [snapshot])

  const push = useCallback(() => {
    past.current.push(base.current || snapshot())
    if (past.current.length > 100) past.current.shift()
    base.current = null
    future.current = []
    setHist({ p: past.current.length, f: 0 })
  }, [snapshot])

  const applyNodes = useCallback((ns) => {
    if (base.current) push()
    commit(ns, linksRef.current)
  }, [commit, push])

  const restore = useCallback((s) => { commit(s.nodes, s.links) }, [commit])

  const undo = useCallback(() => {
    base.current = null
    if (!past.current.length) return
    future.current.push(snapshot())
    restore(past.current.pop())
    setHist({ p: past.current.length, f: future.current.length })
  }, [restore, snapshot])

  const redo = useCallback(() => {
    base.current = null
    if (!future.current.length) return
    past.current.push(snapshot())
    restore(future.current.pop())
    setHist({ p: past.current.length, f: future.current.length })
  }, [restore, snapshot])

  const patch = useCallback((id, kv) => {
    applyNodes(nodesRef.current.map(n => n.id === id ? { ...n, ...kv } : n))
  }, [applyNodes])

  /* ---------- 图片历史版本切换 ---------- */
  const switchVer = useCallback((n, dir) => {
    const vs = n.versions || []
    if (vs.length < 2) return
    const cur = Number.isInteger(n.vIdx) && n.vIdx >= 0 ? n.vIdx : vs.length - 1
    const i = Math.min(vs.length - 1, Math.max(0, cur + dir))
    if (i === cur) return
    begin()
    patch(n.id, { image: vs[i], vIdx: i })
  }, [begin, patch])

  const delMany = useCallback((ids) => {
    const set = new Set(ids.filter(Boolean))
    if (!set.size) return
    push()
    commit(
      nodesRef.current.filter(n => !set.has(n.id)),
      linksRef.current.filter(l => !set.has(l.from) && !set.has(l.to))
    )
    setSel(s => s.filter(x => !set.has(x)))
  }, [commit, push])

  const del = useCallback((id) => delMany([id]), [delMany])

  /* 参考图接进来时把比例对齐到参考图本身：服务端按目标比例 center 裁齐，
     比例差太多会把画面裁掉一块。已有出图的节点不自动改，免得跟用户手动选的打架。 */
  const snapRatio = useCallback((id, url) => {
    const n = nodesRef.current.find(x => x.id === id)
    if (!n || n.type !== 'image' || !url) return
    if (Array.isArray(n.versions) && n.versions.length) return
    const im = new Image()
    im.onload = () => {
      const ar = im.naturalWidth / im.naturalHeight
      if (!(ar > 0) || !isFinite(ar)) return
      const best = RATIOS.reduce((a, b) => Math.abs(Math.log(b.r / ar)) < Math.abs(Math.log(a.r / ar)) ? b : a)
      if (best.k !== n.ratio) patch(id, { ratio: best.k })
    }
    im.src = url
  }, [patch])

  /* ---------- 连线 ---------- */
  const connect = useCallback((start, tId, tPort) => {
    if (!tId || !tPort) return
    let fromId, toId, port
    if (start.dir === 'out') {
      if (tPort === 'out') return
      fromId = start.id; toId = tId; port = tPort
    } else {
      if (tPort !== 'out') return
      fromId = tId; toId = start.id; port = start.port
    }
    if (fromId === toId) return
    const src = nodesRef.current.find(n => n.id === fromId)
    if (!src || !accepts(src.type, port)) { onToast?.('类型不匹配'); return }
    /* 参考图口允许多根线并联，正向/负向/首尾帧仍然是一对一覆盖 */
    if (port === 'ref') {
      const same = linksRef.current.filter(l => l.to === toId && l.port === 'ref')
      if (same.some(l => l.from === fromId) || same.length >= MAX_REFS) return
      push()
      commit(nodesRef.current, [...linksRef.current, { id: lid(), from: fromId, to: toId, port }])
      if (src.image?.url) snapRatio(toId, src.image.url)
      return
    }
    push()
    const rest = linksRef.current.filter(l => !(l.to === toId && l.port === port))
    commit(nodesRef.current, [...rest, { id: lid(), from: fromId, to: toId, port }])
  }, [commit, onToast, push, snapRatio])

  const cutLink = useCallback((id) => {
    push()
    commit(nodesRef.current, linksRef.current.filter(l => l.id !== id))
  }, [commit, push])

  /* ---------- 端口坐标测量（与图层同步缩放，连线不会滞后） ---------- */
  const measure = useCallback(() => {
    const board = boardRef.current
    if (!board) return
    const br = board.getBoundingClientRect()
    const v = vpRef.current
    const next = {}
    portEls.current.forEach((el, key) => {
      if (!el || !el.isConnected) return
      const r = el.getBoundingClientRect()
      next[key] = {
        x: (r.left + r.width / 2 - br.left - v.x) / v.k,
        y: (r.top + r.height / 2 - br.top - v.y) / v.k,
      }
    })
    setPorts(next)
  }, [])

  useEffect(() => { measure() }, [nodes, links, measure])
  useEffect(() => {
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [measure])

  const setPortRef = (key) => (el) => {
    if (el) portEls.current.set(key, el)
    else portEls.current.delete(key)
  }

  const boxEls = useRef(new Map())
  const boxRefCache = useRef(new Map())
  const boxRef = (key) => {
    let fn = boxRefCache.current.get(key)
    if (!fn) {
      fn = (el) => {
        if (el) { boxEls.current.set(key, el); fitText(el, tfRef.current) }
        else boxEls.current.delete(key)
      }
      boxRefCache.current.set(key, fn)
    }
    return fn
  }
  useEffect(() => {
    const raf = requestAnimationFrame(() => boxEls.current.forEach(el => fitText(el, tfRef.current)))
    return () => cancelAnimationFrame(raf)
  }, [nodes])

  /* ---------- 画布文字大小 ---------- */
  useEffect(() => {
    try {
      const v = parseFloat(localStorage.getItem('aistudio_tf') || '')
      if (v && Math.abs(v - 1) > 0.001) setTf(Math.min(TF_MAX, Math.max(TF_MIN, v)))
    } catch {}
  }, [])

  useEffect(() => {
    tfRef.current = tf
    const raf = requestAnimationFrame(() => boxEls.current.forEach(el => fitText(el, tf)))
    return () => cancelAnimationFrame(raf)
  }, [tf])

  const changeTf = (d) => {
    const v = Math.min(TF_MAX, Math.max(TF_MIN, Math.round((tfRef.current + d) * 100) / 100))
    if (Math.abs(v - tfRef.current) < 0.001) return false
    setTf(v)
    try { localStorage.setItem('aistudio_tf', String(v)) } catch {}
    return true
  }

  /* 按住按钮连续缩放 */
  const holdTf = useRef(null)
  const stopHold = () => { if (holdTf.current) { clearInterval(holdTf.current); holdTf.current = null } }
  const startHold = (d) => (e) => {
    e.preventDefault()
    stopHold()
    if (!changeTf(d)) return
    holdTf.current = setInterval(() => { if (!changeTf(d)) stopHold() }, 110)
  }
  useEffect(() => stopHold, [])

  /* ---------- 生成进度 ---------- */
  const progDone = useRef({})
  useEffect(() => () => {
    creepRef.current.forEach(t => clearInterval(t)); creepRef.current.clear()
    Object.values(progDone.current).forEach(t => clearTimeout(t))
  }, [])

  const setProgVal = useCallback((id, v) => {
    const val = Math.max(0, Math.min(1, v))
    progRef.current[id] = val
    setProg(p => ({ ...p, [id]: val }))
  }, [])

  const stopCreep = useCallback((id) => {
    const t = creepRef.current.get(id)
    if (t) { clearInterval(t); creepRef.current.delete(id) }
  }, [])

  const clearProg = useCallback((id) => {
    stopCreep(id)
    delete progRef.current[id]
    setProg(p => { const q = { ...p }; delete q[id]; return q })
  }, [stopCreep])

  /* 没有真实进度时（排队/加载模型/视频）让线缓慢爬，避免看着像卡死 */
  const startCreep = useCallback((id, cap = 0.9, rate = 0.05) => {
    if (progDone.current[id]) { clearTimeout(progDone.current[id]); delete progDone.current[id] }
    stopCreep(id)
    setProgVal(id, 0.02)
    const iv = setInterval(() => {
      const cur = progRef.current[id]
      if (cur == null) { stopCreep(id); return }
      setProgVal(id, Math.min(cap, cur + (cap - cur) * rate + 0.001))
    }, 420)
    creepRef.current.set(id, iv)
  }, [setProgVal, stopCreep])

  const finishProg = useCallback((id) => {
    stopCreep(id)
    setProgVal(id, 1)
    if (progDone.current[id]) clearTimeout(progDone.current[id])
    progDone.current[id] = setTimeout(() => { clearProg(id); delete progDone.current[id] }, 420)
  }, [clearProg, setProgVal, stopCreep])

  /* ---------- 视口：滚轮缩放 ---------- */
  useEffect(() => {
    const el = boardRef.current
    if (!el) return
    const onWheel = (e) => {
      /* 指针落在可滚动的输入框/面板里时，滚轮归它，不缩放画布 */
      let p = e.target instanceof Element ? e.target : null
      while (p && p !== el) {
        const tag = p.tagName
        const field = tag === 'TEXTAREA' || tag === 'INPUT' || p.isContentEditable
        const ov = getComputedStyle(p).overflowY
        if (p.scrollHeight > p.clientHeight + 1 &&
            (field || ov === 'auto' || ov === 'scroll')) return
        p = p.parentElement
      }
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const v = vpRef.current
      const k = Math.min(3, Math.max(0.2, v.k * (e.deltaY < 0 ? 1.12 : 0.89)))
      const wx = (mx - v.x) / v.k
      const wy = (my - v.y) / v.k
      setVp({ k, x: mx - wx * k, y: my - wy * k })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const toWorld = (cx, cy) => {
    const r = boardRef.current?.getBoundingClientRect() || { left: 0, top: 0 }
    const v = vpRef.current
    return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k }
  }

  /* 框选命中：矩形与卡片屏幕矩形相交即算选中（画布坐标系，px） */
  const hitBox = useCallback((m, cx, cy) => {
    const x = Math.min(m.sx, cx), y = Math.min(m.sy, cy)
    const w = Math.abs(cx - m.sx), h = Math.abs(cy - m.sy)
    const v = vpRef.current
    const s = wScale(tfRef.current)
    return nodesRef.current.filter(n => {
      const el = nodeEls.current.get(n.id)
      const nw = nodeW(n) * s * v.k
      const nh = (el ? el.offsetHeight : (TYPES[n.type]?.h || 240)) * v.k
      const nx = v.x + n.x * v.k
      const ny = v.y + n.y * v.k
      return nx < x + w && nx + nw > x && ny < y + h && ny + nh > y
    }).map(n => n.id)
  }, [])

  /* ---------- 拖拽：平移 / 移动节点 / 拉线 ---------- */
  useEffect(() => {
    const move = (e) => {
      if (pan.current) {
        const p = pan.current
        setVp(v => ({ ...v, x: p.ox + (e.clientX - p.sx), y: p.oy + (e.clientY - p.sy) }))
      }
      if (drag.current) {
        const d = drag.current
        const k = vpRef.current.k
        const dx = (e.clientX - d.sx) / k
        const dy = (e.clientY - d.sy) / k
        applyNodes(nodesRef.current.map(n => d.origins[n.id]
          ? { ...n, x: d.origins[n.id].x + dx, y: d.origins[n.id].y + dy }
          : n))
      }
      if (marquee.current) {
        const m = marquee.current
        const r = boardRef.current?.getBoundingClientRect() || { left: 0, top: 0 }
        if (Math.abs(e.clientX - m.x0) > 3 || Math.abs(e.clientY - m.y0) > 3) m.moved = true
        if (m.moved) {
          const cx = e.clientX - r.left, cy = e.clientY - r.top
          setMarq({
            x: Math.min(m.sx, cx), y: Math.min(m.sy, cy),
            w: Math.abs(cx - m.sx), h: Math.abs(cy - m.sy),
          })
          setSel(hitBox(m, cx, cy))
        }
      }
      if (linking.current) {
        const w = toWorld(e.clientX, e.clientY)
        setPending({ ...linking.current, x: w.x, y: w.y })
      }
    }
    const up = (e) => {
      const wasPan = !!pan.current
      pan.current = null
      drag.current = null
      if (wasPan) hideMini()
      const m = marquee.current
      if (m) {
        marquee.current = null
        if (m.moved) {
          /* 框选结束后紧跟的 contextmenu 一律吞掉，免得弹出卡片菜单 */
          noCtx.current = true
          setMarq(null)
          const r = boardRef.current?.getBoundingClientRect() || { left: 0, top: 0 }
          setSel(hitBox(m, e.clientX - r.left, e.clientY - r.top))
          return
        }
        /* 右键没拖动：落在空处弹画布菜单，落在卡片上交给卡片自己的右键菜单 */
        if (!m.onNode) {
          setMenu({ kind: 'canvas', x: e.clientX, y: e.clientY })
          setSub(false)
        }
        return
      }
      const lk = linking.current
      if (lk) {
        linking.current = null
        setPending(null)
        document.body.style.cursor = ''
        const hit = document.elementFromPoint(e.clientX, e.clientY)
        const portEl = hit && hit.closest && hit.closest('[data-port]')
        if (portEl) {
          const tId = portEl.getAttribute('data-node')
          const tPort = portEl.getAttribute('data-port')
          connect(lk, tId, tPort)
        } else if (lk.dir === 'out' && isImg(lk.type) && !(hit && hit.closest && hit.closest('.node'))) {
          /* 从图片口拉到空白处松手：就地给出「新建并接好」的四个去向 */
          const w = toWorld(e.clientX, e.clientY)
          setMenu({ kind: 'link', x: e.clientX, y: e.clientY, from: lk.id, wx: w.x, wy: w.y })
          setSub(false)
        }
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [applyNodes, connect, hideMini, hitBox])

  /* ---------- 键盘 ---------- */
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target
      const typing = t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (typing) return
        e.preventDefault()
        if (e.shiftKey) redo(); else undo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (typing) return
        e.preventDefault()
        redo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (typing) return
        e.preventDefault()
        paste()
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && selRef.current.length) {
        e.preventDefault()
        delMany(selRef.current)
      }
      if (e.key === 'Escape' && selRef.current.length) {
        setSel([])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, delMany])

  /* ---------- 菜单 ---------- */
  useEffect(() => {
    if (!menu) return
    const close = (e) => {
      if (e && e.target && e.target.closest && e.target.closest('.ctx-menu')) return
      setMenu(null); setSub(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('resize', close)
    }
  }, [menu])

  const centerOf = () => {
    const el = boardRef.current
    const rect = el ? el.getBoundingClientRect() : { width: 800, height: 600 }
    const v = vpRef.current
    return { x: (rect.width / 2 - v.x) / v.k, y: (rect.height / 2 - v.y) / v.k }
  }

  /* ---------- 默认命名：分组名 + 序号（无分组用「未分组」） ---------- */
  const filesRef = useRef([])
  useEffect(() => {
    let alive = true
    const folder = ctx?.folder
    if (!folder) return
    fetch('/api/files', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder }),
    }).then(r => r.json()).then(d => {
      if (alive) filesRef.current = (d.files || []).map(f => f.name)
    }).catch(() => {})
    return () => { alive = false }
  }, [ctx?.folder])

  const nextName = useCallback((offset = 0) => {
    const prefix = String(ctx?.group || '').replace(/[\\/:*?"<>|]/g, '').trim() || '未分组'
    const re = new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)')
    let max = 0
    for (const f of filesRef.current) {
      const m = String(f).match(re)
      if (m) max = Math.max(max, Number(m[1]))
    }
    for (const n of nodesRef.current) {
      if ((n.type !== 'image' && n.type !== 'video') || !n.filename) continue
      const m = String(n.filename).match(re)
      if (m) max = Math.max(max, Number(m[1]))
    }
    return prefix + (max + 1 + offset)
  }, [ctx?.group])

  /* 新卡片落点：默认画布中心，被已有卡片压住就贴着它们右侧排开，保证新卡不被挡住 */
  const hitsAt = (x, y, w, h) => {
    const s = wScale(tfRef.current)
    const k = vpRef.current.k || 1
    return nodesRef.current.filter(n => {
      const nw = nodeW(n) * s
      const el = nodeEls.current.get(n.id)
      const nh = el ? el.offsetHeight / k : (TYPES[n.type]?.h || 300)
      return x < n.x + nw + 36 && x + w + 36 > n.x && y < n.y + nh + 36 && y + h + 36 > n.y
    })
  }

  const addNode = useCallback((type, at) => {
    const meta = TYPES[type]
    const s = wScale(tfRef.current)
    const c = at || centerOf()
    const w = meta.w * s, h = 600
    let x = Math.round(c.x - w / 2)
    let y = Math.round(c.y - h / 2)
    for (let i = 0; i < 30; i++) {
      const hits = hitsAt(x, y, w, h)
      if (!hits.length) break
      x = Math.round(Math.max(...hits.map(n => n.x + nodeW(n) * s)) + 36)
    }
    const n = { id: nid(), type, x, y, w: meta.w, ...blank(type, ctx) }
    if (type === 'image' || type === 'video') n.filename = nextName()
    push()
    applyNodes([...nodesRef.current, n])
    setSel([n.id])
    setMenu(null); setSub(false)
    return n.id
  }, [applyNodes, ctx, nextName, push])

  const upload = useCallback(async () => {
    setMenu(null); setSub(false)
    const files = await window.electron?.pickFiles?.()
    if (!files || !files.length) return
    const c = centerOf()
    const add = files.map((f, i) => {
      const base = { id: nid(), x: Math.round(c.x - 150 + i * 26), y: Math.round(c.y - 140 + i * 26), w: f.image ? TYPES.source.w : 320 }
      if (f.image) return { ...base, type: 'source', image: { url: '/api/image?name=' + encodeURIComponent(f.name) + '&p=' + encodeURIComponent(f.path), path: f.path, name: f.name } }
      return { ...base, type: 'text', text: f.text || '' }
    })
    push()
    applyNodes([...nodesRef.current, ...add])
  }, [applyNodes, ctx, nextName, push])

  const paste = useCallback(async () => {
    setMenu(null); setSub(false)
    const r = await window.electron?.clipboardImage?.()
    if (!r) { onToast?.('剪贴板为空'); return }
    const c = centerOf()
    push()
    if (r.path) {
      const name = r.path.replace(/\\/g, '/').split('/').pop()
      applyNodes([...nodesRef.current, {
        id: nid(), type: 'source', x: Math.round(c.x - TYPES.source.w / 2), y: Math.round(c.y - 170), w: TYPES.source.w,
        image: { url: '/api/image?name=' + encodeURIComponent(name) + '&p=' + encodeURIComponent(r.path), path: r.path, name },
      }])
    } else {
      applyNodes([...nodesRef.current, { id: nid(), type: 'text', x: Math.round(c.x - 160), y: Math.round(c.y - 100), w: 320, text: r.text || '' }])
    }
  }, [applyNodes, onToast, push])

  /* ---------- 解析节点输入（自身填写 或 连线传入） ---------- */
  const resolve = useCallback((n) => {
    const byPort = (port) => linksRef.current.find(l => l.to === n.id && l.port === port)
    const allPort = (port) => linksRef.current.filter(l => l.to === n.id && l.port === port)
    const textOf = (id) => nodesRef.current.find(x => x.id === id && x.type === 'text')?.text || ''

    const lp = byPort('pos')
    const ln = byPort('neg')

    const pos = lp ? textOf(lp.from) : (n.prompt || '')
    const neg = ln ? textOf(ln.from) : (n.negative || '')

    /* 参考图：本地选的 + 连线接进来的，按顺序合并去重，最多 MAX_REFS 张 */
    let extra = ''
    const refs = []
    const pushRef = (img) => {
      if (!img || !img.path) return
      if (refs.some(r => r.path === img.path)) return
      if (refs.length >= MAX_REFS) return
      refs.push(img)
    }
    ;(Array.isArray(n.refs) ? n.refs : (n.ref ? [n.ref] : [])).forEach(pushRef)
    for (const l of allPort('ref')) {
      const src = nodesRef.current.find(x => x.id === l.from)
      if (src && isImg(src.type) && src.image) pushRef(src.image)
      else if (src?.type === 'text') extra = (extra ? extra + '\n' : '') + (src.text || '')
    }
    const refPaths = refs.map(r => r.path)

    /* 视频首尾帧：本地选图优先，其次看连线 */
    const pick = (port, own) => {
      const l = byPort(port)
      if (l) {
        const src = nodesRef.current.find(x => x.id === l.from)
        if (src && isImg(src.type) && src.image) return src.image
      }
      return own || null
    }
    const start = pick('start', n.start)
    const end = pick('end', n.end)

    return {
      pos: (pos + (extra ? '\n' + extra : '')).trim(),
      neg,
      refs,
      refPaths,
      refPath: refPaths[0] || null,
      refUrl: refs[0]?.url || null,
      start,
      end,
    }
  }, [])

  /* ---------- 生成队列：忙时按钮变「排队」，冻结当前参数，跑完自动接上 ---------- */
  const QUEUE_KEYS = ['prompt', 'negative', 'ratio', 'size', 'strength', 'quality', 'seconds', 'filename', 'outFolder', 'refs', 'ref', 'start', 'end']
  const genRef = useRef({})

  const enqueue = useCallback((id) => {
    const n = nodesRef.current.find(x => x.id === id)
    if (!n || (n.type !== 'image' && n.type !== 'video')) return
    const input = resolve(n)
    const prompt = input.pos || String(n.prompt || '').trim()
    if (!prompt) { onToast?.('正向提示词为空'); return }
    const job = { id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind: n.type }
    for (const k of QUEUE_KEYS) if (n[k] !== undefined) job[k] = n[k]
    if (Array.isArray(n.refs)) job.refs = n.refs.map(r => ({ ...r }))
    push()
    patch(id, { queue: [...(Array.isArray(n.queue) ? n.queue : []), job] })
    onToast?.('已排队')
  }, [onToast, patch, push, resolve])

  const drainQueue = useCallback((id) => {
    const n = nodesRef.current.find(x => x.id === id)
    if (!n) return
    const q = Array.isArray(n.queue) ? n.queue : []
    if (!q.length) { patch(id, { status: 'idle', queue: [] }); return }
    const [job, ...rest] = q
    const fields = {}
    for (const k of QUEUE_KEYS) if (job[k] !== undefined) fields[k] = job[k]
    commit(nodesRef.current.map(x => x.id === id ? { ...x, ...fields, queue: rest, status: 'busy' } : x), linksRef.current)
    const fn = genRef.current[job.kind || n.type]
    if (fn) fn(id, true)
  }, [commit, patch])

  const removeQueued = useCallback((id, qid) => {
    const n = nodesRef.current.find(x => x.id === id)
    if (!n) return
    const q = Array.isArray(n.queue) ? n.queue : []
    if (!q.some(j => j.id === qid)) return
    push()
    patch(id, { queue: q.filter(j => j.id !== qid) })
  }, [patch, push])

  const dropQueued = useCallback((id, qid) => {
    setQLeaving(s => ({ ...s, [qid]: 1 }))
    qTimers.current[qid] = setTimeout(() => {
      removeQueued(id, qid)
      setQLeaving(s => { const c = { ...s }; delete c[qid]; return c })
      delete qTimers.current[qid]
    }, 210)
  }, [removeQueued])

  useEffect(() => () => Object.values(qTimers.current).forEach(t => clearTimeout(t)), [])

  const generate = useCallback(async (id, force = false) => {
    const n = nodesRef.current.find(x => x.id === id)
    if (!n || (n.status === 'busy' && !force)) return
    const input = resolve(n)
    if (!input.pos) { onToast?.('正向提示词为空'); return }
    patch(id, { status: 'busy' })
    startCreep(id, 0.12, 0.06)
    const cid = 'ai-studio-' + Math.random().toString(36).slice(2)
    let es = null
    try {
      es = new EventSource('/api/progress?cid=' + encodeURIComponent(cid))
      es.onmessage = (ev) => {
        let m = null
        try { m = JSON.parse(ev.data) } catch { return }
        if (!m || !m.data) return
        if (m.type === 'progress' && Number(m.data.max) > 0) {
          stopCreep(id)
          setProgVal(id, 0.12 + 0.83 * (Number(m.data.value) / Number(m.data.max)))
        } else if (m.type === 'executing' && m.data.node === null) {
          stopCreep(id)
          setProgVal(id, 0.97)
        }
      }
      await new Promise(res => { es.onopen = res; setTimeout(res, 1500) })
    } catch {}
    try {
      const [gw, gh] = imgDims(n.ratio, n.size)
      const r = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          positive: input.pos,
          negative: input.neg || '',
          size: n.size || 1024,
          width: gw,
          height: gh,
          seed: 0,
          strength: n.strength,
          folder: n.outFolder || ctx?.folder,
          filename: n.filename || '',
          refPath: input.refPath || undefined,
          refPaths: input.refPaths.length ? input.refPaths : undefined,
          clientId: cid,
        }),
      })
      const d = await r.json()
      if (d.error) {
        clearProg(id)
        patch(id, { status: 'idle' })
        onToast?.(String(d.error).slice(0, 60))
        setTimeout(() => drainQueue(id), 30)
        return
      }
      const url = '/api/image?name=' + encodeURIComponent(d.filename) + '&p=' + encodeURIComponent(d.path)
      if (d.filename) filesRef.current = [...filesRef.current, d.filename]
      const img = { url, path: d.path, name: d.filename }
      const prev = Array.isArray(n.versions) && n.versions.length ? n.versions : (n.image ? [n.image] : [])
      const versions = [...prev, img].slice(-MAX_VERS)
      begin()
      finishProg(id)
      patch(id, { status: 'idle', image: img, versions, vIdx: versions.length - 1 })
      setTimeout(() => drainQueue(id), 30)
    } catch (e) {
      clearProg(id)
      patch(id, { status: 'idle' })
      onToast?.(netMsg(e, 50))
      setTimeout(() => drainQueue(id), 30)
    } finally {
      try { es?.close() } catch {}
    }
  }, [begin, clearProg, ctx, drainQueue, finishProg, onToast, patch, resolve, setProgVal, startCreep, stopCreep])

  const generateVideo = useCallback(async (id, force = false) => {
    const n = nodesRef.current.find(x => x.id === id)
    if (!n || (n.status === 'busy' && !force)) return
    let prompt = String(n.prompt || '').trim()
    const linkedText = linksRef.current
      .filter(l => l.to === id && (l.port === 'pos' || l.port === 'out'))
      .map(l => nodesRef.current.find(x => x.id === l.from))
      .filter(Boolean)
      .map(x => x.type === 'text' ? x.text : x.prompt)
      .filter(Boolean)
      .join('\n')
    if (!prompt && linkedText) prompt = linkedText
    if (!prompt) { onToast?.('正向提示词为空'); return }
    const frame = resolve(n)
    patch(id, { status: 'busy' })
    /* 兜底：WanGP 没给真实阶段时按时间慢慢爬，冷启动/排队也不会像卡死；
       一旦收到真实 progress，立刻停掉兜底并按真实值走。 */
    startCreep(id, 0.92, 0.004)
    const cid = 'vid-' + Math.random().toString(36).slice(2)
    let es = null
    try {
      es = new EventSource('/api/video/progress?cid=' + encodeURIComponent(cid))
      es.onmessage = (ev) => {
        let m = null
        try { m = JSON.parse(ev.data) } catch { return }
        if (!m || m.type !== 'video' || !Number.isFinite(m.progress)) return
        stopCreep(id)
        const real = Math.min(100, Math.max(0, Number(m.progress)))
        const next = Math.max(progRef.current[id] || 0, 0.04 + 0.94 * (real / 100))
        setProgVal(id, Math.min(0.97, next))
      }
      await new Promise(res => { es.onopen = res; setTimeout(res, 1200) })
    } catch {}
    const [vw, vh] = vidDims(n.ratio, n.quality)
    try {
      const r = await fetch('/api/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          resolution: `${vw}x${vh}`,
          seconds: n.seconds || 5,
          folder: n.outFolder || ctx?.folder,
          filename: (n.filename || '').trim() || nextName(),
          imageStart: frame.start?.path || '',
          imageEnd: frame.end?.path || '',
          imageRefs: frame.refPaths || [],
          cid,
        }),
      })
      const d = await r.json()
      if (d.error) {
        clearProg(id)
        patch(id, { status: 'idle' })
        onToast?.(String(d.error).slice(0, 90))
        setTimeout(() => drainQueue(id), 30)
        return
      }
      begin()
      finishProg(id)
      patch(id, {
        status: 'idle',
        video: { url: d.url, path: d.path, name: d.name },
        ...(Number.isFinite(d.seconds) ? { seconds: Math.round(d.seconds) } : {}),
      })
      onToast?.(d.note ? String(d.note).slice(0, 90) : '视频已生成')
      setTimeout(() => drainQueue(id), 30)
    } catch (e) {
      clearProg(id)
      patch(id, { status: 'idle' })
      onToast?.(netMsg(e, 60))
      setTimeout(() => drainQueue(id), 30)
    } finally {
      try { es?.close() } catch {}
    }
  }, [begin, clearProg, ctx, drainQueue, finishProg, onToast, patch, progRef, setProgVal, startCreep, stopCreep, nextName])

  useEffect(() => { genRef.current = { image: generate, video: generateVideo } }, [generate, generateVideo])

  /* ---------- 视频引擎状态：预热 / 释放（服务端闲置 5 分钟自动退出） ---------- */
  const [engine, setEngine] = useState({ running: false, starting: false })
  const warmRef = useRef(0)

  const pollEngine = useCallback(() => {
    let n = 0
    const tick = async () => {
      try {
        const d = await (await fetch('/api/video', { cache: 'no-store' })).json()
        if (d.running) { setEngine({ running: true, starting: false }); return }
      } catch {}
      if (++n < 40) setTimeout(tick, 3000)
      else setEngine({ running: false, starting: false })
    }
    tick()
  }, [])

  const warmEngine = useCallback(async () => {
    if (Date.now() - warmRef.current < 120000) return
    warmRef.current = Date.now()
    try {
      const d = await (await fetch('/api/video?warm=1', { cache: 'no-store' })).json()
      if (d.running) { setEngine({ running: true, starting: false }); return }
      setEngine({ running: false, starting: true })
      pollEngine()
    } catch {}
  }, [pollEngine])

  const releaseEngine = useCallback(async () => {
    try { await fetch('/api/video?release=1', { cache: 'no-store' }) } catch {}
    setEngine({ running: false, starting: false })
    warmRef.current = Date.now()
    onToast?.('视频引擎已释放')
  }, [onToast])

  useImperativeHandle(ref, () => ({
    undo,
    redo,
    applyPrompt(pos, neg, kind) {
      const t = kind === 'video' ? 'video' : 'image'
      const ids = selRef.current
      const cur = [...ids].reverse().map(id => nodesRef.current.find(n => n.id === id && n.type === t)).find(Boolean)
      if (cur) {
        push()
        patch(cur.id, { prompt: pos, negative: neg })
        return cur.id
      }
      const id = addNode(t)
      patch(id, { prompt: pos, negative: neg })
      return id
    },
  }), [addNode, patch, push, redo, undo])

  const zoomBy = (f) => {
    const el = boardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const mx = rect.width / 2, my = rect.height / 2
    const v = vpRef.current
    const k = Math.min(3, Math.max(0.2, v.k * f))
    const wx = (mx - v.x) / v.k
    const wy = (my - v.y) / v.k
    setVp({ k, x: mx - wx * k, y: my - wy * k })
  }

  const fit = () => {
    const el = boardRef.current
    if (!el) return
    const ns = nodesRef.current
    const rect = el.getBoundingClientRect()
    if (!ns.length) { setVp({ x: 80, y: 70, k: 1 }); return }
    const s = wScale(tfRef.current)
    const ws = ns.map(n => {
      const el = nodeEls.current.get(n.id)
      const base = nodeW(n)
      return { x: n.x, y: n.y, w: base * s, h: el ? el.offsetHeight : (TYPES[n.type]?.h || 240) }
    })
    const minX = Math.min(...ws.map(o => o.x))
    const minY = Math.min(...ws.map(o => o.y))
    const maxX = Math.max(...ws.map(o => o.x + o.w))
    const maxY = Math.max(...ws.map(o => o.y + o.h))
    const pad = 48
    const k = Math.min(1.2, Math.max(0.2, Math.min((rect.width - pad * 2) / (maxX - minX || 1), (rect.height - pad * 2) / (maxY - minY || 1))))
    setVp({
      k,
      x: (rect.width - (maxX - minX) * k) / 2 - minX * k,
      y: (rect.height - (maxY - minY) * k) / 2 - minY * k,
    })
  }

  const onBoardDown = (e) => {
    if (e.target.closest('.board-bar')) return
    if (e.target.closest('.ctx-menu')) return
    if (e.button === 2) {
      /* 右键拖框：哪里按下都能拖，拖过就框选，没拖就照旧弹菜单（卡片菜单或画布菜单） */
      if (e.target.closest('textarea') || e.target.closest('input') || e.target.closest('.port')) return
      noCtx.current = false
      const r = boardRef.current?.getBoundingClientRect() || { left: 0, top: 0 }
      setMenu(null); setSub(false)
      marquee.current = {
        sx: e.clientX - r.left, sy: e.clientY - r.top,
        x0: e.clientX, y0: e.clientY,
        moved: false, onNode: !!e.target.closest('.node'),
      }
      return
    }
    if (e.button !== 0) return
    if (e.target.closest('.node')) return
    setMenu(null); setSub(false); setSel([])
    pan.current = { sx: e.clientX, sy: e.clientY, ox: vpRef.current.x, oy: vpRef.current.y }
    showMini()
  }

  const onBoardCtx = (e) => {
    /* 原生右键菜单一律不出；画布菜单改由松手时按「有没有拖动」决定 */
    e.preventDefault()
    if (noCtx.current) noCtx.current = false
  }

  const onNodeDown = (e, n) => {
    if (e.button !== 0) return
    if (e.target.closest('textarea') || e.target.closest('input') || e.target.closest('select') || e.target.closest('button') || e.target.closest('.port') || e.target.closest('.iref')) return
    e.stopPropagation()
    setMenu(null); setSub(false)
    let ids = selRef.current
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      ids = ids.includes(n.id) ? ids.filter(x => x !== n.id) : [...ids, n.id]
      setSel(ids)
      if (!ids.includes(n.id)) return
    } else if (!ids.includes(n.id)) {
      ids = [n.id]
      setSel(ids)
    }
    /* 多选时一起拖：记下每个的起点，位移按同一增量叠加 */
    const origins = {}
    nodesRef.current.forEach(x => { if (ids.includes(x.id)) origins[x.id] = { x: x.x, y: x.y } })
    begin()
    drag.current = { ids, sx: e.clientX, sy: e.clientY, origins }
  }

  const startLink = (e, n, port, dir) => {
    if (e.button !== 0) return
    e.preventDefault(); e.stopPropagation()
    const w = toWorld(e.clientX, e.clientY)
    linking.current = { dir, id: n.id, port, type: n.type, x: w.x, y: w.y }
    setPending({ ...linking.current })
    document.body.style.cursor = 'crosshair'
  }

  const nodeMenu = (e, n) => {
    e.preventDefault(); e.stopPropagation()
    if (noCtx.current) { noCtx.current = false; return }
    if (!selRef.current.includes(n.id)) setSel([n.id])
    setMenu({ kind: 'node', id: n.id, x: e.clientX, y: e.clientY })
    setSub(false)
  }

  const clampMenu = (x, y, w, h) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900
    return {
      left: Math.max(8, Math.min(x, vw - w - 8)),
      top: Math.max(8, Math.min(y, vh - h - 8)),
    }
  }

  const nodeTitle = (n) => {
    if (n.type === 'image') return n.image?.name || '图片'
    if (n.type === 'text') return '文本'
    if (n.type === 'table') return TYPES.table.label
    return ''
  }

  const selNode = nodes.find(n => n.id === menu?.id)

  /* 拉线到空白处松手：就地新建节点，并把刚拉的那根线直接接好 */
  const spawnLinked = useCallback((type, port) => {
    if (menu?.kind !== 'link') return
    const src = nodesRef.current.find(n => n.id === menu.from)
    if (!src) { setMenu(null); return }
    const n = {
      id: nid(), type,
      /* 落在松手点右侧，但至少让开源节点一个身位，免得新旧卡片压在一起 */
      x: Math.round(Math.max(menu.wx + 72, src.x + nodeW(src) + 56)),
      y: Math.round(menu.wy - 96),
      w: TYPES[type].w,
      ...blank(type, ctx),
    }
    if (type === 'image' || type === 'video') n.filename = nextName()
    push()
    commit([...nodesRef.current, n], [...linksRef.current, { id: lid(), from: src.id, to: n.id, port }])
    if (port === 'ref' && type === 'image' && src.image?.url) snapRatio(n.id, src.image.url)
    setSel([n.id])
    setMenu(null); setSub(false)
  }, [commit, ctx, menu, nextName, push, snapRatio])

  /* 参考图：本地可一次挑多张追加进 refs（连线来的另算） */  const pickRefFile = async (n, key = 'ref') => {
    const files = await window.electron?.pickFiles?.()
    if (!files || !files.length) return
    const imgs = files.filter(x => x.image)
    if (!imgs.length) return
    push()
    if (key === 'ref') {
      const cur = Array.isArray(n.refs) ? n.refs : (n.ref ? [n.ref] : [])
      const merged = [...cur]
      let added = null
      for (const f of imgs) {
        if (merged.some(r => r.path === f.path)) continue
        if (merged.length >= MAX_REFS) break
        const item = { url: '/api/image?name=' + encodeURIComponent(f.name) + '&p=' + encodeURIComponent(f.path), path: f.path, name: f.name }
        merged.push(item)
        if (!added) added = item
      }
      patch(n.id, { refs: merged, ref: null })
      if (added) snapRatio(n.id, added.url)
      return
    }
    const f = imgs[0]
    patch(n.id, { [key]: { url: '/api/image?name=' + encodeURIComponent(f.name) + '&p=' + encodeURIComponent(f.path), path: f.path, name: f.name } })
  }

  /* 参考图缩略条：本地选的打头、连线接的追加，最多 MAX_REFS 张 */
  const refRow = (n) => {
    const own = Array.isArray(n.refs) ? n.refs : (n.ref ? [n.ref] : [])
    const wired = links.filter(l => l.to === n.id && l.port === 'ref')
    const items = []
    const seen = new Set()
    const addImg = (img, unlink) => {
      if (!img?.path || seen.has(img.path) || items.length >= MAX_REFS) return
      seen.add(img.path)
      items.push({ key: img.path, img, unlink })
    }
    own.forEach(r => addImg(r, () => { push(); patch(n.id, { refs: own.filter(x => x.path !== r.path), ref: null }) }))
    wired.forEach(l => {
      const src = nodes.find(x => x.id === l.from)
      if (src && isImg(src.type) && src.image) addImg(src.image, () => cutLink(l.id))
      else if (src?.type === 'text' && items.length < MAX_REFS) items.push({ key: l.id, text: true, unlink: () => cutLink(l.id) })
    })
    return (
      <div className="iorow">
        <span className="port in" data-node={n.id} data-port="ref" ref={setPortRef(n.id + ':ref')} onPointerDown={e => startLink(e, n, 'ref', 'in')}/>
        <span className="iolb">参考</span>
        <div className="rlist">
          {items.map(it => (
            <div className={'rt' + (it.text ? ' txt' : '')} key={it.key}>
              {it.text ? <span className="rtc">{G.text}</span> : <img src={it.img.url} alt="" draggable={false}/>}
              <button className="rx" onPointerDown={e => e.stopPropagation()} onClick={it.unlink}>{G.x}</button>
            </div>
          ))}
          {items.length < MAX_REFS && (
            <button className="rplus" onPointerDown={e => e.stopPropagation()} onClick={() => pickRefFile(n)}>{G.plus}</button>
          )}
        </div>
      </div>
    )
  }

  /* 参数胶囊：一行一个维度，选中即改，走撤销栈 */
  const chips = (n, key, list, cur) => (
    <div className="rrow">
      {list.map(item => {
        const v = item && typeof item === 'object' ? item.v : item
        return (
          <button key={v} type="button"
            title={item && typeof item === 'object' ? item.t : undefined}
            className={'chip' + (String(cur) === String(v) ? ' on' : '')}
            onPointerDown={e => e.stopPropagation()}
            onClick={() => { begin(); patch(n.id, { [key]: v }) }}>{v}</button>
        )
      })}
    </div>
  )

  const bezier = (a, b) => {
    const dx = Math.max(50, Math.abs(b.x - a.x) * 0.5)
    return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`
  }

  const linkPath = (l) => {
    const a = ports[l.from + ':out']
    const b = ports[l.to + ':' + l.port]
    if (!a || !b) return null
    return bezier(a, b)
  }

  const pendingPath = (() => {
    if (!pending) return null
    const key = pending.dir === 'out' ? pending.id + ':out' : pending.id + ':' + pending.port
    const anchor = ports[key]
    if (!anchor) return null
    const cur = { x: pending.x, y: pending.y }
    return pending.dir === 'out' ? bezier(anchor, cur) : bezier(cur, anchor)
  })()

  /* ---------- 缩略图几何：内容世界坐标 → 缩略图坐标，视口框跟着 vp 走 ---------- */
  const mini = (() => {
    if (!size.w || !size.h || !nodes.length) return null
    const s = wScale(tf)
    const items = nodes.map(n => {
      const el = nodeEls.current.get(n.id)
      return {
        n, x: n.x, y: n.y,
        w: nodeW(n) * s,
        h: el ? el.offsetHeight : (TYPES[n.type]?.h || 240),
      }
    })
    const minX = Math.min(...items.map(i => i.x))
    const minY = Math.min(...items.map(i => i.y))
    const maxX = Math.max(...items.map(i => i.x + i.w))
    const maxY = Math.max(...items.map(i => i.y + i.h))
    const pad = Math.max(90, Math.max(maxX - minX, maxY - minY) * 0.14)
    const wx0 = minX - pad, wy0 = minY - pad
    const ww = (maxX - minX) + pad * 2
    const wh = (maxY - minY) + pad * 2
    const mk = Math.min(Math.max(84, Math.min(172, size.w * 0.42)) / ww, Math.max(64, Math.min(126, size.h * 0.28)) / wh)
    const mw = Math.max(46, Math.round(ww * mk))
    const mh = Math.max(34, Math.round(wh * mk))
    const px = (x) => (x - wx0) * mk
    const py = (y) => (y - wy0) * mk
    return {
      w: mw, h: mh,
      items: items.map(i => ({ ...i, l: px(i.x), t: py(i.y), bw: i.w * mk, bh: i.h * mk })),
      vp: {
        l: px(-vp.x / vp.k),
        t: py(-vp.y / vp.k),
        w: (size.w / vp.k) * mk,
        h: (size.h / vp.k) * mk,
      },
    }
  })()

  return (
    <div
      className={'board' + (marq ? ' marqueeing' : '')}
      ref={boardRef}
      onPointerDown={onBoardDown}
      onContextMenu={onBoardCtx}
      style={{
        '--tf': tf,
        '--tfc': wScale(tf),
        backgroundSize: (22 * vp.k) + 'px ' + (22 * vp.k) + 'px',
        backgroundPosition: vp.x + 'px ' + vp.y + 'px',
      }}
    >
      <div className="layer" style={{ transform: 'translate(' + vp.x + 'px,' + vp.y + 'px) scale(' + vp.k + ')' }}>
        <svg className="wires" viewBox="-10000 -10000 20000 20000" width="20000" height="20000">
          {links.map(l => {
            const d = linkPath(l)
            if (!d) return null
            return (
              <g key={l.id}>
                <path d={d} className="wire-hit" onPointerDown={e => { e.stopPropagation(); cutLink(l.id) }} />
                <path d={d} className="wire" />
              </g>
            )
          })}
          {pendingPath && <path d={pendingPath} className="wire pending" />}
        </svg>

        {nodes.map(n => (
          <div
            key={n.id}
            ref={el => { if (el) nodeEls.current.set(n.id, el); else nodeEls.current.delete(n.id) }}
            className={'node ' + n.type + (sel.includes(n.id) ? ' sel' : '')}
            style={{ left: n.x, top: n.y, width: Math.round(nodeW(n) * wScale(tf)) }}
            onPointerDown={e => { if (n.type === 'video') warmEngine(); onNodeDown(e, n) }}
            onContextMenu={e => nodeMenu(e, n)}
          >
            {n.type === 'source' ? (
              <div className="nsrc">
                <div className="nsrcim">
                  {n.image && !badUrl[n.image.url]
                    ? <img
                        key={n.image.url}
                        src={n.image.url}
                        alt=""
                        draggable={false}
                        onLoad={measure}
                        onContextMenu={e => nodeMenu(e, n)}
                        onError={e => {
                          const el = e.currentTarget
                          if (!el.dataset.retry && n.image.name) {
                            el.dataset.retry = '1'
                            el.src = '/api/image?name=' + encodeURIComponent(n.image.name)
                            return
                          }
                          setBadUrl(m => ({ ...m, [n.image.url]: 1 }))
                        }}
                      />
                    : <span className="nph">{G.tiny}</span>}
                </div>
                <span
                  className="port out mid"
                  data-node={n.id}
                  data-port="out"
                  ref={setPortRef(n.id + ':out')}
                  onPointerDown={e => startLink(e, n, 'out', 'out')}
                />
              </div>
            ) : (
            <div className={'nhead' + ((n.type === 'image' || n.type === 'video') ? ' bar' : '') + (n.type === 'video' ? ' two' : '')}>
              {n.type === 'image' ? (
                <>
                  <span className="nico">{TYPES[n.type]?.icon}</span>
                  <input className="nfn" value={n.filename || ''} placeholder={n.image?.name || ''} spellCheck={false}
                    onFocus={begin}
                    onPointerDown={e => e.stopPropagation()}
                    onChange={e => patch(n.id, { filename: e.target.value })}/>
                  <button className="npath" title={n.outFolder || ctx?.folder || ''}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={async () => {
                      const f = await window.electron?.pickFolder?.()
                      if (f) { begin(); patch(n.id, { outFolder: f }) }
                    }}>
                    {G.folder}<span>{(n.outFolder || ctx?.folder || '').replace(/\\/g, '/').split('/').filter(Boolean).pop()}</span>
                  </button>
                  <button className={'ngen' + (n.status === 'busy' ? ' qbtn' : '')}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={() => n.status === 'busy' ? enqueue(n.id) : generate(n.id)}>
                    {n.status === 'busy'
                      ? <>排队{(n.queue || []).length > 0 && <em className="qcnt">{n.queue.length}</em>}</>
                      : '生成'}
                  </button>
                  <button className="nmore" onPointerDown={e => e.stopPropagation()} onClick={e => nodeMenu(e, n)}>{G.more}</button>
                  <span
                    className="port out"
                    data-node={n.id}
                    data-port="out"
                    ref={setPortRef(n.id + ':out')}
                    onPointerDown={e => startLink(e, n, 'out', 'out')}
                  />
                </>
              ) : n.type === 'video' ? <>
                <div className="nbrow">
                  <span className="nico">{TYPES[n.type]?.icon}</span>
                  <input className="nfn" value={n.filename || ''} placeholder={nextName()} spellCheck={false}
                    onFocus={begin}
                    onPointerDown={e => e.stopPropagation()}
                    onChange={e => patch(n.id, { filename: e.target.value })}/>
                  <select className="nsz" value={n.seconds || 5}
                    onPointerDown={e => e.stopPropagation()}
                    onChange={e => { begin(); patch(n.id, { seconds: Number(e.target.value) }) }}>
                    <option value={3}>3 秒</option>
                    <option value={5}>5 秒</option>
                    <option value={8}>8 秒</option>
                    <option value={10}>10 秒</option>
                    <option value={12}>12 秒</option>
                    <option value={15}>15 秒</option>
                  </select>
                  <button className="nmore" onPointerDown={e => e.stopPropagation()} onClick={e => nodeMenu(e, n)}>{G.more}</button>
                </div>
                <div className="nbrow">
                  <button className="npath" title={n.outFolder || ctx?.folder || ''}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={async () => {
                      const f = await window.electron?.pickFolder?.()
                      if (f) { begin(); patch(n.id, { outFolder: f }) }
                    }}>
                    {G.folder}<span>{(n.outFolder || ctx?.folder || '').replace(/\\/g, '/').split('/').filter(Boolean).pop()}</span>
                  </button>
                  <button className={'ngen' + (n.status === 'busy' ? ' qbtn' : '')}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={() => n.status === 'busy' ? enqueue(n.id) : generateVideo(n.id)}>
                    {n.status === 'busy'
                      ? <>排队{(n.queue || []).length > 0 && <em className="qcnt">{n.queue.length}</em>}</>
                      : '生成'}
                  </button>
                </div>
                <span
                  className="port out"
                  data-node={n.id}
                  data-port="out"
                  ref={setPortRef(n.id + ':out')}
                  onPointerDown={e => startLink(e, n, 'out', 'out')}
                />
              </> : <>
                <span className="nico">{TYPES[n.type]?.icon}</span>
                <span className="nttl">{nodeTitle(n)}</span>
                <button className="nmore" onPointerDown={e => e.stopPropagation()} onClick={e => nodeMenu(e, n)}>{G.more}</button>
                {n.type !== 'table' && (
                  <span
                    className="port out"
                    data-node={n.id}
                    data-port="out"
                    ref={setPortRef(n.id + ':out')}
                    onPointerDown={e => startLink(e, n, 'out', 'out')}
                  />
                )}
              </>}
            </div>
            )}

            {n.type === 'image' && <>
              <div className={"nimg" + (n.image ? '' : ' blank')}>
                {n.image && !badUrl[n.image.url]
                  ? <img
                      key={n.image.url}
                      src={n.image.url}
                      alt=""
                      draggable={false}
                      onLoad={measure}
                      onContextMenu={e => nodeMenu(e, n)}
                      onError={e => {
                        const el = e.currentTarget
                        /* 路径失效时按文件名再找一次，还不行就退回占位图，不留裂图 */
                        if (!el.dataset.retry && n.image.name) {
                          el.dataset.retry = '1'
                          el.src = '/api/image?name=' + encodeURIComponent(n.image.name)
                          return
                        }
                        setBadUrl(m => ({ ...m, [n.image.url]: 1 }))
                      }}
                    />
                  : <span className="nph">{G.tiny}</span>}
                {n.status === 'busy' && <>
                  <span className="nsweep" style={{ width: Math.round((prog[n.id] ?? 0.02) * 1000) / 10 + '%' }}/>
                  <span className="npct">{Math.round((prog[n.id] ?? 0.02) * 100)}%</span>
                </>}
              </div>

              {(n.versions?.length || 0) > 1 && (() => {
                const i = verIdx(n), total = n.versions.length
                return <div className="nvers">
                  <button className="vbtn" title="上一版" disabled={i <= 0}
                    onClick={e => { e.stopPropagation(); switchVer(n, -1) }}>{G.chevL}</button>
                  <span className="vnum">{i + 1}<i>/</i>{total}</span>
                  <button className="vbtn" title="下一版" disabled={i >= total - 1}
                    onClick={e => { e.stopPropagation(); switchVer(n, 1) }}>{G.chevR}</button>
                </div>
              })()}

              <div className="nparam" onPointerDown={e => e.stopPropagation()}>
                {chips(n, 'ratio', RATIOS.map(x => x.k), n.ratio || '1:1')}
                {chips(n, 'size', IMG_Q.map(q => ({ v: q, t: imgDims(n.ratio || '1:1', q).join(' × ') })), n.size || 1024)}
                {((n.refs?.length || 0) + links.filter(l => l.to === n.id && l.port === 'ref').length > 0)
                  && chips(n, 'strength', [
                    { v: 0.3, t: '几乎照抄参考图' },
                    { v: 0.4, t: '保留参考图，补细节' },
                    { v: 0.5, t: '基于参考图重画' },
                  ], n.strength ?? 0.4)}
              </div>

              <div className="nio">
                <div className="iorow">
                  <span className="port in" data-node={n.id} data-port="pos" ref={setPortRef(n.id + ':pos')} onPointerDown={e => startLink(e, n, 'pos', 'in')}/>
                  <span className="iolb">正向</span>
                  <textarea
                    ref={boxRef(n.id + ':pos')}
                    className={links.some(l => l.to === n.id && l.port === 'pos') ? 'linked' : ''}
                    value={links.some(l => l.to === n.id && l.port === 'pos') ? resolve(n).pos : n.prompt}
                    readOnly={links.some(l => l.to === n.id && l.port === 'pos')}
                    onFocus={begin}
                    onClick={e => e.stopPropagation()}
                    onPointerDown={e => e.stopPropagation()}
                    onChange={e => patch(n.id, { prompt: e.target.value })}
                  />
                </div>
                <div className="iorow">
                  <span className="port in" data-node={n.id} data-port="neg" ref={setPortRef(n.id + ':neg')} onPointerDown={e => startLink(e, n, 'neg', 'in')}/>
                  <span className="iolb">负向</span>
                  <textarea
                    ref={boxRef(n.id + ':neg')}
                    className={links.some(l => l.to === n.id && l.port === 'neg') ? 'linked' : ''}
                    value={links.some(l => l.to === n.id && l.port === 'neg') ? resolve(n).neg : n.negative}
                    readOnly={links.some(l => l.to === n.id && l.port === 'neg')}
                    onFocus={begin}
                    onClick={e => e.stopPropagation()}
                    onPointerDown={e => e.stopPropagation()}
                    onChange={e => patch(n.id, { negative: e.target.value })}
                  />
                </div>
                {refRow(n)}
              </div>

            </>}

            {n.type === 'video' && (() => {
              const input = resolve(n)
              const frame = (k, label, val) => {
                const linked = links.some(l => l.to === n.id && l.port === k)
                return (
                  <div className="iorow" key={k}>
                    <span className="port in" data-node={n.id} data-port={k} ref={setPortRef(n.id + ':' + k)} onPointerDown={e => startLink(e, n, k, 'in')}/>
                    <span className="iolb">{label}</span>
                    {val
                      ? <div className="iref has" onPointerDown={e => e.stopPropagation()}>
                          <img src={val.url} alt="" draggable={false}/>
                          <span className="rf">{val.name || ''}</span>
                          {!linked && <button className="rx" onPointerDown={e => e.stopPropagation()} onClick={() => { push(); patch(n.id, { [k]: null }) }}>{G.x}</button>}
                        </div>
                      : linked
                        ? <div className="iref text">图片</div>
                        : <button className="iref empty" onPointerDown={e => e.stopPropagation()} onClick={() => pickRefFile(n, k)}>{G.tiny}</button>}
                  </div>
                )
              }
              return <>
                <div className={"nvideo" + (n.video ? '' : ' blank')}>
                  {n.video
                    ? <video src={n.video.url} controls playsInline preload="metadata" onPointerDown={e => e.stopPropagation()} onContextMenu={e => e.stopPropagation()}/>
                    : <span className="nph">{G.video}{engine.starting && <em>引擎加载中</em>}</span>}
                  {n.status === 'busy' && <>
                    <span className="nsweep" style={{ width: Math.round((prog[n.id] ?? 0.02) * 1000) / 10 + '%' }}/>
                    <span className="npct">{Math.round((prog[n.id] ?? 0.02) * 100)}%</span>
                  </>}
                </div>

                <div className="nparam" onPointerDown={e => e.stopPropagation()}>
                  {chips(n, 'ratio', RATIOS.map(x => x.k), n.ratio || '16:9')}
                  {chips(n, 'quality', VID_Q.map(q => ({ v: q, t: vidDims(n.ratio || '16:9', q).join(' × ') })), n.quality || 480)}
                </div>

                <div className="nio">
                  {frame('start', '首帧', input.start)}
                  {frame('end', '尾帧', input.end)}
                  {refRow(n)}
                  <div className="iorow">
                    <span className="port in" data-node={n.id} data-port="pos" ref={setPortRef(n.id + ':pos')} onPointerDown={e => startLink(e, n, 'pos', 'in')}/>
                    <span className="iolb">提示词</span>
                    <textarea
                      ref={boxRef(n.id + ':pos')}
                      className={links.some(l => l.to === n.id && l.port === 'pos') ? 'linked' : ''}
                      value={n.prompt || ''}
                      readOnly={links.some(l => l.to === n.id && l.port === 'pos')}
                      onFocus={() => { begin(); warmEngine() }}
                      onClick={e => e.stopPropagation()}
                      onPointerDown={e => e.stopPropagation()}
                      onChange={e => patch(n.id, { prompt: e.target.value })}
                    />
                  </div>
                </div>
              </>
            })()}

            {n.type === 'text' && <div className="nfoot">
              <textarea
                className="ntext"
                value={n.text}
                onFocus={begin}
                onClick={e => e.stopPropagation()}
                onChange={e => patch(n.id, { text: e.target.value })}
                onPointerDown={e => e.stopPropagation()}
              />
            </div>}

            {n.type === 'table' && <div className="nfoot">
              <div className="ngrid">
                {(n.rows || []).map((row, ri) => (
                  <div className="grow" key={ri}>
                    {row.map((cell, ci) => (
                      <input
                        key={ci}
                        value={cell}
                        onFocus={begin}
                        onClick={e => e.stopPropagation()}
                        onPointerDown={e => e.stopPropagation()}
                        onChange={e => {
                          const rows = (n.rows || []).map((r, i) => i === ri ? r.map((c, j) => j === ci ? e.target.value : c) : r)
                          patch(n.id, { rows })
                        }}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <button className="ngadd" onPointerDown={e => e.stopPropagation()} onClick={() => { push(); patch(n.id, { rows: [...(n.rows || []), ['', '', '']] }) }}>{G.plus}</button>
            </div>}

            {(n.type === 'image' || n.type === 'video') && ((n.queue || []).length > 0 || n.status === 'busy') &&
              <QueueRail jobs={n.queue || []} leaving={qLeaving} onRemove={qid => dropQueued(n.id, qid)}/>}
          </div>
        ))}
      </div>

      {marq && (marq.w > 2 || marq.h > 2) && (
        <div className="marq" style={{ left: marq.x, top: marq.y, width: marq.w, height: marq.h }}/>
      )}

      <div className="board-bar" onPointerDown={e => e.stopPropagation()}>
        <button className="bb" title="添加节点" onClick={e => setMenu({ kind: 'canvas', x: e.clientX, y: e.clientY - 300 })}>{G.add}</button>
        <span className="bsep"/>
        <button
          className="bb" title="文字变小" disabled={tf <= TF_MIN + 0.001}
          onPointerDown={startHold(-TF_STEP)} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold}
        >{G.fsDown}</button>
        <button
          className="bb" title="文字变大" disabled={tf >= TF_MAX - 0.001}
          onPointerDown={startHold(TF_STEP)} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold}
        >{G.fsUp}</button>
        <span className="bsep"/>
        <button className="bb" title="撤销" disabled={!hist.p} onClick={undo}>{G.undo}</button>
        <button className="bb" title="重做" disabled={!hist.f} onClick={redo}>{G.redo}</button>
        <span className="bsep"/>
        <button className="bb" title="缩小" onClick={() => zoomBy(0.9)}>{G.minus}</button>
        <span className="bzoom">{Math.round(vp.k * 100)}%</span>
        <button className="bb" title="放大" onClick={() => zoomBy(1.1)}>{G.plus}</button>
        <span className="bsep"/>
        <button className="bb" title="适应画布" onClick={fit}>{G.fit}</button>
      </div>

      {mini && (
        <div className={'minimap' + (panning ? ' on' : '')}>
          <div className="mmbody" style={{ width: mini.w, height: mini.h }}>
            {mini.items.map(({ n, l, t, bw, bh }) => (
              <div key={n.id} className={'mmn ' + n.type}
                style={{ left: l, top: t, width: Math.max(3, bw), height: Math.max(3, bh) }}>
                {n.image?.url && !badUrl[n.image.url] && <img src={n.image.url} alt="" draggable={false}/>}
              </div>
            ))}
            <span className="mmvp" style={{ left: mini.vp.l, top: mini.vp.t, width: mini.vp.w, height: mini.vp.h }}/>
          </div>
        </div>
      )}

      {menu?.kind === 'canvas' && <>
        <div className="ctx-menu" style={clampMenu(menu.x, menu.y, 208, 270)}>
          <button onClick={upload}>{G.upload}<span>上传</span></button>
          <div className={'mi' + (sub ? ' on' : '')} onMouseEnter={() => setSub(true)}>
            <span className="mic">{G.add}</span><span className="mt">添加节点</span><span className="ma">{G.arrow}</span>
          </div>
          <div className="sep"/>
          <button disabled={!hist.p} onClick={undo}>{G.undo}<span>撤销</span><span className="hint">Ctrl + Z</span></button>
          <button disabled={!hist.f} onClick={redo}>{G.redo}<span>重做</span><span className="hint">Ctrl + Shift + Z</span></button>
          <div className="sep"/>
          <button onClick={paste}>{G.copy}<span>粘贴</span><span className="hint">Ctrl + V</span></button>
        </div>
        {sub && <div className="ctx-menu sub" style={clampMenu(menu.x + 214, menu.y + 40, 236, 420)} onMouseLeave={() => setSub(false)}>
          {ADD_ITEMS.map((it, i) => it.sep
            ? <div className="sep" key={'s' + i}/>
            : <button
                key={it.k}
                className={it.disabled ? 'dis' : ''}
                disabled={it.disabled}
                onClick={() => { if (it.k === 'upload') upload(); else addNode(it.k) }}
              >
                {it.icon}<span>{it.label}</span>
                {it.tag && <span className="tag">{it.tag}</span>}
              </button>)}
        </div>}
      </>}

      {menu?.kind === 'node' && selNode && <div className="ctx-menu" style={clampMenu(menu.x, menu.y, 226, 320)}>
        {(selNode.type === 'image' || selNode.type === 'video') && <>
          <button onClick={() => { if (selNode.type === 'video') generateVideo(selNode.id); else generate(selNode.id); setMenu(null) }}>
            {selNode.type === 'video' ? G.video : G.image}
            <span>{(selNode.type === 'video' ? selNode.video : selNode.image) ? '重新生成' : '生成'}</span>
          </button>
          {selNode.type === 'video' && <button onClick={() => { releaseEngine(); setMenu(null) }}>
            {G.trash || G.x}<span>释放视频引擎（省 10 GB 内存）</span>
          </button>}
          {selNode.type === 'video' && <button onClick={async () => {
            const p = selNode.video?.path
            if (p) await window.electron?.revealFile?.(p)
            else await window.electron?.openFolder?.(selNode.outFolder || ctx?.folder)
            setMenu(null)
          }}>{G.folder}<span>打开所在文件夹</span></button>}
          <div className="sep"/>
        </>}
        {!!String(selNode.type === 'image' ? selNode.prompt : selNode.text || '').trim() && <button onClick={async () => {
          const t = selNode.type === 'image' ? selNode.prompt : selNode.text
          try { await navigator.clipboard.writeText(t); onToast?.('已复制') } catch {}
          setMenu(null)
        }}>{G.copy}<span>复制文本</span></button>}
        {selNode.image && <>
          {selNode.type === 'source' && <button onClick={async () => {
            const files = await window.electron?.pickFiles?.()
            const f = (files || []).find(x => x.image)
            if (!f) { setMenu(null); return }
            begin()
            patch(selNode.id, { image: { url: '/api/image?name=' + encodeURIComponent(f.name) + '&p=' + encodeURIComponent(f.path), path: f.path, name: f.name } })
            setMenu(null)
          }}>{G.upload}<span>替换图片</span></button>}
          <button onClick={async () => { await window.electron?.copyImage?.(selNode.image.path); setMenu(null) }}>{G.copy}<span>复制图片</span></button>
          <button onClick={async () => { await window.electron?.openDefault?.(selNode.image.path); setMenu(null) }}>{G.image}<span>用默认应用打开</span></button>
          <button onClick={async () => { await window.electron?.revealFile?.(selNode.image.path); setMenu(null) }}>{G.folder}<span>打开所在文件夹</span></button>
        </>}
        {(!!String(selNode.type === 'image' ? selNode.prompt : selNode.text || '').trim() || !!selNode.image) && <div className="sep"/>}
        <button onClick={() => { del(selNode.id); setMenu(null) }}>{G.trash}<span>删除</span><span className="hint">Del</span></button>
      </div>}

      {menu?.kind === 'link' && <div className="ctx-menu" style={clampMenu(menu.x, menu.y, 222, 180)}>
        <button onClick={() => spawnLinked('image', 'ref')}>{G.image}<span>作为新图片的参考图</span></button>
        <div className="sep"/>
        <button onClick={() => spawnLinked('video', 'ref')}>{G.video}<span>作为新视频的参考图</span></button>
        <button onClick={() => spawnLinked('video', 'start')}>{G.fstart}<span>作为新视频的首帧</span></button>
        <button onClick={() => spawnLinked('video', 'end')}>{G.fend}<span>作为新视频的尾帧</span></button>
      </div>}
    </div>
  )
})

export default CanvasBoard
