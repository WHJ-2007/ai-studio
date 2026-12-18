"""Bridge ai-studio -> WanGP MiniMax H3 over the headless MCP server.

Usage:
  python h3_mcp_bridge.py --prompt "..." [--resolution 640x384] [--seconds 5] [--seed -1] [--timeout 3600]

Prints a single JSON line to stdout:
  {"ok": true, "path": "C:/.../output.mp4", "raw": {...}}
  {"ok": false, "error": "..."}

WanGP must be running as a headless MCP server (start-mcp-headless.bat),
serving streamable-http on http://127.0.0.1:8000/mcp by default.
"""
import argparse
import asyncio
import json
import os
import shutil
import sys
import time

# Windows 上被 Node 的 spawn 拉起时，stdout 默认可能是 cp936(GBK)，
# 中文路径经 GBK 编码后被 Node 按 UTF-8 解码就会变成乱码 -> ENOENT。
# 统一强制 UTF-8 输出，且 JSON 一律 ensure_ascii=True，彻底与编码无关。
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

MCP_URL = os.environ.get("WANGP_MCP_URL", "http://127.0.0.1:8000/mcp")
MODEL_TYPE = os.environ.get("WANGP_H3_MODEL", "minimax_h3_fl2va_pruned")
WGP_ROOT = os.environ.get("WANGP_DIR", os.path.dirname(os.path.abspath(__file__)))
VIDEO_EXTS = (".mp4", ".webm", ".mov", ".mkv", ".avi")
H3_FPS = 24


def normalize_frames(seconds):
    """H3 只接受 5 + 17n 帧；把想要的秒数换算成最接近的合法帧数。"""
    target = max(1, round(float(seconds) * H3_FPS))
    n = max(0, round((target - 5) / 17))
    return 5 + 17 * n


def resolve_media_path(value):
    """WanGP returns paths like '@outputs/xxx.mp4' -> resolve against the WanGP root."""
    if not isinstance(value, str):
        return None
    v = value.strip().replace("\\", "/")
    if not v.lower().endswith(VIDEO_EXTS):
        return None
    if v.startswith("@"):
        v = v[1:]
    if not os.path.isabs(v):
        v = os.path.join(WGP_ROOT, v)
    return v.replace("\\", "/")


def find_media_path(obj):
    """Recursively find the first generated video path in an MCP result."""
    found = []
    if isinstance(obj, dict):
        # Prefer explicit media/path-ish keys, and gallery items over raw logs
        for key, value in obj.items():
            low = key.lower()
            if isinstance(value, str) and (
                low in ("path", "output_file", "output_path", "file", "filename")
                or low.endswith("_path") or low.endswith("_file")
            ):
                p = resolve_media_path(value)
                if p:
                    found.append(p)
            sub = find_media_path(value)
            if sub:
                found.append(sub)
    elif isinstance(obj, list):
        for item in obj:
            sub = find_media_path(item)
            if sub:
                found.append(sub)
    elif isinstance(obj, str):
        p = resolve_media_path(obj)
        if p:
            found.append(p)
    for p in found:
        if os.path.isfile(p):
            return p
    return found[0] if found else None


def text_of(result):
    parts = []
    for c in getattr(result, "content", []) or []:
        t = getattr(c, "text", None)
        if t:
            parts.append(t)
    return "\n".join(parts)


def result_error(payload):
    """WanGP 失败时任务快照里有真实错误；别再退化成 'no video path in result'。"""
    if not isinstance(payload, dict):
        return None
    res = payload.get("result")
    if not isinstance(res, dict):
        return None
    ok = res.get("success")
    status = payload.get("status")
    if ok is not False and status not in ("error", "interrupted", "cancelled"):
        return None
    msgs = []
    for item in res.get("errors") or []:
        if isinstance(item, dict):
            text = item.get("message") or item.get("error") or ""
        else:
            text = item
        if text and str(text) not in msgs:
            msgs.append(str(text))
    if msgs:
        return "；".join(msgs[:3])
    if res.get("cancelled") or status == "cancelled":
        return "任务已取消"
    return "WanGP 生成失败（status=%s）" % (status or "error")


def emit_progress(phase, progress=None, status="", **extra):
    """进度行走 stdout，但和最终 JSON 分开；Node 侧按前缀识别后转成 SSE。"""
    obj = {"phase": phase, "progress": progress, "status": status}
    obj.update(extra)
    print("PROGRESS " + json.dumps(obj, ensure_ascii=True), flush=True)
    sys.stdout.flush()


