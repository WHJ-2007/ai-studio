'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import CanvasBoard from './canvas'
import StatsPanel from './StatsPanel'

const I = {
  plus: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>,
  folder: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>,
  chat: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>,
  copy: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>,
  send: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m22 2-7 20-4-9-9-4Z"/></svg>,
  down: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3"/></svg>,
  open: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>,
  x: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>,
  arrow: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 18 6-6-6-6"/></svg>,
  img: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>,
  video: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2.5" y="6" width="13.5" height="12" rx="2"/><path d="m16 10.5 5.5-3.2v9.4L16 13.5Z"/></svg>,
  search: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4-4"/></svg>,
  more: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>,
  trash: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6"/></svg>,
  pencil: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 20h4L20 8a2.8 2.8 0 0 0-4-4L4 16Z"/><path d="m14 6 4 4"/></svg>,
  restore: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 10V5m0 0h5M4 5l4.5 4.5"/><path d="M4.2 14a8 8 0 1 0 2.3-7.2"/></svg>,
  winMin: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M5 12h14"/></svg>,
  winMax: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="5.5" y="5.5" width="13" height="13" rx="1.6"/></svg>,
  winRestore: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="4.5" y="8.5" width="11" height="11" rx="1.6"/><path d="M8.5 5.5h9.4a1.6 1.6 0 0 1 1.6 1.6v9.4"/></svg>,
  winClose: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M6 6l12 12M18 6 6 18"/></svg>,
  undo: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10h10a5 5 0 0 1 0 10H8"/><path d="m8 6-4 4 4 4"/></svg>,
  redo: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10H10a5 5 0 0 0 0 10h6"/><path d="m16 6 4 4-4 4"/></svg>,
  spark: <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.4c.34 5.06 4.54 9.26 9.6 9.6-5.06.34-9.26 4.54-9.6 9.6-.34-5.06-4.54-9.26-9.6-9.6 5.06-.34 9.26-4.54 9.6-9.6Z"/></svg>,
  link: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>,
  key: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.2-8.2M17 5l2 2M15 7l2 2"/></svg>,
  chip: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>,
  server: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01"/></svg>,
}

const STORE_KEY = 'aistudio_state_v2'
const SIDE_MIN = 200, SIDE_MAX = 420
const DEFAULT_FOLDER = './output'

function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) } catch { return null }
}

function folderName(p) {
  if (!p) return ''
  const parts = String(p).replace(/\\/g, '/').split('/').filter(Boolean)
  return parts[parts.length - 1] || p
}

function relTime(iso) {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return '刚刚'
  if (s < 3600) return Math.floor(s / 60) + '分钟前'
  if (s < 86400) return Math.floor(s / 3600) + '小时前'
  if (s < 86400 * 30) return Math.floor(s / 86400) + '天前'
  return Math.floor(s / 86400 / 30) + '个月前'
}

/* 聊天区只保留文本对话：旧版本出图时会在消息里塞一条空内容的 ai 记录，一律清掉 */
const hasText = (m) => typeof m?.content === 'string' && m.content.trim().length > 0
const textOnly = (arr) => (arr || []).filter(hasText)

const TRASH_MS = 30 * 86400000
const alive = (t) => Date.now() - new Date(t.deletedAt).getTime() < TRASH_MS
const daysLeft = (iso) => Math.max(1, Math.ceil((new Date(iso).getTime() + TRASH_MS - Date.now()) / 86400000))

