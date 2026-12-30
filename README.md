# dyLiving

抖音直播播放器，仓库包含两个版本：

| 版本 | 目录 | 形态 |
| --- | --- | --- |
| 原前后端 Web 版（v1.0） | `backend/`、`frontend/`、`static/` | Vue 3 + Vite 前端，Flask 后端；独立运行，适配桌面和移动端 |
| DSH 插件版（v0.3.1） | `dsh/` | 安装在 DeepSeek Harness（DSH）中；Host 随插件运行，无需 Python、Flask 或额外端口 |

> 原 Web 版的 `backend/`、`frontend/`、`static/` 代码未改动；DSH 插件是新增的独立目录。

## 原前后端 Web 版

**功能**

- 直播流提取：FLV / HLS，原画 / 超清 / 高清 / 标清 / 流畅
- 实时弹幕：聊天消息 + 进入提示
- iPhone / iPad 设备模拟，响应式布局，移动端播放列表抽屉
- 播放控制：静音、弹幕开关、全屏；多房间播放列表
- Flask 后端流代理，限制代理域名白名单

| iPhone 预览 | iPad 预览 |
| :---: | :---: |
| ![iPhone](static/1.png) | ![iPad](static/2.png) |
| ![iPhone](static/3.png) | ![iPad](static/4.png) |

**运行**（Python 3.8+，Node.js 16+）

```bash
cd backend && pip install -r requirements.txt && python app.py   # http://localhost:5000
cd frontend && npm install && npm run dev                        # http://localhost:3000
```

生产构建：`cd frontend && npm run build`，产物在 `frontend/dist`。

## DSH 插件版

把直播间做成一轮 DSH 任务：左侧记录接入过程和内嵌分析，右侧是播放器和实时弹幕；也可以放进 DSH 右侧栏，边工作边看。

| 工作台 | 右侧栏 | 房间内嵌 AI 分析 |
| :---: | :---: | :---: |
| ![工作台](dsh/docs/screenshots/workbench.png) | ![右侧栏](dsh/docs/screenshots/right-sidebar.png) | ![内嵌 AI 分析](dsh/docs/screenshots/inline-analysis.png) |

**功能**

- 官网分类发现（不加载封面，支持翻页）与按主播昵称搜索；收藏房间、开播状态自动刷新
- 抖音账号：浏览器登录（专用 Chrome / Edge 窗口，自动保存含 HttpOnly 的完整 Cookie）、关注主播与关注直播列表；收藏与关注直播合并去重
- 多画质播放（原画 / 超清 / 高清 / 标清 / 流畅，优先 FLV）；静音、关画面、仅声音、拖拽大小
- 实时弹幕：跟随最新 / 暂停 / 重连；TXT / CSV / JSON 导出（最近 3000 条）
- 一键 AI 分析：取最近最多 300 条弹幕，直接调用 DSH 默认模型，输入与分析结果流式显示在房间左侧，不创建、不切换任何会话（需先配置默认模型）
- 弹幕回复：每条弹幕后的 AI 按钮生成建议并填入底部输入框，同时在左侧按“观众弹幕 → AI 回复建议”展示一问一答流程；确认后手动发送，弹幕未连接时会拦截并提示先重连；支持 `@` 最近弹幕观众（纯文本）
- 右侧栏观看；房间胶囊 ❌ 关闭直播但保留收藏；左上角「返回工作台」回发现首页
- 中英文跟随 DSH，支持亮 / 暗主题

**安装**：要求 DSH `0.4.0-rc.1` 系列（`< 0.5.0`）。用 DSH 插件管理把 `dsh/` 作为本地 bundle 安装（或打包后安装），重启 DSH；入口在左侧插件菜单 `dyLiving`。房间和设置只保存在本地浏览器存储，不保存直播流地址。

**开发与验证**（Node.js >= 22.19）

```bash
cd dsh
npm install
npm run build
npm test        # 66 项离线测试
```

详细说明：[dsh/README.md](dsh/README.md) · [DETAIL.md](dsh/docs/DETAIL.md)（[English](dsh/docs/DETAIL.en.md)）

## 目录结构

```
backend/ + frontend/ + static/   原前后端 Web 版
dsh/                             DSH 插件版（v0.3.1）
```

## 说明

- 截图中的直播间为公开直播间；DSH 插件截图来自隔离测试环境，不含个人工作区或账号信息，内嵌分析截图为本地 mock 模型回答。
- 支持手动回复单条弹幕；不做录制 / 回放、自动/批量回复、原生 `@` 提及、多房间同时播放；iPhone / iPad 设备外框仅原 Web 版支持。
- 账号功能使用抖音网页版非官方接口，登录 Cookie 只保存在本机；可能触发安全验证或风控，请低频、手动使用。
- 直播接口、签名和 CDN 由第三方控制，可能变化；项目仅供学习交流，禁止非法滥用。
- 第三方许可见 [dsh/THIRD_PARTY_NOTICES.md](dsh/THIRD_PARTY_NOTICES.md)。
