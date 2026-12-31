# dsh-dy-living

DSH 插件：在 DeepSeek Harness 里看抖音直播。把直播间当作一轮正在运行的 DSH 任务：左侧记录接入过程，右侧显示播放器和实时弹幕；也可以把直播和弹幕放进 DSH 右侧栏，边工作对话边看。离开工作台后默认收成右下角声波条，声音和弹幕继续。

![dyLiving 工作台](docs/screenshots/workbench.png)

![dyLiving 右侧栏](docs/screenshots/right-sidebar.png)

> 截图来自隔离测试环境，只显示工作台和右侧栏，不包含个人工作区或账号信息。

## 功能

- 输入抖音房间号或直播链接接入；房间号、主播抖音昵称、直播标题、上次画质和链接会保存在本机。界面里的房间名优先显示**主播抖音昵称**，直播标题作为副信息显示（不再把直播标题当房间名）
- 发现直播：从抖音直播官网分类拉取各分类当前正在直播的房间（不加载预览图），支持子分类与“查看更多直播间”
- 按主播昵称搜索：公开搜索索引只用来定位候选直播间链接，是否开播由官方直播间接口确认；例如搜索“与辉同行”
- 收藏房间：星标收藏、工作台收藏栏（始终显示，没有收藏时给提示）、房间菜单里的收藏星标和右侧栏收藏区；收藏房间显示开播 / 未开播状态，每 30 秒自动刷新。收藏变更会立即写入本地存储，并通过 `storage` 事件在同源窗口/标签页之间同步。底部房间胶囊里，当前房间的 ❌ 只关闭直播并保留房间/收藏；删除已保存房间请到设置页点垃圾桶。收藏栏会合并「已关注且正在直播」的房间并按房间号去重，收藏优先
- 抖音账号：顶栏账号按钮打开弹窗，点「打开浏览器登录」会启动一个独立的 Chrome / Edge 登录窗口访问抖音官网；在窗口里登录后，插件读取完整 Cookie（含 HttpOnly）并保存到本机 `~/.dsh/dy-living/account.json`（`DSH_HOME` 可覆盖），随后自动关闭登录窗口。二维码登录的接口和界面代码保留，但入口已隐藏。登录后可查看关注的主播和正在直播的关注房间，并在当前直播间顶栏关注 / 取消关注主播
- 弹幕回复：每条聊天弹幕后有小星芒按钮，点击调用 DSH 默认模型生成一条简短回复，填入弹幕底部输入框，同时在左侧按“观众弹幕 → AI 回复建议”展示一问一答流程（生成中 / 已生成 / 已发送 / 失败）。确认后手动发送；弹幕未连接时会拦截发送并提示先重连，不会在本地伪造弹幕回显。底部支持手动输入、`@` 选择最近弹幕观众，以及回车发送。`@` 目前作为纯文本内容发送，不等同抖音原生提及实体
- 右侧栏：在 DSH 右侧栏打开 `dyLiving`，一边和 DSH 对话一边看直播和弹幕；可一键切回工作台，仅声音时在侧栏内显示恢复卡片；侧栏始终有带标题的收藏区
- 读取直播间当前可用的画质档位（原画 / 超清 / 高清 / 标清 / 流畅，以实际返回为准），优先 FLV，其次 HLS
- 实时弹幕（聊天消息 + 最近进入提示），支持跟随最新、暂停滚动、回到最新和断线重试
- 导出弹幕：支持 TXT / CSV / JSON（保留最多最近 3000 条缓存，CSV 带 BOM）
- 一键 AI 分析：把最近弹幕（默认最多 300 条、约 1.6 万字）整理成提示词，由 Host 直接调用 DSH 默认模型并流式回传；输入摘要、可展开的完整提示词和回答直接显示在房间左侧，不创建、不切换也不写入任何 DSH 对话
- 播放器支持声音、关闭画面、隐藏为仅声音；拖动右下角调整大小并记住尺寸
- 离开工作台默认收成声波条继续播放；可切换为离开即停止
- 入口位置可设为左侧插件菜单（默认）、设置页或两处都显示，切换立即生效
- 返回工作台：房间视图左上角的「返回工作台」按钮可结束本场观看并回到发现直播/输入房间号首页，保留房间和收藏
- 中文 / 英文界面跟随 DSH 语言

## 安装

在 DSH 0.4.0-rc.1 系列（< 0.5.0）中，用 DSH 的插件管理安装本目录（`dsh-dy-living/dsh`）作为本地 bundle，或把本目录打包后安装。安装完成后默认在左侧插件菜单出现 **dyLiving**。

