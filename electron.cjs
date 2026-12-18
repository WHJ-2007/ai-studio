const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeImage } = require('electron')
const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

let server = null
let comfy = null
let comfyStarting = false
let win = null
let quitting = false
let restarts = 0

const http = require('http')

/* 端口必须固定 3210：localStorage 按 origin 隔离，换端口会让用户的画布数据看起来凭空消失 */
const PORT = 3210

/* 外部推理引擎安装目录，可用环境变量覆盖 */
const WANGP_DIR = process.env.WANGP_DIR || path.join(__dirname, '..', 'WanGP')
const COMFY_DIR = process.env.COMFY_DIR || path.join(__dirname, '..', 'ComfyUI_windows_portable')

/* 探测 3210：up=有人在听，ours=确实是本项目（标题 AI Studio） */
function probeRoot(port = PORT) {
  return new Promise(resolve => {
    const req = http.get(`http://127.0.0.1:${port}/`, r => {
      let body = ''
      r.setEncoding('utf8')
      r.on('data', c => { if (body.length < 6000) body += c })
      r.on('end', () => { r.resume(); resolve({ up: true, ours: /<title>AI Studio<\/title>/.test(body) }) })
    })
    req.setTimeout(2000, () => req.destroy())
    req.on('error', () => resolve({ up: false, ours: false }))
  })
}

function ping(url) {
  return new Promise(resolve => {
    const req = http.get(url, r => { r.resume(); resolve(true) })
    req.setTimeout(1500, () => req.destroy())
    req.on('error', () => resolve(false))
  })
}

async function startComfyIfNeeded() {
  if (await ping('http://127.0.0.1:8188/system_stats')) {
    console.log('[comfy] already running')
    return
  }
  if (comfyStarting) return
  comfyStarting = true
  const root = COMFY_DIR
  const py = path.join(root, 'python_embeded', 'python.exe')
  /* --disable-auto-launch：--windows-standalone-build 会默认把 ComfyUI 在浏览器里打开，这里显式关掉 */
  const args = ['-s', 'ComfyUI/main.py', '--windows-standalone-build', '--disable-auto-launch', '--lowvram', '--preview-method', 'auto']
  comfy = spawn(py, args, { cwd: root, windowsHide: true, detached: true, stdio: 'ignore' })
  comfy.on('error', () => { comfyStarting = false })
  comfy.on('exit', () => { comfyStarting = false })
  comfy.unref()
  console.log('[comfy] launching...')
}

/* ---- 本地视频生成：MiniMax H3（WanGP headless MCP）---- */
const H3_BAT = path.join(WANGP_DIR, 'start-mcp-headless.bat')
let h3 = null
let h3Starting = false

function portOpen(port) {
  return new Promise(resolve => {
    const socket = require('net').connect({ host: '127.0.0.1', port })
    socket.setTimeout(1200)
    socket.on('connect', () => { socket.destroy(); resolve(true) })
    socket.on('timeout', () => { socket.destroy(); resolve(false) })
    socket.on('error', () => resolve(false))
  })
}

async function startH3IfNeeded() {
  if (await portOpen(8000)) {
    console.log('[h3] already running')
    return
  }
  if (h3Starting) return
  if (!fs.existsSync(H3_BAT)) {
    console.log('[h3] launcher not found:', H3_BAT)
    return
  }
  h3Starting = true
  h3 = spawn('cmd.exe', ['/c', H3_BAT], {
    cwd: path.dirname(H3_BAT),
    windowsHide: true,
    detached: true,
    stdio: 'ignore',
  })
  h3.on('error', e => { h3Starting = false; console.log('[h3] launch failed', e) })
  h3.unref()
  console.log('[h3] launching...')
}

