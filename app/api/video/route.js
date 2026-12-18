import { spawn, execSync } from 'child_process'
import fs from 'fs'
import net from 'net'
import path from 'path'
import { getConfig } from '@/lib/config'
import { emitVideoProgress, removeVideoClient } from '@/lib/videoProgress'

/* 桥接脚本随本仓库分发；WanGP 引擎安装目录与 Python 环境可用环境变量覆盖 */
const WANGP_DIR = process.env.WANGP_DIR || path.join(process.cwd(), '..', 'WanGP')
const BRIDGE = process.env.H3_BRIDGE || path.join(process.cwd(), 'bridge', 'h3_mcp_bridge.py')
const PYTHON = process.env.WANGP_PYTHON || path.join(WANGP_DIR, 'env_venv', 'Scripts', 'python.exe')
const H3_PORT = 8000

/* ---- 空闲自动释放：H3 常驻约 10.6 GB 内存，闲置 5 分钟就退出 ---- */
const IDLE_MS = 5 * 60 * 1000
let lastTouch = Date.now()
let inflight = 0
let idleTimer = null

function h3Pids() {
  try {
    const out = execSync(`netstat -ano -p tcp`, { encoding: 'utf8', windowsHide: true })
    const pids = out.split('\n')
      .filter(l => l.includes(`:${H3_PORT} `) && l.includes('LISTENING'))
      .map(l => l.trim().split(/\s+/).pop())
      .filter(p => /^\d+$/.test(p))
    return [...new Set(pids)]
  } catch {
    return []
  }
}

function killH3() {
  const pids = h3Pids()
  for (const pid of pids) {
    try { execSync(`taskkill /PID ${pid} /T /F`, { windowsHide: true, stdio: 'ignore' }) } catch {}
  }
  return pids
}

function touch() {
  lastTouch = Date.now()
  if (!idleTimer) idleTimer = setTimeout(idleTick, IDLE_MS + 1000)
}

async function idleTick() {
  idleTimer = null
  const since = Date.now() - lastTouch
  if (inflight > 0 || since < IDLE_MS) {
    idleTimer = setTimeout(idleTick, Math.max(1000, IDLE_MS - since))
    return
  }
  if (await portOpen(H3_PORT)) killH3()
}

function portOpen(port, timeout = 800) {
  return new Promise(resolve => {
    const socket = net.connect({ host: '127.0.0.1', port })
    socket.setTimeout(timeout)
    socket.on('connect', () => { socket.destroy(); resolve(true) })
    socket.on('timeout', () => { socket.destroy(); resolve(false) })
    socket.on('error', () => resolve(false))
  })
}

/* H3 服务没起来时顺手拉一次，免去手动开 bat。
   注意 stdio 不能全 ignore：无有效句柄时 python 起不来，必须给文件句柄 + 留日志。
   _WANGP_LAUNCH_CHILD=initial 让 wgp.py 跳过 supervision 那层 Popen：
   那层会用 sys.executable 再拉一个带控制台的子进程，就是用户看到的黑框。 */
let launching = false
/* H3 是单实例显存/内存大户：不同卡片同时点生成会让 20B 模型抢同一份提交内存，
   直接报 WinError 1455。服务端排队，一次只跑一个任务。 */