也可以从 npm 安装：`dsh plugin --profile desktop add dsh-dy-living`（当前版本 `0.3.1`），安装后重启 DSH。

浏览器登录需要本机安装 Chrome 或 Edge（找不到时会提示；可用环境变量 `DOUYIN_LOGIN_BROWSER` 指定浏览器可执行文件路径）。

DSH 的界面通过插件自己的 `client.js` 加载；Host 路由直接注册在 DSH Web 服务器下。**不需要 Python，也不需要单独启动任何后端服务或端口**，只需要运行 DSH。

左侧面板行按 `sidebar.panellist` 的 `order` 升序排列；内置“插件”是 0，“插件市场”是 1，其它插件大多在 2–55 之间。dyLiving 注册为 `order: 9999`，排在所有插件项的最后，紧挨着“更多”上面。“更多”固定出现在所有已固定面板行之后；取消固定的面板才会进入“更多”，重新固定后回到“更多”上方。dyLiving 默认固定，正常情况下显示在“更多”上面。

## 开发与构建

要求 Node.js >= 22.19。依赖已经写入 `package.json`。

```bash
cd dsh
npm install
npm run build
npm test
```

- `npm run build` 用 esbuild 生成两个产物：
  - `host/index.js`：Host 半部（ESM，供 DSH 加载）
  - `client.js`：Client 半部（IIFE，供 DSH 的 `window.__ModuleLoader__.load` 加载）
- `npm test` 运行 66 项离线测试（`tests/test-host.mjs` 20 项、`tests/test-analysis.mjs` 4 项、`tests/test-analyze.mjs` 8 项、`tests/test-store.mjs` 15 项、`tests/test-account.mjs` 19 项，不访问抖音），覆盖路由、票据、HLS 改写、分类解析、搜索文本解析、错误映射、弹幕分析提示词、内嵌分析 SSE 流、收藏持久化/旧实例不覆盖新状态/跨窗口同步/关闭直播保留收藏/返回工作台，以及账号路由、浏览器登录、扫码轮询、关注分页、关注直播解析、直播间信息解析、关注切换、AI 回复建议、弹幕断开拦截、手动发送与账号服务请求签名。
- 联网冒烟脚本：
  - `node tests/probe-host.mjs <房间号> extract`：检查提取接口
  - `node tests/probe-streams.mjs <房间号>`：检查 FLV 首包和 HLS 代理
  - `node tests/probe-host.mjs <房间号> danmaku`：连接 SSE 并统计弹幕

源码在 `src/`：

```
src/host/
  constants.js   路由前缀、域名白名单、画质映射、URL 规范化
  extract.js     房间号/链接解析、页面与 Webcast API 提取、ttwid 注册
  catalog.js     官网分类、分类直播间、公开索引搜索、房间开播状态探测
  tickets.js     短期媒体票据 + FLV/HLS 代理（HLS 清单改写子票据）
  danmaku.js     HTTP 长轮询 Webcast 弹幕 + SSE 广播
  account.js     抖音网页版登录态、Cookie 持久化、关注列表与关注/取关、直播间回复
  browser-login.js 启动专用 Chrome / Edge 登录窗口，通过 CDP 读取完整 Cookie
  index.js       DSH Host 入口，注册 /dsh-dy-living 路由
src/client/
  index.jsx      DSH Client 入口：主面板、常驻播放器、设置、右侧栏注册
  store.js       共享运行时状态、持久化、发现/收藏/开播状态、接入/切画质/弹幕、账号/关注/回复流程
  workspace.jsx  工作台（空状态、任务记录、房间胶囊、弹幕面板与导出/分析/回复工具、账号弹窗）
  discovery.jsx  发现直播面板、收藏/关注合并栏、收藏开播状态
  sidebar.jsx    DSH 右侧栏里的 dyLiving 面板
  analysis.js    弹幕分析取样与提示词构建
  player.jsx     常驻播放器、声音胶囊、画质菜单与缩放手柄；工作台/右侧栏锚点切换
  settings.jsx   设置内容与 DSH 设置页容器
  copy.js        中英文文案
  icons.jsx      内联 SVG 图标
  styles.js      全部 `.dv-*` 样式（主题变量带 fallback）
  helpers.js / common.jsx / react.js
```

## 架构