/* 粘贴图片存放在 userData 下，系统清理临时目录也不会丢 */function pasteDir() {
  const dir = path.join(app.getPath('userData'), 'pasted')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

/* 旧版把粘贴图写在系统临时目录，启动时搬到正式目录，保证旧节点仍能显示 */
function migrateLegacyPastes() {
  try {
    const old = path.join(app.getPath('temp'), 'ai-studio-paste')
    if (!fs.existsSync(old)) return
    const dir = pasteDir()
    for (const name of fs.readdirSync(old)) {
      const src = path.join(old, name)
      const dst = path.join(dir, name)
      if (!fs.existsSync(dst)) { try { fs.copyFileSync(src, dst) } catch {} }
    }
  } catch {}
}

function startServer() {
  const nextBin = path.join(__dirname, 'node_modules', 'next', 'dist', 'bin', 'next')
  server = spawn(process.execPath, [nextBin, 'start', '-p', String(PORT)], {
    cwd: __dirname,
    env: { ...process.env, NODE_ENV: 'production', AI_STUDIO_PASTE_DIR: pasteDir() },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.on('data', d => process.stdout.write('[next] ' + d))
  server.stderr.on('data', d => process.stderr.write('[next] ' + d))
  /* 服务异常退出（崩溃/被杀）时自愈，避免整页请求变成 Failed to fetch */
  server.on('exit', code => {
    if (quitting) return
    if (restarts >= 3) {
      /* 重启用尽：如果是被别的实例先占了端口，就退回复用；否则别让窗口停在一张错误页上 */
      probeRoot().then(st => { if (!quitting && st.up && st.ours) createWindow() })
      return
    }
    restarts += 1
    console.log('[next] exited code=' + code + ', restart ' + restarts)
    setTimeout(() => { if (!quitting) startServer() }, 1200)
  })
}

function waitForServer(cb, tries = 0) {
  require('http').get(`http://127.0.0.1:${PORT}`, r => { r.resume(); cb() })
    .on('error', () => {
      if (tries > 60) return cb()
      setTimeout(() => waitForServer(cb, tries + 1), 1000)
    })
}

function createWindow() {
  if (win && !win.isDestroyed()) { win.focus(); return }
  win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 1100, minHeight: 700,
    frame: false,
    backgroundColor: '#ffffff',
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.cjs') },
  })
  win.loadURL(`http://127.0.0.1:${PORT}`)
  /* 兜底：任何页面都别想再弹出浏览器窗口 */
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${PORT}`)) e.preventDefault()
  })
  const sendMax = () => { if (win && !win.isDestroyed()) win.webContents.send('win-max-state', win.isMaximized()) }
  win.on('maximize', sendMax)
  win.on('unmaximize', sendMax)
  win.on('closed', () => { win = null })
}

app.whenReady().then(async () => {
  migrateLegacyPastes()
  startComfyIfNeeded()
  /* H3 不在启动时预热：打开软件就吃 10.6 GB 太亏。
     视频节点被点中/提示词开始输入时由 /api/video?warm=1 静默拉起，空闲 5 分钟自动退出 */
  const st = await probeRoot()
  if (st.up && !st.ours) {
    /* 端口被别的程序占着：宁可不启动，也不能把用户带到别人的页面上 */
    dialog.showErrorBox('端口被占用', '本地端口 3210 已被其他程序占用，请关闭该程序后重新打开 AI Studio。')
    app.quit()
    return
  }
  if (st.up && st.ours) {
    /* 上一次的 next 进程还活着，直接复用它，保证 localStorage 里的画布数据不变 */
    console.log('[next] reuse running server on ' + PORT)
    createWindow()
    return
  }
  startServer()
  waitForServer(createWindow)
})

app.on('before-quit', () => { quitting = true })
app.on('will-quit', () => { quitting = true; try { server?.kill() } catch {} })

ipcMain.handle('pickFolder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
  return r.canceled ? null : r.filePaths[0].replace(/\\/g, '/')
})
ipcMain.handle('openFolder', async (_, folder) => { if (folder) shell.openPath(folder) })

ipcMain.handle('copyImage', async (_, p) => {
  try {
    if (!p || !fs.existsSync(p)) return false
    const img = nativeImage.createFromPath(p)
    if (img.isEmpty()) return false
    clipboard.writeImage(img)
    return true
  } catch { return false }
})

ipcMain.handle('openDefault', async (_, p) => {
  try { if (p && fs.existsSync(p)) await shell.openPath(p); return true } catch { return false }
})

ipcMain.handle('openWith', async (_, p) => {
  try {
    if (!p || !fs.existsSync(p)) return false
    spawn('rundll32.exe', ['shell32.dll,OpenAs_RunDLL', p], { detached: true, stdio: 'ignore' }).unref()
    return true
  } catch { return false }
})

ipcMain.handle('revealFile', async (_, p) => {
  try { if (p && fs.existsSync(p)) { shell.showItemInFolder(p); return true } return false } catch { return false }
})

ipcMain.handle('pickFiles', async () => {
  try {
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '素材', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'txt', 'md', 'json', 'csv'] }],
    })
    if (r.canceled) return []
    return r.filePaths.map(p => {
      const ext = path.extname(p).toLowerCase()
      const isImg = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'].includes(ext)
      let text = ''
      if (!isImg) {
        try { if (fs.statSync(p).size < 300000) text = fs.readFileSync(p, 'utf8') } catch {}
      }
      return { path: p.replace(/\\/g, '/'), name: path.basename(p), image: isImg, text }
    })
  } catch { return [] }
})

ipcMain.handle('clipboardImage', async () => {
  try {
    const img = clipboard.readImage()
    if (img && !img.isEmpty()) {
      const dir = pasteDir()
      const f = path.join(dir, 'paste_' + Date.now() + '.png')
      fs.writeFileSync(f, img.toPNG())
      return { path: f.replace(/\\/g, '/'), name: path.basename(f) }
    }
    const t = clipboard.readText()
    return t ? { text: t } : null
  } catch { return null }
})
ipcMain.on('win-min', () => win?.minimize())
ipcMain.on('win-max', () => win?.isMaximized() ? win.unmaximize() : win.maximize())
ipcMain.on('win-close', () => win?.close())
ipcMain.handle('win-is-max', () => !!win?.isMaximized())

app.on('window-all-closed', () => { if (server) server.kill(); app.quit() })
