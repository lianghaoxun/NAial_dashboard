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
- **自由切换上游**：在「设置 → 上游」里添加任意中转站地址与密钥，生成时按所选上游转发，不受服务端默认限制
- **链接预设**：`?upstream=…&token=…&model=…` 一键带入上游、密钥与模型，解析后自动从地址栏移除
- **纯静态可部署**：没有 Node 服务也能用（如 GitHub Pages），此时浏览器直连你选择的上游

## 切换上游

上游地址与密钥都保存在**你自己浏览器的 localStorage**，服务端不落盘、不写进配置文件。
每个用户可以添加多个上游并随时切换，生成时浏览器把所选上游的地址和密钥一起发给服务，服务转发到该上游。

打开「设置 → 上游」：

- **服务端默认**：使用服务端环境变量 `NAI_UPSTREAM` 指定的地址，密钥填在「默认上游密钥（访问口令）」里
- **新增上游**：点「+ 新增上游」，填写名称、上游地址、该上游的密钥；选中即生效

几点说明：

- 选中自定义上游时，**该上游必须有自己的密钥**，否则服务端会返回 401 提示补填
- 切换上游不影响模型能力列表（模型配置来自服务端，与上游无关）
- 上游地址只接受 `http://` 或 `https://`，且默认禁止指向内网地址（见 [DEPLOY.md](DEPLOY.md)）
- 链接预设可以一步到位：`?upstream=https://your-relay.example.com&token=你的密钥&model=nai-diffusion-5-curated`
- **纯静态部署（无 Node 服务）时**，浏览器直接请求所选上游，因此该上游必须允许跨域（CORS），
  否则生成会失败；这类部署下没有「服务端默认」选项，必须先新增一个上游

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

### 部署到 GitHub Pages（纯静态，无需服务器）

仓库自带 [`.github/workflows/pages.yml`](.github/workflows/pages.yml)，推送到 `master` / `main` 即可自动发布：

1. 仓库 **Settings → Pages → Source** 选择 **GitHub Actions**
2. 推送代码，工作流会组装静态站点：`NAI本地绘图.html` → `index.html`，由 `nai-models.config.cjs` 生成 `models.json`
3. 访问 `https://<用户名>.github.io/<仓库名>/`，在「设置 → 上游」里新增上游并填写地址与密钥

纯静态模式下没有 Node 服务，浏览器会直接请求你填写的上游，**该上游必须允许跨域（CORS）**。
详见 [DEPLOY.md](DEPLOY.md) 的「GitHub Pages」一节。

---

## 配置

全部通过环境变量传入，**不要**改源码默认值：

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `NAI_PORT` | `8765` | 服务端口 |
| `NAI_BIND` | `127.0.0.1` | 监听地址（局域网访问改 `0.0.0.0`） |
| `NAI_UPSTREAM` | `http://127.0.0.1:8000` | 默认上游中转站地址 |
| `NAI_MAX_CONCURRENT` | `40` | 并发上限（进程内计数） |
| `NAI_ACCESS_TOKEN` | 空 | 页面访问口令，空 = 免口令 |
| `NAI_RELAY_KEY` | 空 | 服务端固定出站密钥（可选） |
| `NAI_ALLOW_PRIVATE_UPSTREAM` | 空 | 允许用户把上游指向内网地址（默认禁止） |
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
├── .github/workflows/pages.yml   # GitHub Pages 自动构建与发布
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
- 用户在页面上填写的上游地址会被服务端校验：仅接受 `http`/`https`，默认拒绝指向内网地址（`127.0.0.0/8`、`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`、`169.254.0.0/16` 等），并把连接固定到已校验的 IP，防止 DNS 重绑定。若确实需要访问内网中转站，可设置 `NAI_ALLOW_PRIVATE_UPSTREAM=1`。

---

## 致谢

界面与交互参考了 NovelAI 官方产品的使用习惯。上游接口兼容 OpenAI Images API 规范。
本项目与 NovelAI 无隶属关系，模型名称与商标归其各自所有者所有。

## 许可证

[MIT](LICENSE)
