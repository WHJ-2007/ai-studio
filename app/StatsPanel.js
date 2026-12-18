'use client'
import { useEffect, useRef, useState } from 'react'

const CAP = 60
const W = 100
const H = 26

const ROWS = [
  { k: 'cpuTemp', label: 'CPU温', color: '#ef4444', temp: true },
  { k: 'gpuTemp', label: 'GPU温', color: '#f472b6', temp: true },
  { k: 'net', label: '网络', color: '#4f6ef7' },
  { k: 'gpu', label: 'GPU', color: '#8b5cf6' },
  { k: 'cpu', label: 'CPU', color: '#10b981' },
  { k: 'vram', label: '显存', color: '#f59e0b' },
  { k: 'mem', label: '内存', color: '#06b6d4' },
]

function Spark({ data, color, fixedMax, temp }) {
  const n = data.length
  if (!n) {
    return (
      <svg className="sp" viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none">
        <line x1="0" y1={H - 3} x2={W} y2={H - 3} stroke={color} strokeOpacity="0.18" strokeWidth="1.5" />
      </svg>
    )
  }
  let min = 0
  let max = fixedMax || Math.max(...data, 1)
  if (temp) {
    const lo = Math.min(...data)
    const hi = Math.max(...data)
    min = Math.max(0, Math.floor(lo - 3))
    max = Math.ceil(hi + 3)
    if (max - min < 12) max = min + 12
  }
  const step = W / (CAP - 1)
  const px = (i) => (W - (n - 1 - i) * step).toFixed(2)
  const py = (v) => (H - 3 - ((v - min) / (max - min)) * (H - 8)).toFixed(2)
  const line = data.map((v, i) => px(i) + ',' + py(v)).join(' ')
  const area = 'M' + px(0) + ',' + (H - 3) + ' L' + line.replace(/ /g, ' L') + ' L' + px(n - 1) + ',' + (H - 3) + ' Z'
  const last = { x: px(n - 1), y: py(data[n - 1]) }
  return (
    <svg className="sp" viewBox={'0 0 ' + W + ' ' + H} preserveAspectRatio="none">
      <line x1="0" y1={H - 3} x2={W} y2={H - 3} stroke={color} strokeOpacity="0.16" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d={area} fill={color} fillOpacity="0.1" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last.x} cy={last.y} r="2" fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function fmtNet(bps) {
  const v = Number(bps) || 0
  if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + ' MB/s'
  if (v >= 1024) return (v / 1024).toFixed(0) + ' KB/s'
  return v + ' B/s'
}

export default function StatsPanel() {
  const [d, setD] = useState(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    let t = null
    const pull = async () => {
      try {
        const r = await fetch('/api/stats', { cache: 'no-store' })
        const j = await r.json()
        if (alive.current && !j.error) setD(j)
      } catch {}
      if (alive.current) t = setTimeout(pull, 1000)
    }
    pull()
    return () => { alive.current = false; if (t) clearTimeout(t) }
  }, [])

  const latest = d?.latest || {}
  const hist = d?.history || {}

  return (
    <div className="stats">
      {ROWS.map(row => {
        const arr = hist[row.k] || []
        const v = latest[row.k] || 0
        const text = row.k === 'net' ? fmtNet(v)
          : row.temp ? (v > 0 ? Math.round(v) + '°C' : '—')
          : v + '%'
        return (
          <div className="stat-row" key={row.k}>
            <span className="lb">{row.label}</span>
            <Spark data={arr} color={row.color} fixedMax={row.k === 'net' ? 0 : 100} temp={row.temp} />
            <span className="vl">{text}</span>
          </div>
        )
      })}
    </div>
  )
}
