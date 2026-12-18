import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getConfig } from '@/lib/config'

function buildWorkflow(positive, negative, seed, w, h, prefix, refName, strength) {
  const wf = {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: 'z_image_turbo_int8_convrot.safetensors', weight_dtype: 'default' } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen_3_4b_fp8_mixed.safetensors', type: 'lumina2', device: 'default' } },
    '3': { class_type: 'VAELoader', inputs: { vae_name: 'ae.safetensors' } },
    '4': { class_type: 'CLIPTextEncode', inputs: { text: positive, clip: ['2', 0] } },
    '5': { class_type: 'CLIPTextEncode', inputs: { text: negative || '', clip: ['2', 0] } },
    '6': { class_type: 'EmptySD3LatentImage', inputs: { width: w, height: h, batch_size: 1 } },
    '7': { class_type: 'ModelSamplingAuraFlow', inputs: { shift: 3, model: ['1', 0] } },
    '8': { class_type: 'KSampler', inputs: {
      model: ['7', 0], seed, steps: 8, cfg: 1.0,
      sampler_name: 'res_multistep', scheduler: 'simple',
      positive: ['4', 0], negative: ['5', 0],
      latent_image: ['6', 0], denoise: 1.0,
    } },
    '9': { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    '10': { class_type: 'SaveImage', inputs: { images: ['9', 0], filename_prefix: prefix || 'AIStudio' } },
  }
  if (refName) {
    /* 参考图先按目标尺寸铺满裁齐（lanczos + center crop）再编码成起点 latent。
       不缩放的话输出尺寸永远跟着参考图走，比例和清晰度选择完全失效；
       用 center 裁齐而不是拉伸，是为了不把参考图画变形。 */
    wf['11'] = { class_type: 'LoadImage', inputs: { image: refName } }
    wf['12'] = { class_type: 'ImageScale', inputs: {
      image: ['11', 0], upscale_method: 'lanczos', width: w, height: h, crop: 'center',
    } }
    wf['13'] = { class_type: 'VAEEncode', inputs: { pixels: ['12', 0], vae: ['3', 0] } }
    wf['8'].inputs.latent_image = ['13', 0]
    /* 8 步 turbo 上 denoise 0.62 等于重画，画面会整个跑掉；默认 0.4，可从前端调 */
    wf['8'].inputs.denoise = Math.min(1, Math.max(0.05, Number(strength) || 0.4))
  }
  return wf
}

/* 显存被打爆时 ComfyUI 只会甩一坨英文堆栈，这里换成能照做的提示 */
function oomMsg(raw) {
  const s = String(raw)
  if (/out of memory|Allocation on device|CUDA error: out of memory|OOM/i.test(s)) {
    return '显存不足，清晰度降一档再试'
  }
  return s.slice(0, 500)
}

async function post(url, data) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  return r.json()
}

async function waitForComfy(comfy, timeout = 180000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${comfy}/system_stats`)
      if (r.ok) return true
    } catch {}
    await new Promise(r => setTimeout(r, 1000))
  }
  return false
}

export async function GET() {
  const cfg = getConfig() || {}
  return NextResponse.json({ comfy: cfg.comfyUrl || 'http://127.0.0.1:8188' })
}

export async function POST(req) {
  try {
    const { positive, negative, seed, size, width, height, folder, filename, refPath, refPaths, strength, clientId } = await req.json()
    const cfg = getConfig() || {}
    const comfy = cfg.comfyUrl || 'http://127.0.0.1:8188'
    if (!(await waitForComfy(comfy))) return NextResponse.json({ error: '生图服务启动超时' }, { status: 500 })
    const s = Number(size) || 1024
    const clamp = v => Math.min(2048, Math.max(256, Math.round(Number(v) || 0) || s))
    const w = clamp(width)
    const h = clamp(height)
    const sd = Number(seed) || Math.floor(Math.random() * 1e15)

    const clean = String(filename || '').replace(/[\\/:*?"<>|]/g, '').trim()
    const prefix = clean || 'AIStudio'

    /* 参考图：复制到 ComfyUI input 目录后作为图生图起点。
       前端可以接多张（refPaths），当前 z_image_turbo 只认一张起点，取第一张；
       其余张数留给以后换支持 reference 的底模时直接接上。 */
    const list = (Array.isArray(refPaths) ? refPaths : []).filter(p => typeof p === 'string' && p)
    const firstRef = list.length ? list[0] : refPath
    let refName = null
    if (firstRef && fs.existsSync(firstRef)) {
      try {
        const outDir0 = (cfg.outputDir || '').replace(/\\/g, '/')
        const inDir = path.join(path.dirname(outDir0), 'input')
        fs.mkdirSync(inDir, { recursive: true })
        const ext = (path.extname(firstRef) || '.png').toLowerCase()
        refName = 'ref_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ext
        fs.copyFileSync(firstRef, path.join(inDir, refName))
      } catch { refName = null }
    }

    const result = await post(`${comfy}/prompt`, {
      prompt: buildWorkflow(positive, negative || '', sd, w, h, prefix, refName, strength),
      client_id: clientId || 'ai-studio-' + Math.random().toString(36).slice(2),
    })
    if (result.error) return NextResponse.json({ error: oomMsg(JSON.stringify(result.error)) }, { status: 500 })
    const pid = result.prompt_id

    /* 2048 方图单张要 140s 左右，留足余量 */
    const deadline = Date.now() + 420000
    let images = []
    while (Date.now() < deadline) {
      const h = await fetch(`${comfy}/history/${pid}`).then(r => r.json())
      if (h[pid]) {
        const entry = h[pid]
        if (entry.status?.status_str === 'error') {
          return NextResponse.json({ error: oomMsg('生成失败: ' + JSON.stringify(entry)) }, { status: 500 })
        }
        for (const out of Object.values(entry.outputs || {})) {
          if (out.images) images.push(...out.images)
        }
        break
      }
      await new Promise(r => setTimeout(r, 1500))
    }
    if (!images.length) return NextResponse.json({ error: '未生成图片（超时）' }, { status: 500 })

    const img = images[0]
    const outDir = (cfg.outputDir || '').replace(/\\/g, '/')
    const src = path.join(outDir, img.filename)

    let savedPath = src
    let finalName = img.filename
    const dir = folder || outDir
    try {
      fs.mkdirSync(dir, { recursive: true })
      if (clean) {
        let candidate = clean + '.png'
        let n = 1
        while (fs.existsSync(path.join(dir, candidate))) { candidate = `${clean} (${n}).png`; n++ }
        finalName = candidate
      }
      savedPath = path.join(dir, finalName)
      if (path.resolve(savedPath) !== path.resolve(src)) fs.copyFileSync(src, savedPath)
    } catch {}

    return NextResponse.json({
      filename: finalName,
      path: savedPath.replace(/\\/g, '/'),
      url: `/api/image?name=${encodeURIComponent(finalName)}&p=${encodeURIComponent(savedPath.replace(/\\/g, '/'))}`,
      seed: sd,
      size: s,
      width: w,
      height: h,
      time: new Date().toISOString(),
    })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