let videoChain = Promise.resolve()
function launchH3() {
  if (launching) return
  if (!fs.existsSync(PYTHON) || !fs.existsSync(path.join(WANGP_DIR, 'wgp.py'))) return
  launching = true
  try {
    const logDir = path.join(WANGP_DIR, 'logs')
    fs.mkdirSync(logDir, { recursive: true })
    const fd = fs.openSync(path.join(logDir, 'h3-mcp.log'), 'a')
    fs.writeSync(fd, `\n===== ${new Date().toISOString()} launch by ai-studio =====\n`)
    const child = spawn(PYTHON, [
      'wgp.py', '--mcp', '--mcp-transport', 'streamable-http', '--mcp-port', String(H3_PORT),
      '--mcp-api-version', '2.1', '--mcp-async', '--profile', '5', '--attention', 'sage2',
      // 默认会把 40% 内存锁成 pinned RAM（约 12 GB），本地大模型一开就撞提交上限报 WinError 1455。
      // 视频生成步子长，1~2 GB 锁页足够；把上限压到 6%，留足提交内存给模型权重。
      '--perc-reserved-mem-max', '0.06',
    ], {
      cwd: WANGP_DIR,
      windowsHide: true,
      detached: true,
      stdio: ['ignore', fd, fd],
      env: { ...process.env, HF_ENDPOINT: 'https://hf-mirror.com', HF_HUB_DISABLE_XET: '1',
        // 20 GB 权重默认用 ACCESS_COPY mmap，会按文件大小预占页面文件提交额度，
        // 本地同时开大模型时必然报 WinError 1455。推理只读权重，改成 ACCESS_READ。
        WGP_READ_ONLY_TENSORS: '1', _WANGP_LAUNCH_CHILD: 'initial' },
    })
    child.unref()
  } catch {}
  finally { launching = false }
}

/* 服务冷启动期间不让用户干等：点生成就挂起请求，等端口就绪后直接接着生成。
   前端的爬坡进度从发出请求就开始走，这段启动时间自然算进百分比。 */
async function waitH3(maxMs = 180000) {
  const deadline = Date.now() + maxMs
  while (Date.now() < deadline) {
    if (await portOpen(H3_PORT)) return true
    await new Promise(r => setTimeout(r, 700))
  }
  return portOpen(H3_PORT)
}

function runBridge(args, cid = '') {
  return new Promise((resolve) => {
    const child = spawn(PYTHON, [BRIDGE, ...args], {
      windowsHide: true,
      // 强制 Python 以 UTF-8 输出，否则中文文件名会被 GBK 编码再按 UTF-8 解码成乱码
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', WANGP_DIR },
    })
    let buf = '', raw = '', err = '', finalLine = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', d => {
      raw += d
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim()
        buf = buf.slice(i + 1)
        if (!line) continue
        if (line.startsWith('PROGRESS ')) {
          if (cid) {
            try { emitVideoProgress(cid, JSON.parse(line.slice(9))) } catch {}
          }
          continue
        }
        if (line.startsWith('{')) finalLine = line
      }
    })
    child.stderr.on('data', d => { err += d })
    child.on('error', e => resolve({ ok: false, error: String(e) }))
    child.on('close', () => {
      const tail = buf.trim()
      if (tail.startsWith('{')) finalLine = tail
      try {
        resolve(JSON.parse(finalLine))
      } catch {
        resolve({ ok: false, error: (raw || err).slice(0, 800) || 'bridge returned no JSON' })
      }
    })
  })
}