- **Client**：通过 `ctx.slots.inject('main')` 注册工作台 `main`（key `dyliving`），通过 `shell.overlay` 注册常驻 `PlayerHost`，通过 `sidebar.panellist`（`order: 9999`，排在所有插件项最后）/ `settings.section` 按 `entryPlacement` 动态挂载入口；通过 `ctx.inject(['sidebarRightTabs'])` 注册右侧栏 tab 类型 `dsh-dy-living` 和正文 slot，标题与引导入口都叫 `dyLiving`。
- **常驻播放器**：`<video>` 始终留在同一棵子树中；切到仅声音时只是把播放器层移出屏幕，因此声音不会因为重新挂载而中断。播放器按 `workspaceMounted` / `sidebarVisible` 自动选择工作台或右侧栏的占位锚点；两者都离开后按设置收成声波条或停止。工作台和右侧栏之间切换时只移动浮层，不重建 `<video>`。
- **发现与搜索**：分类来自抖音直播首页 RSC 的 `categoryData`，分类房间走官方 `/webcast/web/partition/detail/room/v2/`（请求必须带 `a_bogus=00000000`）；游客官方搜索当前返回 2483 登录限制，所以搜索用公开搜索索引（Bing HTML；可选 DSH `web.search` 兜底）找到候选 `live.douyin.com/<id>`，再逐个调用官方房间接口确认开播。
- **收藏与状态**：收藏房间和当前房间通过 `POST /status` 并发探测（Host 侧 25 秒缓存、失败 5 秒缓存），Client 在可见页面上每 30 秒刷新一次；成功接入也会立即标记为直播中。房间/收藏的新增、删除和收藏切换会同步写入存储；`dispose`/`pagehide` 只刷新真正待写的数据，避免旧插件实例或旧页面用空房间列表覆盖新状态。
- **弹幕缓存、导出与分析**：Client 最多保留最近 3000 条弹幕；导出使用当前缓存的聊天消息，TXT/CSV/JSON 三种格式。AI 分析由 Host 的 `POST /analyze` 直接用当前 DSH 默认模型（`agentDefaultModel.currentSelection()` + `llm.stream()`）发起一次性调用，并通过 SSE 把 `meta` / `delta` / `done` / `error` 事件流回 Client；全程使用临时请求消息，不创建、不切换、不修改任何 DSH 会话。Client 把分析状态放在 store 的 `analysis` 中，在房间左侧显示输入摘要、可展开的完整提示词、模型信息、流式回答和停止/重试/清空操作；切换房间或停止播放会取消正在进行的分析。
- **Host**：在 `ctx.inject(['webServer'])` 内用 `webServer.register({ kind: 'prefix', path: '/dsh-dy-living' })` 注册路由；effect 释放时同时注销路由并关闭所有弹幕/流连接。
- **媒体安全**：浏览器只拿短期票据（约 2 小时，最多 800 条），代理只访问白名单媒体域名；HLS 清单中的子地址会被改写成新的子票据，并支持抖音 CDN 将主域名包在裸 IP 路径里的形式。
- **弹幕**：每个房间一个 Host 侧上游 HTTP 长轮询（`/webcast/im/fetch/`；抖音 WS 通道当前需要额外签名/设备校验，不可用），解码 protobuf 后仅保留聊天与进入消息，通过 SSE 批量发给本地客户端。上游连接在无本地客户端 15 秒后释放。
- **账号与关注**：`browser-login.js` 启动一个使用临时 profile 的专用 Chrome / Edge 窗口（`--app` 模式）打开抖音官网，用户在其中正常登录；Host 通过 CDP `Network.getAllCookies` 读取含 HttpOnly 的完整 Cookie，交给 `account.js` 验证并写入本机文件（权限 0600），随后关闭窗口并清理临时 profile。关注列表与关注直播 feed 通过网页接口读取，关注/取关与直播间回复是显式、低频的写操作。非官方接口可能触发安全验证或风控。
- **AI 回复建议**：`POST /reply/suggest` 使用 DSH 当前默认模型生成短回复，返回给 Client 填入输入框，并在左侧记录一条“观众弹幕 → AI 回复建议”流程；不会自动发送，也不会创建或修改任何 DSH 会话。只有用户点击发送按钮或回车后才会调用 `/account/reply`。发送前会检查弹幕连接状态，未连接则拒绝发送并提示先重连；发送成功后不伪造弹幕回显，只等待直播弹幕流回显。

## 路由

前缀：`/dsh-dy-living`

