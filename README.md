# NAI 绘图工作台（nai-studio）

一个跑在自己电脑上的 NovelAI 风格绘图前端：**一份 HTML + 一个 Node 服务**，没有构建步骤、没有前端框架、**零运行时依赖**。

填好提示词，点一下「生成图片」，图片就出来了。

```bash
node nai-studio.cjs
# → NAI 绘图工作台：http://127.0.0.1:8765 · 并发上限 40
```

然后打开 <http://127.0.0.1:8765>，在「设置」里填入你的中转站密钥即可开始使用。

---

## 特点

| | |
| --- | --- |
| **零依赖** | 只用 Node 内置模块，`npm install` 都不需要。Node 18+ 即可运行 |
| **零构建** | 前端是单个 HTML 文件，改完刷新浏览器就生效 |
| **配置驱动** | 模型能力写在 `nai-models.config.cjs`，前端每次打开都从 `/models` 拉取并动态渲染控件 |
| **密钥不上传** | 中转站密钥只存在你自己的浏览器 localStorage 里，服务端不落盘、不写进配置文件 |
| **自带护栏** | 服务端按模型能力白名单校验参数，越界请求直接拦下，不会浪费上游点数 |
| **本地优先** | 生成历史存在浏览器 IndexedDB，服务端不存图 |

---

## 功能

- **多模型选择**：V5 Full / V5 Curated / V4.5 Full / V5 Full Inpainting（局部重绘）
- **参数调节**：步数、采样器、尺寸（含自定义宽高）
- **参考图（img2img）**：上传参考图做图生图，支持 PNG / JPEG
- **局部重绘**：原图 + 黑白蒙版，只重画蒙版区域
- **负面提示词**：支持时开放，不支持的模型自动禁用
- **词条库**：内置中英文词条（光影 / 构图 / 场景 / 媒介）与画师标签，点选即插入提示词；可保存「默认画师串」
- **本地历史**：浏览器内保存生成记录，可翻页加载与原图预览
- **链接预设**：`?token=xxx&model=nai-diffusion-5-curated` 一键带入密钥与模型，解析后自动从地址栏移除

---

## 快速开始

### 环境要求

- **Node.js 18 或更高**（用到全局 `fetch`、`Readable.fromWeb`、`Object.hasOwn`）
- 一个兼容 OpenAI `POST /v1/images/generations` 接口的**上游中转站**

### 运行

```bash
git clone <your-repo-url>
cd nai-studio
node nai-studio.cjs
```

打开 <http://127.0.0.1:8765> → 「设置」→ 填入中转站密钥 → 保存 → 选模型 → 写提示词 → 生成。

### 用 PM2 常驻托管

```bash
cp deploy/pm2.linux.example.js pm2.linux.config.js
# 编辑 pm2.linux.config.js，把 NAI_UPSTREAM 换成你的上游地址
pm2 start pm2.linux.config.js
pm2 save && pm2 startup systemd
```

Windows 请看 [`deploy/pm2.win.example.js`](deploy/pm2.win.example.js)。完整步骤见 **[DEPLOY.md](DEPLOY.md)**。

> `pm2.*.config.js` 已被 `.gitignore` 排除，仓库里只保留脱敏示例。

---

## 配置

全部通过环境变量传入，**不要**改源码默认值：

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `NAI_PORT` | `8765` | 服务端口 |
| `NAI_BIND` | `127.0.0.1` | 监听地址（局域网访问改 `0.0.0.0`） |
| `NAI_UPSTREAM` | `http://127.0.0.1:8000` | 上游中转站地址 |
| `NAI_MAX_CONCURRENT` | `40` | 并发上限（进程内计数） |
| `NAI_ACCESS_TOKEN` | 空 | 页面访问口令，空 = 免口令 |
| `NAI_RELAY_KEY` | 空 | 服务端固定出站密钥（可选） |
| `NAI_ALLOWED_HOSTS` | 空 | 额外允许的 Host，逗号分隔 |
| `NAI_ALLOWED_ORIGINS` | 空 | 额外允许的跨域来源，逗号分隔 |

模板见 [.env.example](.env.example)。

---

## 项目结构

```
nai-studio/
├── NAI本地绘图.html              # 前端单页：控件渲染、提交、历史记录
├── nai-studio.cjs                # HTTP 服务：静态页、/models、/generate、参数校验、转发上游
├── nai-models.config.cjs         # 模型能力的唯一来源（尺寸 / 步数 / 采样器 / 参考图 / 蒙版 / 负面词）
├── deploy/
│   ├── pm2.linux.example.js      # PM2 配置示例（脱敏，Linux）
│   └── pm2.win.example.js        # PM2 配置示例（脱敏，Windows）
├── DEPLOY.md                     # 部署、排障、安全要点
├── .env.example                  # 环境变量模板
└── package.json
```

### 请求链路

```text
浏览器
  ├─ GET  /            → 返回 NAI本地绘图.html
  ├─ GET  /models      → 返回 JSON：{模型id: {label, sizes, steps, samplers, ...}}
  └─ POST /generate    → 校验参数 → 转发上游 {NAI_UPSTREAM}/v1/images/generations
                             → 原样把上游响应（B64 JSON）流回浏览器
```

---

## 扩展模型

模型能力全部集中在 `nai-models.config.cjs`，加一个新模型只需要追加一项：

```js
{
  id: '上游模型名',          // 会原样发给上游
  label: '前端显示名',
  steps: {min: 1, max: 28, default: 28},
  samplers: ['k_euler'],
  // 与 defaults 不同的才写：sizes / sizeRule / reference / mask / negative
}
```

重启服务、刷新页面即可看到新模型，**不需要改 HTML，也不需要改校验代码**。
完整的字段说明见 `nai-models.config.cjs` 顶部的注释。

---

## 安全提示

- 本项目默认只监听 `127.0.0.1`。要开放给局域网，把 `NAI_BIND` 改成 `0.0.0.0` **并且**把访问用的域名/IP 写进 `NAI_ALLOWED_HOSTS`，否则 `Host` 校验会返回 403。
- 不要把上游地址、口令、密钥提交到仓库。它们应该只出现在本地环境变量或被忽略的 `pm2.*.config.js` 里。
- 服务内置 300 秒生成超时；浏览器中断会同时中止上游请求。

---

## 致谢

界面与交互参考了 NovelAI 官方产品的使用习惯。上游接口兼容 OpenAI Images API 规范。
本项目与 NovelAI 无隶属关系，模型名称与商标归其各自所有者所有。

## 许可证

[MIT](LICENSE)
