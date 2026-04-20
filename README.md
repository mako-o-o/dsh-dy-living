# 抖音直播播放器

一个复刻抖音直播的播放小工具，支持实时弹幕显示、多画质选择、响应式设计，适配桌面端和移动端访问。
90%功能由Trae CN完成，流地址代理403、signature生成等功能手动完成。

## 功能预览

![功能预览](static/1.png)
![功能预览](static/2.png)
![功能预览](static/3.png)
![功能预览](static/4.png)

## 功能特性

### 核心功能

- 🎬 **直播流提取** - 自动提取抖音直播间的多种画质流地址（FLV/HLS）
- 📱 **设备模拟** - 支持iPhone和iPad两种设备模式预览
- 💬 **实时弹幕** - 实时显示直播间弹幕消息和用户进入提示
- 🎚️ **画质选择** - 支持原画、超清、高清、标清、流畅等多种画质
- 🔊 **播放控制** - 静音/取消静音、弹幕开关、全屏播放

### 界面特性

- 📐 **响应式设计** - 完美适配桌面端、平板、手机等多种设备
- 🌙 **深色主题** - 采用现代化的深色UI设计
- 🎨 **流畅动画** - 精致的过渡动画和交互效果
- 📋 **播放列表** - 支持添加多个直播间，方便切换

### 技术特性

- ⚡ **流代理** - 后端代理直播流，绕过CDN限制
- 🔒 **安全防护** - 限制代理域名，防止滥用
- 🔄 **自动重连** - 支持直播流断线重连
- 📡 **WebSocket** - 实时弹幕推送

## 技术栈

### 前端

- **Vue 3** - 渐进式JavaScript框架
- **Vite** - 下一代前端构建工具
- **HLS.js** - HLS流播放支持
- **FLV.js** - FLV流播放支持
- **Axios** - HTTP客户端

### 后端

- **Flask** - Python Web框架
- **Flask-CORS** - 跨域支持
- **Flask-Sock** - WebSocket支持

## 项目结构

```
test_3/
├── backend/                 # 后端服务
│   ├── app.py             # Flask应用主文件
│   ├── extractor.py        # 直播流提取器
│   └── requirements.txt    # Python依赖
├── frontend/              # 前端应用
│   ├── src/
│   │   ├── components/    # Vue组件
│   │   │   ├── DanmakuPanel.vue    # 弹幕面板
│   │   │   ├── DevicePlayer.vue     # 设备播放器
│   │   │   └── PlayList.vue        # 播放列表
│   │   ├── dycast/        # 弹幕SDK
│   │   ├── App.vue         # 主应用组件
│   │   ├── main.js         # 应用入口
│   │   ├── api.js          # API接口
│   │   └── style.css       # 全局样式
│   ├── public/            # 静态资源
│   ├── index.html         # HTML模板
│   ├── package.json       # Node依赖
│   └── vite.config.js    # Vite配置
└── README.md            # 项目说明
```

## 快速开始

### 环境要求

- Python 3.8+
- Node.js 16+
- npm 或 yarn

### 安装步骤

#### 1. 克隆项目

```bash
git clone <https://github.com/mako-o-o/dyLiving.git>
cd dyLiving
```

#### 2. 安装后端依赖

```bash
cd backend
pip install -r requirements.txt
```

#### 3. 安装前端依赖

```bash
cd frontend
npm install
```

### 运行项目

#### 启动后端服务

```bash
cd backend
python app.py
```

后端服务将运行在 `http://localhost:5000`

#### 启动前端开发服务器

```bash
cd frontend
npm run dev
```

前端开发服务器将运行在 `http://localhost:3000`（或自动分配的端口）

### 生产构建

#### 构建前端

```bash
cd frontend
npm run build
```

构建产物将输出到 `frontend/dist` 目录

#### 预览生产构建

```bash
cd frontend
npm run preview
```

## 使用说明

### 添加直播间

