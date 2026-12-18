import os from 'os'
import { spawn, exec } from 'child_process'

const MAX = 60

const H = { cpuTemp: [], gpuTemp: [], net: [], gpu: [], cpu: [], vram: [], mem: [] }
const S = {
  netIn: 0,
  netOut: 0,
  netTotal: 0,
  gpu: 0,
  gpuTemp: null,
  cpuTemp: null,
  vram: 0,
  vramUsed: 0,
  vramTotal: 0,
  cpu: 0,
  mem: 0,
  gpuReady: false,
}

let started = false
let timer = null
let psProc = null
let prevCpu = os.cpus()
let prevNet = null
let gpuBusy = false

function push(key, v) {
  const arr = H[key]
  arr.push(Math.round(v * 10) / 10)
  if (arr.length > MAX) arr.shift()
}

/* CPU：两次采样之间的占用比 */
function sampleCpu() {
  const cur = os.cpus()
  let idle = 0, total = 0
  for (let i = 0; i < cur.length; i++) {
    const a = cur[i].times
    const b = prevCpu[i] ? prevCpu[i].times : a
    idle += a.idle - b.idle
    total += (a.user - b.user) + (a.nice - b.nice) + (a.sys - b.sys) + (a.idle - b.idle) + (a.irq - b.irq)
  }
  prevCpu = cur
  if (total <= 0) return S.cpu
  return Math.min(100, Math.max(0, (1 - idle / total) * 100))
}

function sampleMem() {
  const total = os.totalmem()
  const free = os.freemem()
  if (!total) return 0
  return Math.min(100, Math.max(0, ((total - free) / total) * 100))
}

/* GPU / 显存：nvidia-smi，异步不阻塞 */
function sampleGpu() {
  if (gpuBusy) return
  gpuBusy = true
  exec(
    'nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits',
    { windowsHide: true, timeout: 4000 },
    (err, out) => {
      gpuBusy = false
      if (err || !out) return
      const first = String(out).trim().split(/\r?\n/)[0]
      const p = first.split(',').map(x => Number(String(x).trim()))
      if (p.length < 3 || p.slice(0, 3).some(n => !Number.isFinite(n))) return
      S.gpu = Math.min(100, Math.max(0, p[0]))
      S.vramUsed = p[1]
      S.vramTotal = p[2]
      S.vram = p[2] > 0 ? Math.min(100, (p[1] / p[2]) * 100) : 0
      if (p.length > 3 && Number.isFinite(p[3]) && p[3] > 0) {
        S.gpuTemp = Math.min(120, Math.max(0, p[3]))
      }
      S.gpuReady = true
    }
  )
}

/* 网络：常驻 PowerShell 每秒输出各网卡累计字节，Node 侧做差值算速率 */
function startNet() {
  const script = [
    "$ErrorActionPreference='SilentlyContinue'",
    'while($true){',
    '  $rx=0; $tx=0; $temp=0;',
    "  Get-NetAdapterStatistics | Where-Object { $_.Name -notmatch 'Loopback' } | ForEach-Object { $rx += $_.ReceivedBytes; $tx += $_.SentBytes }",
    "  Get-Counter '\\Thermal Zone Information(*)\\Temperature' -ErrorAction SilentlyContinue | ForEach-Object { $_.CounterSamples } | ForEach-Object { if ($_.CookedValue -gt $temp) { $temp = $_.CookedValue } }",
    '  [Console]::Out.WriteLine([string]$rx + "," + [string]$tx + "," + [string][math]::Round($temp,1))',
    '  Start-Sleep -Milliseconds 1000',
    '}',
  ].join('\n')

  psProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  })

  let buf = ''
  psProc.stdout.on('data', (d) => {
    buf += d.toString()
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      const m = line.match(/^(\d+),(\d+),([\d.]+)$/)
      if (!m) continue
      const rx = Number(m[1])
      const tx = Number(m[2])
      const temp = Number(m[3])
      /* Windows 热区计数器：CookedValue 是摄氏温度 ×10 */
      if (Number.isFinite(temp) && temp > 0) {
        S.cpuTemp = Math.min(120, Math.max(0, temp / 10))
      }
      const now = Date.now()
      if (prevNet) {
        const dt = Math.max(0.2, (now - prevNet.t) / 1000)
        const din = Math.max(0, rx - prevNet.rx)
        const dout = Math.max(0, tx - prevNet.tx)
        S.netIn = din / dt
        S.netOut = dout / dt
        S.netTotal = (din + dout) / dt
      }
      prevNet = { rx, tx, t: now }
    }
  })

  psProc.on('exit', () => {
    psProc = null
    prevNet = null
    if (started) setTimeout(() => { if (started && !psProc) startNet() }, 3000)
  })
  psProc.on('error', () => { psProc = null })
}

function tick() {
  S.cpu = sampleCpu()
  S.mem = sampleMem()
  sampleGpu()
  push('cpu', S.cpu)
  push('mem', S.mem)
  push('gpu', S.gpu)
  push('vram', S.vram)
  push('net', S.netTotal / 1024) // KB/s
  if (Number.isFinite(S.cpuTemp)) push('cpuTemp', S.cpuTemp)
  if (Number.isFinite(S.gpuTemp)) push('gpuTemp', S.gpuTemp)
}

export function startStats() {
  if (started) return
  started = true
  prevCpu = os.cpus()
  startNet()
  tick()
  timer = setInterval(tick, 1000)
  if (timer.unref) timer.unref()
}

export function getStats() {
  startStats()
  return {
    latest: {
      net: Math.round(S.netTotal),
      netIn: Math.round(S.netIn),
      netOut: Math.round(S.netOut),
      gpu: Math.round(S.gpu),
      gpuTemp: Number.isFinite(S.gpuTemp) ? Math.round(S.gpuTemp * 10) / 10 : null,
      cpuTemp: Number.isFinite(S.cpuTemp) ? Math.round(S.cpuTemp * 10) / 10 : null,
      cpu: Math.round(S.cpu),
      vram: Math.round(S.vram),
      mem: Math.round(S.mem),
      vramUsed: Math.round(S.vramUsed),
      vramTotal: Math.round(S.vramTotal),
    },
    history: H,
  }
}