/* 兜底：桥接返回的路径万一失效（编码问题/文件被移走），就取本次任务期间新出的 mp4 */
function newestOutput(sinceMs) {
  const dir = path.join(WANGP_DIR, 'outputs')
  try {
    const files = fs.readdirSync(dir)
      .filter(f => f.toLowerCase().endsWith('.mp4'))
      .map(f => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .filter(x => x.t >= sinceMs - 10_000)
      .sort((a, b) => b.t - a.t)
    return files.length ? path.join(dir, files[0].f) : ''
  } catch {
    return ''
  }
}

export async function GET(req) {
  const sp = new URL(req.url).searchParams
  touch()
  if (sp.get('release')) {
    const pids = killH3()
    return Response.json({ ok: true, released: pids.length })
  }
  const up = await portOpen(H3_PORT)
  if (sp.get('warm') && !up) launchH3()
  return Response.json({
    running: up,
    starting: !!sp.get('warm') && !up,
    idleSec: Math.round((Date.now() - lastTouch) / 1000),
    idleLimitSec: IDLE_MS / 1000,
    inflight,
  })
}

export async function POST(req) {
  try {
    const body = await req.json()
    const prompt = String(body.prompt || '').trim()
    if (!prompt) return Response.json({ error: '提示词为空' }, { status: 400 })

    const cid = String(body.cid || '')
    const resolution = /^(\d+x\d+|\d{3,4}p)$/.test(body.resolution || '') ? body.resolution : '640x384'
    // H3 FL2VA 单个窗口最多 362 帧（15.08s），更长会被模型直接截断，所以这里就封在 15
    const seconds = Math.min(15, Math.max(1, Number(body.seconds) || 5))
    const seed = Number.isFinite(Number(body.seed)) ? Number(body.seed) : -1
    const framePath = (p) => (typeof p === 'string' && fs.existsSync(p) ? p : '')

    inflight += 1
    touch()
    // 前一个没跑完就等它；inflight 从入队时算，空闲释放不会误杀正在排队的 H3
    const job = videoChain.then(generate, generate)
    videoChain = job.catch(() => {})
    try {
      return await job
    } finally {
      inflight -= 1
      if (cid) removeVideoClient(cid)
      touch()
    }

    async function generate() {
    if (!await portOpen(H3_PORT)) {
      launchH3()
      if (!await waitH3()) return Response.json({ error: 'H3 视频服务启动超时，请重试' }, { status: 503 })
    }

    const refs = (Array.isArray(body.imageRefs) ? body.imageRefs : [])
      .map(framePath).filter(Boolean).slice(0, 3)

    const startedAt = Date.now()
    const result = await runBridge([
      '--prompt', prompt,
      '--resolution', resolution,
      '--seconds', String(seconds),
      '--seed', String(seed),
      '--image-start', framePath(body.imageStart),
      '--image-end', framePath(body.imageEnd),
      '--image-refs', refs.join('|'),
    ], cid)
    if (!result.ok) {
      if (result.raw) console.error('[video] bridge failure:', JSON.stringify(result.raw).slice(0, 2000))
      return Response.json({ error: result.error || '生成失败' }, { status: 500 })
    }

    // 路径可能因编码问题对不上磁盘，此时退回「本次任务期间最新产出的 mp4」
    let src = result.path
    if (!src || !fs.existsSync(src)) {
      const fallback = newestOutput(startedAt)
      if (!fallback) return Response.json({ error: '生成完成但找不到输出文件：' + (result.path || '') }, { status: 500 })
      src = fallback
    }
    const cfg = getConfig() || {}
    const targetDir = body.folder || cfg.outputDir || path.dirname(src)
    fs.mkdirSync(targetDir, { recursive: true })
    // 命名规则与图片节点一致：分组名 + 序号；前端没给就退回「未命名 + 序号」
    let name = String(body.filename || '').replace(/[\\/:*?"<>|]/g, '').trim()
    if (!name) {
      let max = 0
      try {
        for (const f of fs.readdirSync(targetDir)) {
          const m = /^未命名(\d+)/.exec(f)
          if (m) max = Math.max(max, Number(m[1]))
        }
      } catch {}
      name = '未命名' + (max + 1)
    }
    if (!name.toLowerCase().endsWith('.mp4')) name += '.mp4'
    let dest = path.join(targetDir, name)
    let n = 1
    while (fs.existsSync(dest)) { dest = path.join(targetDir, `${name.replace(/\.mp4$/i, '')} (${n++}).mp4`) }
    fs.copyFileSync(src, dest)

    return Response.json({
      path: dest.replace(/\\/g, '/'),
      name: path.basename(dest),
      url: '/api/video/file?p=' + encodeURIComponent(dest.replace(/\\/g, '/')),
      source: src.replace(/\\/g, '/'),
      raw: result.raw,
      ...(Number.isFinite(result.seconds) ? { seconds: result.seconds } : {}),
      ...(Number.isFinite(result.frames) ? { frames: result.frames } : {}),
      ...(result.note ? { note: result.note } : {}),
    })
    }
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 })
  }
}