1. 在左侧播放列表输入框中输入：
   - 抖音直播间链接（如：`https://live.douyin.com/123456789`）
   - 或直接输入房间号（如：`123456789`）
2. 点击添加按钮
3. 系统会自动提取所有可用的直播流地址

### 播放直播

1. 在播放列表中点击某个直播项
2. 选择设备模式（iPhone/iPad）
3. 点击播放按钮开始播放
4. 弹幕会自动连接并显示

### 播放控制

- **静音/取消静音** - 点击左侧喇叭图标
- **弹幕开关** - 点击中间消息图标（默认开启）
- **全屏播放** - 点击右侧全屏图标

### 移动端使用

- 在小屏幕设备上，点击左上角菜单按钮打开播放列表
- 侧边栏会以抽屉形式滑出
- 点击遮罩层可关闭侧边栏

## API接口

### 提取直播流

```
POST /api/extract
Content-Type: application/json

{
  "url": "https://live.douyin.com/123456789"
}

Response:
{
  "success": true,
  "title": "直播间标题",
  "flv": [
    {"quality": "原画 (OR4)", "url": "..."},
    {"quality": "超清 (UHD)", "url": "..."}
  ],
  "hls": [
    {"quality": "原画 (OR4)", "url": "..."}
  ]
}
```

### 代理直播流

```
GET /api/proxy?url=<encoded_stream_url>
```

用于代理直播流，携带正确的请求头绕过CDN限制。


## 开发说明

### 前端开发

- 使用 `npm run dev` 启动开发服务器
- 支持热模块替换（HMR）
- 代码修改后自动刷新

### 后端开发

- 使用 `python app.py` 启动开发服务器
- 开启debug模式，自动重载
- 日志输出到控制台

### 代码规范

- 前端使用Vue 3 Composition API
- 后端使用Python类型提示
- 遵循PEP 8代码规范

## 响应式断点

| 断点     | 设备类型     | 主要调整              |
| ------ | -------- | ----------------- |
| 1024px | 平板/小屏笔记本 | 侧边栏变为抽屉式，播放器使用宽高比 |
| 768px  | 大屏手机     | 缩小间距、字体、控件尺寸      |
| 480px  | 小屏手机     | 垂直布局、完全自适应宽度      |

## 注意事项

### 使用限制

- 仅支持抖音直播间
- 需要直播间正在直播
- 部分直播间可能有地区限制

### 性能优化

- 弹幕消息限制在50条以内
- 进入消息限制在1条以内
- 自动清理旧消息

### 安全说明

- 后端代理限制域名白名单
- 不允许作为通用代理使用
- 建议在内网环境部署

## 常见问题

### Q: 提示"未提取到直播流地址"？

A: 可能原因：

- 直播间不存在
- 主播未开播
- 链接格式错误

### Q: 视频无法播放？

A: 可能原因：

- 直播已结束
- 网络连接问题
- 浏览器不支持该流格式

### Q: 弹幕不显示？

A: 检查：

- 弹幕开关是否开启
- 直播间是否支持弹幕
- 网络连接是否正常

### Q: 移动端如何访问？

A: 项目已完全响应式，可直接在手机浏览器中访问，会自动适配布局。

## 更新日志

### v1.0.0

- ✨ 初始版本发布
- ✨ 支持直播流提取
- ✨ 支持实时弹幕
- ✨ 支持多种设备模拟
- ✨ 响应式设计适配
- ✨ 弹幕开关功能

## 免责声明

- 本项目仅用于学习交流使用，禁止一切非法滥用，否则后果自负
- logo由AI生成，如有侵权问题，请及时联系删除

## 致谢

- 抖音直播流提取参考 [douyin\_live\_stream](https://github.com/runi898/douyin_live_stream) 项目
- 抖音弹幕提取参考 [dycast](https://github.com/skmcj/dycast) 项目
- 感谢所有开源贡献者

## 联系方式

如有问题或建议，欢迎提交Issue。
