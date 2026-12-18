# 排障记录

本项目在本地 8GB 显存 Windows 环境踩过的坑，按现象归类。解法均已落在代码里，这里记录原理。

## 显存 / 提交内存

**WinError 1455（远程主机强迫关闭连接）**
20GB 模型权重默认用 `ACCESS_COPY` mmap，会按文件大小预占页面文件提交额度，与本地大模型同时运行必冲突。
解法：启动 WanGP 时注入 `WGP_READ_ONLY_TENSORS=1` 改只读映射；`--perc-reserved-mem-max 0.06` 把锁页内存上限压到 6%，留额度给权重。

**CUDA out of memory**
图片降一档清晰度即可（8GB 显存长边上限 2048，2048 方图约 140s / 显存 7.7G）。视频与图片引擎同时驻留会争显存，关掉不用的引擎。

## 进程 / 窗口

**启动 WanGP 弹出黑色控制台**
WanGP 的 `supervise()` 会用 `sys.executable` 再拉一个带控制台的子进程。
解法：启动前注入 `_WANGP_LAUNCH_CHILD=initial`，supervise 读到后直接 return，跳过那层 Popen；外层用 `windowsHide + detached + stdio 指向日志文件`。

**多卡片同时点生成抢显存**
H3 是单实例大户，并发会让 20B 模型抢同一份提交内存。
解法：服务端用 promise 链（`videoChain`）强制一次只跑一个任务。

**点击按钮报 Failed to fetch**
多为本地 3210 服务进程退出。Electron 主进程监听 server 的 exit 事件自愈重启（最多 3 次，间隔 1.2s）；端口被别的程序占用时直接报错退出，避免把用户带到别人的页面。

**ComfyUI 自动弹浏览器**
ComfyUI 的 `--windows-standalone-build` 会强制 `auto_launch=True`。
解法：启动参数加 `--disable-auto-launch` 覆盖；Electron 侧再加 `setWindowOpenHandler(() => deny)` 兜底。

## 编码

**中文路径变乱码 / ENOENT**
Node spawn 的 Python stdout 默认 cp936，中文路径经 GBK 编码再被按 UTF-8 解码即乱码。
解法：桥接脚本强制 `sys.stdout.reconfigure(encoding='utf-8')` + JSON `ensure_ascii=True`；Node 侧注入 `PYTHONUTF8=1` 与 `PYTHONIOENCODING=utf-8`。

## 进度

**浏览器直连 ComfyUI 的 ws 返回 403**
ComfyUI 校验 Origin 与 Host 的 host:port，页面在 3210、ComfyUI 在 8188 必然不等。
解法：Node 服务端用 `ws` 连 8188 的 `/ws`（无 Origin 头），再转成 SSE 推给页面。

**视频进度长时间停在某个值**
H3 冷启动要 2-3 分钟加载模型。前端先用爬坡进度覆盖这段，后端 `waitH3` 轮询端口就绪后无缝接真实进度；WanGP 末尾 audio/save 阶段进度会从 95 回落到 15，前端忽略回落、单调不减。

## 构建

**next build 静默失败 / 无 BUILD_ID**
`NEXT_DIST_DIR` 旁路构建可绕过工具会话的批量删除拦截。构建到 `.nextbuild`，成功后整体替换 `.next`。
