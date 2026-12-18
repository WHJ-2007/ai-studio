import { NextResponse } from 'next/server'
import { getConfig } from '@/lib/config'

export async function POST(req) {
  try {
    const { messages } = await req.json()
    const cfg = getConfig()
    if (!cfg?.apiKey) return NextResponse.json({ error: '未配置 DeepSeek' }, { status: 500 })

    const sys = {
      role: 'system',
      content: '你是 AI 绘画提示词专家。用户用中文描述想要的画面，你把它优化成专业的生图提示词。\n严格按下面格式输出，不要多余文字：\n正向提示词：>开头，一段英文，包含主体、细节、光线、镜头、画质等\n负向提示词：>开头，一段英文，列出要避免的缺陷\n只输出这两行。',
    }

    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [sys, ...(messages || [])],
        temperature: 0.7,
        stream: false,
      }),
    })

    if (!res.ok) {
      const t = await res.text()
      return NextResponse.json({ error: `DeepSeek ${res.status}: ${t.slice(0, 300)}` }, { status: 500 })
    }
    const d = await res.json()
    const content = d.choices?.[0]?.message?.content || ''
    return NextResponse.json({ content })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