export default function Home() {
  const [tasks, setTasks] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [views, setViews] = useState({})
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [genMode, setGenMode] = useState('image')
  const [busy, setBusy] = useState(false)
  const [folder, setFolder] = useState(DEFAULT_FOLDER)
  const [folderChosen, setFolderChosen] = useState(false)
  const [openFolders, setOpenFolders] = useState({})
  const [modal, setModal] = useState(null)
  const [cfgForm, setCfgForm] = useState(null)
  const [newName, setNewName] = useState('')
  const [pendingFolder, setPendingFolder] = useState(null)
  const [toast, setToast] = useState('')
  const [chatW, setChatW] = useState(44)
  const [sideW, setSideW] = useState(264)
  const [undoN, setUndoN] = useState(0)
  const [redoN, setRedoN] = useState(0)
  const [trash, setTrash] = useState([])
  const [trashOpen, setTrashOpen] = useState(false)
  const [menu, setMenu] = useState(null)
  const [renamingId, setRenamingId] = useState(null)
  const [renameVal, setRenameVal] = useState('')
  const [isMax, setIsMax] = useState(false)
  const chatRef = useRef(null)
  const boardRef = useRef(null)
  const appRef = useRef(null)
  const splitRef = useRef(null)
  const splitDrag = useRef(false)
  const sideDrag = useRef(false)

  const active = tasks.find(t => t.id === activeId)
  const recentTasks = tasks.filter(t => !t.folder)
  const folderKeys = [...new Set(tasks.filter(t => t.folder).map(t => t.folder))]
  const shownMsgs = messages.filter(hasText)

  useEffect(() => {
    const s = load()
    const list = ((s && s.tasks) || []).map(t => ({ ...t, messages: textOnly(t.messages) }))
    if (s) {
      setFolder(s.folder || DEFAULT_FOLDER)
      setFolderChosen(!!s.folderChosen)
      setOpenFolders(s.openFolders || {})
      setViews(s.views || {})
      if (s.chatW) setChatW(s.chatW)
      if (s.sideW) setSideW(Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(s.sideW))))
      if (s.genMode === 'video' || s.genMode === 'image') setGenMode(s.genMode)
      setTrash((s.trash || []).filter(alive).map(t => ({ ...t, messages: textOnly(t.messages) })))
    }
    if (list.length) {
      setTasks(list)
      setActiveId(s && s.activeId && list.some(t => t.id === s.activeId) ? s.activeId : list[0].id)
    } else {
      const id = Date.now().toString()
      setTasks([{
        id, name: '新任务', messages: [], time: new Date().toISOString(),
        folder: null, outFolder: (s && s.folder) || DEFAULT_FOLDER, nodes: [], links: [],
      }])
      setActiveId(id)
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      localStorage.setItem(STORE_KEY, JSON.stringify({ tasks, activeId, folder, folderChosen, openFolders, chatW, sideW, trash, genMode, views }))
    }, 400)
    return () => clearTimeout(t)
  }, [tasks, activeId, folder, folderChosen, openFolders, chatW, sideW, trash, genMode, views])

  useEffect(() => {
    if (active) setMessages(textOnly(active.messages))
    else setMessages([])
  }, [activeId])

  useEffect(() => {
    if (!activeId) return
    const id = activeId
    setTasks(prev => prev.map(x => {
      if (x.id !== id) return x
      if (x.messages === messages) return x
      return { ...x, messages }
    }))
  }, [messages])

  useEffect(() => { chatRef.current?.scrollTo(0, chatRef.current.scrollHeight) }, [messages])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 1800); return () => clearTimeout(t) } }, [toast])
  useEffect(() => {
    if (!menu) return
    const close = (e) => { if (e.target instanceof Element && e.target.closest('.ctx-menu')) return; setMenu(null) }
    const key = (e) => { if (e.key === 'Escape') setMenu(null) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', key)
    window.addEventListener('wheel', close, { passive: true })
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', key)
      window.removeEventListener('wheel', close)
      window.removeEventListener('resize', close)
    }
  }, [menu])
  useEffect(() => {
    if (!window.electron) return
    window.electron.isMax().then(v => setIsMax(!!v))
    window.electron.onMaxChange(v => setIsMax(!!v))
  }, [])
  useEffect(() => {
    const move = (e) => {
      if (sideDrag.current && appRef.current) {
        const ar = appRef.current.getBoundingClientRect()
        setSideW(Math.min(SIDE_MAX, Math.max(SIDE_MIN, Math.round(e.clientX - ar.left))))
      }
      if (!splitDrag.current || !splitRef.current) return
      const r = splitRef.current.getBoundingClientRect()
      const pct = ((e.clientX - r.left) / r.width) * 100
      setChatW(Math.min(72, Math.max(22, pct)))
    }
    const up = () => {
      if (sideDrag.current) {
        sideDrag.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
      }
      if (!splitDrag.current) return
      splitDrag.current = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [])

  const newTask = () => {
    const name = newName.trim() || '未命名任务'
    const id = Date.now().toString()
    const t = {
      id, name, messages: [], time: new Date().toISOString(),
      folder: pendingFolder || null,
      outFolder: pendingFolder || folder, nodes: [], links: [],
    }
    setTasks(p => [t, ...p]); setActiveId(id)
    if (pendingFolder) {
      setFolder(pendingFolder); setFolderChosen(true)
      setOpenFolders(o => ({ ...o, [pendingFolder]: true }))
    }
    setModal(null); setNewName(''); setPendingFolder(null)
  }

  const pickPendingFolder = async () => {
    if (window.electron?.pickFolder) {
      const f = await window.electron.pickFolder()
      if (f) setPendingFolder(f)
    }
  }

  const pickFolder = async () => {
    if (window.electron?.pickFolder) {
      const f = await window.electron.pickFolder()
      if (f) { setFolder(f); setFolderChosen(true) }
    } else {
      setModal('folder')
    }
  }

  const openSettings = async () => {
    try {
      const r = await fetch('/api/config', { cache: 'no-store' })
      setCfgForm(await r.json())
    } catch {
      setCfgForm({ baseUrl: '', apiKey: '', model: '', comfyUrl: '', outputDir: '' })
    }
    setModal('settings')
  }

  const saveSettings = async () => {
    try {
      const r = await fetch('/api/config', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfgForm || {}),
      })
      const d = await r.json()
      setToast(d.ok ? '已保存' : (d.error || '保存失败'))
    } catch (e) {
      setToast('保存失败')
    }
    setModal(null)
  }

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return
    let id = activeId
    if (!id) {
      id = Date.now().toString()
      const t = {
        id, name: text.slice(0, 20), messages: [], time: new Date().toISOString(),
        folder: folderChosen ? folder : null,
        outFolder: folderChosen ? folder : folder, nodes: [], links: [],
      }
      setTasks(p => [t, ...p]); setActiveId(id)
      if (folderChosen) setOpenFolders(o => ({ ...o, [folder]: true }))
    } else if (!messages.length && (!active?.name || active.name === '新任务' || active.name === '未命名任务')) {
      setTasks(p => p.map(t => t.id === id ? { ...t, name: text.slice(0, 20) } : t))
    }
    const msgs = [...messages, { role: 'user', content: text }]
    setMessages(msgs); setInput(''); setBusy(true)
    try {
      const history = msgs.filter(m => m.role === 'user' || m.role === 'ai').slice(-8).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }))
      const r = await fetch('/api/optimize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history }) })
      const d = await r.json()
      const content = d.content || d.error || ''
      if (content.trim()) setMessages([...msgs, { role: 'ai', content }])
      else setMessages(msgs)
    } catch (e) {
      const msg = /failed to fetch|networkerror|load failed/i.test(String(e))
        ? '本地服务已断开，请重启客户端'
        : String(e).replace(/^TypeError:\s*/, '')
      setMessages([...msgs, { role: 'ai', content: msg }])
    }
    setBusy(false)
  }

  const parse = (text) => {
    const p = text.match(/正向提示词[：:]\s*[>〉]?\s*([\s\S]*?)(?=\n负向提示词|$)/i)
    const n = text.match(/负向提示词[：:]\s*[>〉]?\s*([\s\S]*)/i)
    return { p: p ? p[1].trim().replace(/^>\s*/, '') : '', n: n ? n[1].trim().replace(/^>\s*/, '') : '' }
  }

  const saveDoc = (doc) => {
    if (!activeId) return
    setTasks(p => p.map(t => t.id === activeId ? { ...t, nodes: doc.nodes, links: doc.links } : t))
  }

  const saveView = useCallback((v) => {
    if (!activeId) return
    setViews(p => ({ ...p, [activeId]: { x: v.x, y: v.y, k: v.k } }))
  }, [activeId])

  const openMenu = (e, id) => {
    e.preventDefault()
    e.stopPropagation()
    setMenu({
      id,
      x: Math.min(e.clientX, window.innerWidth - 186),
      y: Math.min(e.clientY, window.innerHeight - 92),
    })
  }

  const startRename = (id) => {
    const t = tasks.find(x => x.id === id)
    if (!t) return
    setRenamingId(id); setRenameVal(t.name); setMenu(null)
  }

  const commitRename = () => {
    const id = renamingId
    const v = renameVal.trim()
    if (id && v) setTasks(p => p.map(t => t.id === id ? { ...t, name: v } : t))
    setRenamingId(null); setRenameVal('')
  }

  const delTask = (id) => {
    const t = tasks.find(x => x.id === id)
    if (!t) return
    const rest = tasks.filter(x => x.id !== id)
    setTrash(p => [{ ...t, deletedAt: new Date().toISOString() }, ...p.filter(x => x.id !== id)])
    setTasks(rest)
    if (id === activeId) setActiveId(rest[0]?.id || null)
    if (renamingId === id) setRenamingId(null)
    setMenu(null)
    setToast('已移入回收站')
  }

  const restoreTask = (id) => {
    const t = trash.find(x => x.id === id)
    if (!t) return
    const { deletedAt, ...task } = t
    setTrash(p => p.filter(x => x.id !== id))
    setTasks(p => [task, ...p])
    if (task.folder) setOpenFolders(o => ({ ...o, [task.folder]: true }))
    setActiveId(task.id)
    setToast('已恢复')
  }

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setToast('已复制') } catch { setToast('复制失败') }
  }

  const toPrompt = (m) => {
    const { p, n } = parse(m.content)
    if (!p) { setToast('未识别到提示词'); return }
    boardRef.current?.applyPrompt(p, n, genMode)
    setToast(genMode === 'video' ? '已填入视频卡片' : '已填入图片卡片')
  }

  const taskRow = (t, withIcon) => {
    const ren = renamingId === t.id
    return (
      <div
        key={t.id}
        className={'item ' + (t.id === activeId ? 'active' : '')}
        onClick={() => { if (!ren) setActiveId(t.id) }}
        onContextMenu={e => openMenu(e, t.id)}
      >
        {withIcon && <span className="ico">{I.chat}</span>}
        {ren
          ? <input
              className="ren" autoFocus value={renameVal}
              onClick={e => e.stopPropagation()}
              onChange={e => setRenameVal(e.target.value)}
              onBlur={commitRename}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); commitRename() }
                else if (e.key === 'Escape') { setRenamingId(null); setRenameVal('') }
              }}
            />
          : <span className="nm">{t.name}</span>}
        {!ren && <span className="tm">{relTime(t.time)}</span>}
      </div>
    )
  }

  return (
    <div>
      <div className="titlebar">
        <span className="tb-logo">{I.spark}</span>
        <span className="name">AI Studio</span>
        <div className="spacer"/>
        <div className="winctl">
          <button className="wc" onClick={() => window.electron?.min?.()} title="最小化">{I.winMin}</button>
          <button className="wc" onClick={() => window.electron?.max?.()} title={isMax ? '还原' : '最大化'}>{isMax ? I.winRestore : I.winMax}</button>
          <button className="wc close" onClick={() => window.electron?.close?.()} title="关闭">{I.winClose}</button>
        </div>
      </div>

      <div className="app" ref={appRef} style={{ gridTemplateColumns: sideW + 'px minmax(0, 1fr)' }}>
        <aside className="sidebar">
          <div className="side-actions">
            <button className="side-btn primary" onClick={() => { setPendingFolder(folderChosen ? folder : null); setNewName(''); setModal('new') }}>{I.plus} 新建任务</button>
            <button className="side-btn" onClick={pickFolder}>{I.folder} 选择文件夹</button>
          </div>
          <div className="side-scroll">
            <div className="side-sec">
              <h3>最近</h3>
              {recentTasks.slice(0, 12).map(t => taskRow(t, true))}
            </div>
            {folderKeys.length > 0 && <div className="side-sec">
              <h3>分组</h3>
              {folderKeys.map(f => {
                const open = openFolders[f] !== false
                const list = tasks.filter(t => t.folder === f)
                return (
                  <div key={f}>
                    <div className={'group-head ' + (open ? 'open' : '')} onClick={() => setOpenFolders(p => ({...p, [f]: !open}))}>
                      <span className="arrow">{I.arrow}</span>{I.folder} {folderName(f)}
                    </div>
                    {open && <div className="group-children">
                      {list.map(t => taskRow(t, false))}
                    </div>}
                  </div>
                )
              })}
            </div>}
            {trash.length > 0 && <div className="side-sec trash-sec">
              <div className={'group-head ' + (trashOpen ? 'open' : '')} onClick={() => setTrashOpen(o => !o)}>
                <span className="arrow">{I.arrow}</span>{I.trash}
                <span className="gh-txt">回收站</span>
                <span className="cnt">{trash.length}</span>
              </div>
              {trashOpen && <div className="group-children">
                {trash.map(t => (
                  <div key={t.id} className="item trashed">
                    <span className="nm">{t.name}</span>
                    <span className="tm">剩{daysLeft(t.deletedAt)}天</span>
                    <button className="restore" title="恢复" onClick={e => { e.stopPropagation(); restoreTask(t.id) }}>{I.restore}</button>
                  </div>
                ))}
              </div>}
            </div>}
          </div>
          <StatsPanel />
        </aside>

        <div
          className="side-grip"
          style={{ left: sideW + 'px' }}
          onPointerDown={() => {
            sideDrag.current = true
            document.body.style.cursor = 'col-resize'
            document.body.style.userSelect = 'none'
          }}
          onDoubleClick={() => setSideW(264)}
        />

        <main className="center">
          <div className="center-head">
            <span className="t">{active?.name || '新任务'}</span>
            <button className="hd" title="撤销  Ctrl+Z" disabled={!undoN} onClick={() => boardRef.current?.undo()}>{I.undo}</button>
            <button className="hd" title="重做  Ctrl+Shift+Z" disabled={!redoN} onClick={() => boardRef.current?.redo()}>{I.redo}</button>
            <span className="hd-sep"/>
            <button title="输出文件夹" onClick={() => setModal('folder')}>{I.folder}</button>
            <button title="设置" onClick={openSettings}>{I.more}</button>
          </div>
          <div className="split" ref={splitRef}>
            <section className="pane-chat" style={{ width: chatW + '%' }}>
              <div className="chat" ref={chatRef}>
                {shownMsgs.length === 0 && <div className="empty"><span className="empty-ico">{I.chat}</span></div>}
                {shownMsgs.map((m, i) => (
                  <div className={'msg ' + (m.role === 'user' ? 'user' : 'ai')} key={i}>
                    <div className="avatar">{m.role === 'user' ? '我' : '✦'}</div>
                    <div className="bubble">
                      {m.content}
                      {m.role === 'ai' && m.content && <div className="copyrow">
                        <button className="mini-btn solid" onClick={() => toPrompt(m)}>{genMode === 'video' ? I.video : I.img}填入提示词</button>
                        <button className="mini-btn" onClick={() => copy(m.content)}>{I.copy} 复制</button>
                      </div>}
                    </div>
                  </div>
                ))}
                {busy && <div className="msg ai"><div className="avatar">✦</div><div className="bubble"><span className="spin">◌</span></div></div>}
              </div>
              <div className="composer">
                <div className="cmode">
                  <button className={genMode === 'image' ? 'on' : ''} title="图片" onClick={() => setGenMode('image')}>{I.img}</button>
                  <button className={genMode === 'video' ? 'on' : ''} title="视频" onClick={() => setGenMode('video')}>{I.video}</button>
                </div>
                <div className="cmrow">
                  <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}/>
                  <button className="send" onClick={send} disabled={busy}>{I.send}</button>
                </div>
              </div>
            </section>

            <div className="divider" onPointerDown={() => {
              splitDrag.current = true
              document.body.style.cursor = 'col-resize'
              document.body.style.userSelect = 'none'
            }}/>

            <section className="pane-canvas">
              <CanvasBoard
                key={activeId || 'draft'}
                ref={boardRef}
                viewId={activeId || 'draft'}
                initial={{ nodes: active?.nodes || [], links: active?.links || [], view: views[activeId] }}
                ctx={{ size: 1024, folder: active?.outFolder || folder, group: active?.folder ? folderName(active.folder) : '' }}
                onViewChange={saveView}
                onDocChange={saveDoc}
                onToast={setToast}
                onHistory={h => { setUndoN(h.p); setRedoN(h.f) }}
              />
            </section>
          </div>
        </main>
      </div>

      {modal === 'new' && <div className="overlay" onClick={() => setModal(null)}>
        <div className="modal" onClick={e => e.stopPropagation()}>
          <h2>新建任务</h2>
          <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && newTask()}/>
          <button className={'folder-row ' + (pendingFolder ? 'has' : '')} onClick={pickPendingFolder}>
            {I.folder}
            <span className="fn">{pendingFolder ? folderName(pendingFolder) : ''}</span>
            {pendingFolder && <span className="clr" onClick={e => { e.stopPropagation(); setPendingFolder(null) }}>{I.x}</span>}
          </button>
          <div className="row"><button className="no" onClick={() => setModal(null)}>取消</button><button className="ok" onClick={newTask}>创建</button></div>
        </div>
      </div>}
      {modal === 'folder' && <div className="overlay" onClick={() => setModal(null)}>
        <div className="modal" onClick={e => e.stopPropagation()}>
          <h2>选择文件夹</h2>
          <input autoFocus value={folder} onChange={e => setFolder(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { setFolderChosen(true); setModal(null) } }}/>
          <div className="row"><button className="no" onClick={() => setModal(null)}>取消</button><button className="ok" onClick={() => { setFolderChosen(true); setModal(null) }}>确定</button></div>
        </div>
      </div>}
      {modal === 'settings' && cfgForm && <div className="overlay" onClick={() => setModal(null)}>
        <div className="modal cfg-modal" onClick={e => e.stopPropagation()}>
          <div className="cfg-row">
            <span className="cfg-ico">{I.link}</span>
            <input value={cfgForm.baseUrl || ''} onChange={e => setCfgForm({ ...cfgForm, baseUrl: e.target.value })} spellCheck={false}/>
          </div>
          <div className="cfg-row">
            <span className="cfg-ico">{I.key}</span>
            <input type="password" value={cfgForm.apiKey || ''} onChange={e => setCfgForm({ ...cfgForm, apiKey: e.target.value })} spellCheck={false}/>
          </div>
          <div className="cfg-row">
            <span className="cfg-ico">{I.chip}</span>
            <input value={cfgForm.model || ''} onChange={e => setCfgForm({ ...cfgForm, model: e.target.value })} spellCheck={false}/>
          </div>
          <div className="cfg-row">
            <span className="cfg-ico">{I.server}</span>
            <input value={cfgForm.comfyUrl || ''} onChange={e => setCfgForm({ ...cfgForm, comfyUrl: e.target.value })} spellCheck={false}/>
          </div>
          <div className="cfg-row">
            <span className="cfg-ico">{I.folder}</span>
            <input value={cfgForm.outputDir || ''} onChange={e => setCfgForm({ ...cfgForm, outputDir: e.target.value })} spellCheck={false}/>
            <button className="cfg-pick" title="选择文件夹" onClick={async () => {
              if (window.electron?.pickFolder) { const f = await window.electron.pickFolder(); if (f) setCfgForm(c => ({ ...c, outputDir: f })) }
            }}>{I.folder}</button>
          </div>
          <div className="row"><button className="no" onClick={() => setModal(null)}>取消</button><button className="ok" onClick={saveSettings}>保存</button></div>
        </div>
      </div>}
      {menu && <div className="ctx-menu" style={{ left: menu.x, top: menu.y }}>
        <button onClick={() => startRename(menu.id)}>{I.pencil}<span>重命名</span></button>
        <button onClick={() => delTask(menu.id)}>{I.trash}<span>删除</span></button>
      </div>}
      {toast && <div style={{position:'fixed',bottom:24,left:'50%',transform:'translateX(-50%)',background:'#1f2430',color:'#fff',padding:'10px 20px',borderRadius:9,zIndex:99}}>{toast}</div>}
    </div>
  )
}