async def stage_frames(session, settings):
    """WanGP 只认授权目录里的媒体：开一个工作区，把本地图复制进 @documents，再换成虚拟路径。"""
    res = await session.call_tool("wangp_workspace", {"action": "create", "name": "ai-studio"})
    payload = json.loads(text_of(res) or "{}")
    ctx = payload.get("agent_context")
    docs = (payload.get("folders") or {}).get("@documents")
    if not ctx or not docs:
        return None, {}
    staged = {}
    for key in ("image_start", "image_end"):
        src = settings.get(key)
        if not src or not os.path.isfile(src):
            continue
        ext = os.path.splitext(src)[1] or ".png"
        name = "ref_%s_%s%s" % (key.replace("image_", ""), int(time.time() * 1000), ext)
        shutil.copy2(src, os.path.join(docs, name))
        staged[key] = "@documents/" + name
    refs = settings.get("image_refs") or []
    if refs:
        out = []
        for i, src in enumerate(refs):
            if not src or not os.path.isfile(src):
                continue
            ext = os.path.splitext(src)[1] or ".png"
            name = "ref_img_%s_%d%s" % (int(time.time() * 1000), i, ext)
            shutil.copy2(src, os.path.join(docs, name))
            out.append("@documents/" + name)
        if out:
            staged["image_refs"] = out
    return ctx, staged


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--resolution", default="640x384")
    ap.add_argument("--seconds", type=float, default=5)
    ap.add_argument("--seed", type=int, default=-1)
    ap.add_argument("--image-start", default="", help="Optional first frame image path")
    ap.add_argument("--image-end", default="", help="Optional last frame image path")
    ap.add_argument("--image-refs", default="", help="Optional reference images, '|' separated")
    ap.add_argument("--timeout", type=float, default=1200)
    ap.add_argument("--steps-profile", default="", help="Optional accelerator profile setting id")
    args = ap.parse_args()

    from mcp import ClientSession
    from mcp.client.streamable_http import streamablehttp_client

    # H3 视频按帧数出片（video_length），duration_seconds 只有音频模型认；
    # 帧数必须落在 5 + 17n 上，否则模型内部会自己取整，所以这里先对齐好再把真实秒数写回。
    video_length = normalize_frames(args.seconds)
    settings = {
        "template": "gen_video",
        "model_type": MODEL_TYPE,
        "prompt": args.prompt,
        "resolution": args.resolution,
        "duration_seconds": args.seconds,
        "video_length": video_length,
        "seed": args.seed,
    }
    # H3 默认文本编码器是 26 GB 的 Qwen3-VL-32B，8 GB 显存机型加载时就撞 Windows 提交上限报错。
    # 用 5 GB 的蒸馏 4B 编码器；WANGP_H3_CONFIG=default 可恢复模型默认配置。
    h3_config = os.environ.get("WANGP_H3_CONFIG", "distilled_4b")
    if h3_config and h3_config != "default":
        settings["config"] = h3_config

    if args.image_start and os.path.isfile(args.image_start):
        settings["image_start"] = args.image_start.replace("\\", "/")
    if args.image_end and os.path.isfile(args.image_end):
        settings["image_end"] = args.image_end.replace("\\", "/")
    note = None
    refs = [p for p in (args.image_refs or "").split("|") if p and os.path.isfile(p)]
    if refs:
        # image_refs 只有 Ref2VA 架构消费；FL2VA 会忽略，直接说清楚别让它静默失效
        if "ref2va" in MODEL_TYPE:
            settings["image_refs"] = [p.replace("\\", "/") for p in refs]
            settings["video_prompt_type"] = "KI"
        else:
            note = "当前视频模型是 FL2VA，不吃参考图（需要 Ref2VA 权重），已忽略 %d 张" % len(refs)
    if args.steps_profile:
        settings["accelerator_profile"] = args.steps_profile

    try:
        async with streamablehttp_client(MCP_URL, timeout=60, sse_read_timeout=3600) as (r, w, _):
            async with ClientSession(r, w) as session:
                await session.initialize()
                agent_context = None
                if settings.get("image_start") or settings.get("image_end") or settings.get("image_refs"):
                    agent_context, staged = await stage_frames(session, settings)
                    settings.update(staged)
                params = {"settings": settings, "wait": False}
                if agent_context:
                    params["agent_context"] = agent_context
                result = await session.call_tool("wangp_generate", params)
                raw_text = text_of(result)
                payload = None
                try:
                    payload = json.loads(raw_text)
                except Exception:
                    payload = {"text": raw_text}
                if getattr(result, "isError", False):
                    print(json.dumps({"ok": False, "error": raw_text[:2000]}, ensure_ascii=True), flush=True)
                    return
                job_id = payload.get("job_id") if isinstance(payload, dict) else None
                if not job_id:
                    print(json.dumps({"ok": False, "error": "no job_id in submit result", "raw": payload}, ensure_ascii=True)[:4000], flush=True)
                    return

                # 先提交、再轮询：WanGP 的 progress 是 0-100 的真实阶段进度，
                # 比前端按时间瞎爬的百分比准得多。PROGRESS 行只给 ai-studio 看，
                # 最后一行仍然是原来那份 JSON，旧调用方不受影响。
                # progress=None 只报阶段：前端继续走时间兜底，直到 WanGP 给出真实百分比
                emit_progress("submitted", None, "任务已提交", job_id=job_id)
                deadline = time.monotonic() + args.timeout
                last_key = None
                poll_errors = 0
                while True:
                    if time.monotonic() > deadline:
                        print(json.dumps({"ok": False, "error": "生成超时（%.0fs）" % args.timeout}, ensure_ascii=True), flush=True)
                        return
                    try:
                        poll_args = {"action": "get_job", "arguments": {"job_id": job_id, "event_limit": 0}}
                        if agent_context:
                            poll_args["agent_context"] = agent_context
                        snap_res = await session.call_tool("wangp_session", poll_args)
                        snap = json.loads(text_of(snap_res) or "{}")
                        # WanGP 中途重启会丢掉内存任务，继续轮询只会挂到超时。
                        if (getattr(snap_res, "isError", False) or not isinstance(snap, dict)
                                or snap.get("error") or snap.get("job_id") not in (None, job_id)):
                            raise ValueError("任务快照不可用")
                        poll_errors = 0
                    except Exception:
                        poll_errors += 1
                        if poll_errors >= 8:
                            print(json.dumps({"ok": False, "error": "进度查询失败，WanGP 服务可能已重启，请重试"}, ensure_ascii=True), flush=True)
                            return
                        snap = {}
                    pg = snap.get("progress") if isinstance(snap.get("progress"), dict) else {}
                    key = (
                        pg.get("phase"), pg.get("progress"), pg.get("current_step"),
                        pg.get("total_steps"), pg.get("window_index"), pg.get("window_count"),
                        snap.get("done"),
                    )
                    if key != last_key:
                        emit_progress(
                            pg.get("phase") or ("done" if snap.get("done") else "queued"),
                            pg.get("progress"), pg.get("status") or "",
                            current_step=pg.get("current_step"),
                            total_steps=pg.get("total_steps"),
                            window_index=pg.get("window_index"),
                            window_count=pg.get("window_count"),
                            done=bool(snap.get("done")),
                        )
                        last_key = key
                    if snap.get("done"):
                        payload = snap
                        break
                    await asyncio.sleep(0.7)

                path = find_media_path(payload)
                if not path:
                    error = result_error(payload) or "no video path in result"
                    if "1455" in error or "页面文件" in error:
                        error = "页面文件不足（WinError 1455）。已启用只读权重映射，若仍出现请检查系统虚拟内存设置"
                    emit_progress("error", None, error, done=True)
                    print(json.dumps({"ok": False, "error": error, "raw": payload}, ensure_ascii=True)[:4000], flush=True)
                    return
                out = {"ok": True, "path": path.replace("\\", "/"), "frames": video_length, "seconds": round(video_length / H3_FPS, 2)}
                if note:
                    out["note"] = note
                # raw 先序列化成字符串再截断，避免把 JSON 本体截断成非法格式
                out["raw"] = json.dumps(payload, ensure_ascii=True)[:6000]
                print(json.dumps(out, ensure_ascii=True), flush=True)
    except Exception as e:
        print(json.dumps({"ok": False, "error": f"{type(e).__name__}: {e}"[:2000]}, ensure_ascii=True), flush=True)


if __name__ == "__main__":
    asyncio.run(main())