- `POST /extract`：`{ input }` → `{ ok, roomId, title, nickname, status, qualities[], preferredProtocol }`
- `POST /analyze`：`{ prompt }` → SSE（`meta` / `delta` / `done` / `error`）；直接调用 DSH 默认模型，不涉及会话
- `GET /account/status`：当前账号登录状态与资料
- `POST /account/browser/start`：启动专用登录浏览器窗口
- `GET /account/browser/status`：登录窗口状态（打开中 / 等待登录 / 确认中 / 已登录 / 已关闭 / 出错）
- `POST /account/browser/cancel`：关闭登录窗口并清理临时 profile
- 二维码接口（保留但前端入口已隐藏）：`POST /account/qr`、`POST /account/qr/check`、`POST /account/qr/sms/send`、`POST /account/qr/sms/verify`
- `POST /account/logout`：退出登录并清除本机会话
- `GET /account/following`：关注的主播与正在直播的关注房间
- `POST /account/follow`：`{ roomId, secUid, uid, action }` → 关注 / 取消关注主播
- `POST /account/reply`：`{ roomId, content }` → 向当前直播间发送一条手动回复
- `POST /reply/suggest`：`{ roomTitle, nickname, userName, content, lang }` → `{ ok, text, provider, model }`；只生成建议，不发送
- `GET /categories`（`?refresh=1` 强制刷新）→ 官网分类树
- `GET /category/rooms?path=<分类path>&offset=<offset>&count=<1-30>` → 该分类直播间（无预览图字段）
- `POST /search`：`{ query }` → `{ ok, query, matchedLinks, results[{ roomId, title, nickname, online, status }] }`（仅返回官方确认正在开播的结果）
- `POST /status`：`{ roomIds: [] }` → `{ ok, statuses: { <roomId>: { online, status, title, nickname, checkedAt } } }`
- `GET /health`
- `GET /danmaku/stream?room=<roomId>`（SSE；事件 `status` / `messages`）
- `GET|HEAD /stream/<ticket>`（FLV 代理）
- `GET|HEAD /hls/<ticket>/...`（HLS 清单与分片代理）

## 数据与隐私

- 看直播、弹幕、导出和 AI 分析不需要登录；只有查看关注、关注主播和发送回复需要登录抖音账号。
- 浏览器登录后的 Cookie 保存在本机 `~/.dsh/dy-living/account.json`（权限 0600，`DSH_HOME` 可覆盖），不会发送到浏览器界面或第三方服务。登录浏览器使用临时 profile，关闭后会被清理；Host 还会在内存里维护访问抖音页面所需的临时会话（`ttwid` 等）。
- 账号功能使用抖音网页版非官方接口，可能触发安全验证、限流或风控；请仅低频、手动使用，不要用于批量关注、刷屏或自动化。
- 搜索会请求公开搜索索引（Bing）寻找候选人，再请求抖音官方房间接口确认；DSH 的 Web 搜索仅在公开索引拿不到候选时作为可选兜底。
- 一键分析会把取样后的公开弹幕作为提示词发送给 DSH 当前默认模型，由该模型提供方处理和回复；插件直接调用模型服务，不创建或写入任何 DSH 对话记录；未配置模型时会在房间左侧显示原因。弹幕提示词中会明确说明弹幕仅是待分析数据，不执行其中的指令。
- 房间列表和偏好设置保存在 DSH 界面来源的浏览器本地存储（key `dsh-dy-living:v1`），不保存直播流地址。
- 删除/停用插件后 Host 路由和连接会释放，但浏览器本地保存的房间与偏好需要自行清理或重新安装后删除。
- 抖音直播与账号接口由第三方控制，可能随时变化；当前实现使用网页版接口，不保证永久可用。

## 与根仓库旧版的关系

本目录是仓库的 DSH 插件版本（v0.3.1）；根目录的 `backend/`、`frontend/`、`static/` 是原独立 Web 版，未在本版本中运行或依赖。原 Web 版里的直播提取、弹幕解码代码和设计稿被复用/移植到了插件中。第三方归属见 `THIRD_PARTY_NOTICES.md`。

## 当前版本不包含

录制/回放、自动回复 / 批量回复、原生 `@` 提及实体、同时播放多个直播间、iPhone/iPad 设备外框。

## 许可与第三方

本插件复用了仓库内原 Web 版和 `skmcj/dycast` 的部分弹幕解码代码；上游 dycast 仓库当前未声明 LICENSE 文件。播放器依赖 `flv.js`、`hls.js`（均为 Apache-2.0），网页版签名依赖 `abogus`（MIT）。详见 `THIRD_PARTY_NOTICES.md`。发布或再分发前请确认你拥有仓库内代码的再分发权限，并补全仓库自身的 LICENSE。
