# AI Studio

本地 AI 生图 / 生视频桌面工作台。把 ComfyUI 与 WanGP 两套异构的本地推理服务，统一成一套画布式桌面体验：无限画布、节点连线、生成队列、实时进度、系统监控。

本项目是**编排层**，不包含模型权重。图片由 ComfyUI + Z-Image-Turbo 生成，视频由 WanGP + MiniMax H3 生成，均由用户自行部署。

## 功能

- 无限画布：平移缩放、拖框多选、节点连线、撤销重做、生成队列、视野记忆
- 图片生成：文生图 / 图生图，5 种比例 × 5 档清晰度，多参考图，版本切换
- 视频生成：文生视频 / 首尾帧，进度实时回传，空闲自动释放显存
- AI 提示词优化：接入 DeepSeek，把中文描述改写成专业提示词
- 实时监控：CPU / GPU / 显存 / 内存 / 温度 / 网络折线

## 界面约束

全软件禁止补充说明类文字（提示小字、说明性 placeholder、解释文案）。控件靠图标、布局、颜色、交互自解释；若去掉文字后难以理解，改设计而非加文字。

## 技术栈

Electron 34 · Next.js 15 (App Router) · React 19 · 原生 SVG 画布 · Node Route Handlers · Python 桥接。

## 快速开始

### 前置要求

- Windows 11 + NVIDIA 显卡（实测 RTX 5060 Laptop 8GB，sm_120）
- Node.js 20+（Electron 内置亦可）
- 图片功能：本地部署 ComfyUI（含 Z-Image-Turbo 模型）
- 视频功能（可选）：本地部署 WanGP（含 MiniMax H3 模型）

### 安装

```bash
npm install
cp data/config.example.json data/config.json
# 编辑 data/config.json，填入你的 DeepSeek API Key
```

### 配置

`data/config.json`（已加入 .gitignore，不会进仓库）：

| 字段 | 说明 |
|---|---|
| `baseUrl` | DeepSeek API 地址 |
| `apiKey` | DeepSeek API Key |
| `model` | 模型名，如 `deepseek-chat` |
| `comfyUrl` | ComfyUI 地址，默认 `http://127.0.0.1:8188` |
| `outputDir` | 生成产物输出目录 |

外部引擎目录可用环境变量覆盖：

| 环境变量 | 说明 | 默认 |
|---|---|---|
| `WANGP_DIR` | WanGP 安装目录 | `../WanGP` |
| `COMFY_DIR` | ComfyUI Portable 目录 | `../ComfyUI_windows_portable` |
| `WANGP_PYTHON` | WanGP 的 python.exe | `WANGP_DIR/env_venv/Scripts/python.exe` |
| `H3_BRIDGE` | 视频桥接脚本路径 | `bridge/h3_mcp_bridge.py` |
| `WANGP_MCP_URL` | WanGP MCP 服务地址 | `http://127.0.0.1:8000/mcp` |

### 启动

双击「启动 AI Studio.vbs」，或：

```bash
npm run build
npm run electron
```

启动器会自动拉起 Next 服务（固定 3210 端口）与 ComfyUI；服务崩溃自愈，复用已有实例。

## 目录结构

```
app/
  canvas.js              画布引擎：节点 / 连线 / 撤销 / 队列 / 进度
  page.js                三栏布局 / 任务 / 聊天 / 设置 / 监控
  api/                   Route Handlers：生图 / 视频 / 进度 / 配置 / 统计
lib/
  config.js              配置读写
  stats.js               系统指标采样（CPU/GPU/显存/内存/温度/网络）
  videoProgress.js       视频进度按 cid 广播
bridge/
  h3_mcp_bridge.py       WanGP MCP 桥接（自研适配层）
electron.cjs             主进程：进程编排 / 端口守卫 / IPC / 自愈
preload.cjs              contextBridge 隔离桥
```

## 第三方依赖与许可

- 本项目代码：MIT
- Electron / Next.js / React：MIT
- ComfyUI：GPL-3.0（用户自行部署，不随本项目分发）
- Z-Image-Turbo / Qwen：Apache-2.0（模型权重不随本项目分发）
- WanGP：Community License 2.0（用户自行部署，不随本项目分发；本项目仅提供 HTTP/MCP 适配脚本）

本项目不含任何模型权重或外部引擎本体，仅包含调用它们的编排代码。请遵守各上游组件的许可。

## 已知边界

- Windows-only：进程管理用了 taskkill / rundll32 / netstat，路径按 Windows 约定解析
- 视频 15 秒上限：H3 FL2VA 单窗口最多 362 帧，更长需多窗口续写
- 8GB 显存下图片长边上限 2048；视频与图片同时占显存需降档

排障见 [TROUBLESHOOTING.md](TROUBLESHOOTING.md)。
