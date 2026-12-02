# 部署指南

本文说明如何把 NAI 绘图工作台跑起来，以及如何用 PM2 常驻托管。

> 仓库里的 `deploy/` 目录只有**脱敏示例**。你自己的部署配置（含真实上游地址与口令）
> 请从示例复制到项目根目录，命名为 `pm2.linux.config.js` / `pm2.win.config.js`，
> 这两个文件名已在 `.gitignore` 中，不会被提交。

---

## 1. 前置条件

| 项目 | 要求 |
| --- | --- |
| Node.js | 18 或更高（需要全局 `fetch`、`Readable.fromWeb`、`Object.hasOwn`） |
| 上游中转站 | 一个兼容 OpenAI `POST /v1/images/generations` 接口的服务 |
| PM2 | 仅常驻托管时需要，`npm i -g pm2` |
| 依赖 | 本项目**零运行时依赖**，不需要 `npm install` |

检查环境：

```bash
node -v
```

---

## 2. 本地跑一次（开发调试）

```bash
# 在项目根目录执行
node nai-studio.cjs
```

看到这行说明启动成功：

```
NAI 绘图工作台：http://127.0.0.1:8765 · 并发上限 40
```

然后打开 <http://127.0.0.1:8765>，在页面「设置 → 访问口令」里填入你的中转站密钥，
选择模型后即可出图。

> 密钥只保存在浏览器的 localStorage，服务端不落盘；每次生成时随 `X-Access-Token` 头发给本地服务，
> 再由服务转发成上游的 `Authorization: Bearer`。

---

## 3. 环境变量

所有运行参数都通过环境变量传入，**不要**改源码里的默认值。

| 变量 | 默认值 | 作用 | 说明 |
| --- | --- | --- | --- |
| `NAI_PORT` | `8765` | 服务端口 | 监听的 HTTP 端口 |
| `NAI_BIND` | `127.0.0.1` | 监听地址 | 默认仅本机可访问；局域网访问改 `0.0.0.0` |
| `NAI_UPSTREAM` | `http://127.0.0.1:8000` | **默认**上游中转站地址 | 需兼容 OpenAI `/v1/images/generations`；末尾斜杠会被自动去掉。用户可在页面上切换到别的上游 |
| `NAI_MAX_CONCURRENT` | `40` | 并发上限 | 进程内内存计数，超出返回 `429` + `Retry-After: 5` |
| `NAI_ACCESS_TOKEN` | 空 | 页面访问口令 | 空 = 免口令；设置后请求需带 `X-Access-Token` |
| `NAI_RELAY_KEY` | 空 | 服务端固定出站密钥 | 通常不设；不设则用用户在页面填的密钥；都没有则返回 `401` |
| `NAI_ALLOW_PRIVATE_UPSTREAM` | 空 | 允许用户把上游指向内网地址 | 默认禁止（防 SSRF）；确实要访问内网中转站时设为 `1` |
| `NAI_ALLOWED_HOSTS` | 空 | 额外允许的 Host | 逗号分隔，局域网访问时填访问用的域名/IP |
| `NAI_ALLOWED_ORIGINS` | 空 | 额外允许的跨域来源 | 逗号分隔 |

临时覆盖示例：

```bash
# Linux / macOS
NAI_PORT=9000 NAI_BIND=0.0.0.0 node nai-studio.cjs

# Windows CMD
set NAI_PORT=9000 && node nai-studio.cjs
```

完整模板见 [.env.example](.env.example)（本服务不自动加载 `.env`，需自行注入）。

---

## 4. 用 PM2 常驻托管

### 4.1 Linux（systemd）

```bash
# 1) 从脱敏模板生成你自己的配置
cp deploy/pm2.linux.example.js pm2.linux.config.js

# 2) 编辑 pm2.linux.config.js，把 env 里的 NAI_UPSTREAM 换成你自己的中转站地址
nano pm2.linux.config.js

# 3) 启动
pm2 start pm2.linux.config.js

# 4) 开机自启（只需做一次）
pm2 save
pm2 startup systemd      # 按提示执行输出的那行 sudo 命令
pm2 save                 # 再次保存，确保开机恢复本次进程列表
```

取消自启：`pm2 unstartup systemd`

### 4.2 Windows

```powershell
# 1) 安装 PM2（已装可跳过）
npm i -g pm2 pm2-windows-startup

# 2) 从脱敏模板生成你自己的配置
copy deploy\pm2.win.example.js pm2.win.config.js

# 3) 编辑 pm2.win.config.js，把 env 里的 NAI_UPSTREAM 换成你自己的中转站地址

# 4) 启动
pm2 start pm2.win.config.js

# 5) 开机自启（管理员 PowerShell，只需做一次）
pm2-startup install
pm2 save
```

取消自启：`pm2-startup uninstall`

### 4.3 常用运维命令

```bash
pm2 list                 # 查看进程状态
pm2 logs nai-studio      # 实时日志（Linux: ~/.pm2/logs，Windows: %USERPROFILE%\.pm2\logs）
pm2 restart nai-studio   # 改完配置后重启
pm2 stop nai-studio      # 停止
pm2 delete nai-studio    # 从 PM2 列表移除
pm2 monit                 # 资源监控面板
```

> **必须单实例运行。** 并发限制用的是进程内存变量，cluster / 多实例模式会让计数失真，
> 限流形同虚设。因此配置里固定 `instances: 1`、`exec_mode: 'fork'`，请不要改。

---

## 5. 安全要点

### 5.1 访问范围

服务默认只监听 `127.0.0.1`，仅本机可访问。要开放给局域网：

```js
NAI_BIND: '0.0.0.0',
NAI_ALLOWED_HOSTS: '192.168.1.10',   // 访问用的域名或 IP
```

`Host` 头校验规则：允许 `localhost` / `127.0.0.1` / IPv6 本地 / 任意 IPv4，
其余需显式列进 `NAI_ALLOWED_HOSTS`；不通过返回 `403`。

### 5.2 出站密钥的两种模式

| 模式 | 配置 | 行为 |
| --- | --- | --- |
| 每用户自带（默认） | 不设 `NAI_ACCESS_TOKEN`、不设 `NAI_RELAY_KEY` | 用户在页面填自己的中转站密钥，原样转发给上游 |
| 全站共享一把 | 设 `NAI_RELAY_KEY` | 忽略用户填的密钥，统一用服务端这把；页面仍可另设 `NAI_ACCESS_TOKEN` 作为访问口令 |

未启用 `NAI_ACCESS_TOKEN` 且用户没填密钥时，返回 `401` 并提示先填写密钥。

### 5.3 用户自定义上游的校验

用户在「设置 → 上游」里填写的地址会由服务端校验后才转发：

- 协议只接受 `http://` / `https://`，禁止 `file:`、`gopher:` 等
- 禁止在地址里内嵌账号密码（`https://user:pass@host`）
- 默认拒绝指向内网的地址：`127.0.0.0/8`、`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`、
  `100.64.0.0/10`、`169.254.0.0/16`（含云厂商元数据地址）、`fc00::/7`、`fe80::/10` 等
- 域名会先解析一次，校验通过后把连接**固定到已校验的 IP**，防止 DNS 重绑定绕过检查
- `NAI_UPSTREAM`（服务端自己配置的上游）不受内网限制
- 确实需要让用户访问内网中转站时，设 `NAI_ALLOW_PRIVATE_UPSTREAM=1` 放开

自定义上游只使用**浏览器带来的该上游密钥**，不会使用服务端的 `NAI_RELAY_KEY`，
避免把服务端密钥发送到第三方地址。

### 5.4 不要把密钥写进仓库

- 上游地址、口令、密钥一律放环境变量或 PM2 的 `env` 字段，且配置文件名必须在 `.gitignore` 里。
- 示例文件里只出现 `https://your-upstream.example.com`、`example.com`、`192.168.1.10` 这类占位值。
- 提交前用 `git status` 确认待提交文件里没有 `pm2.*.config.js`。

---

## 6. 反向代理（Nginx 示例）

```nginx
server {
    listen 80;
    server_name studio.example.com;

    location / {
        proxy_pass http://127.0.0.1:8765;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 生成一张图可能耗时数分钟，放宽超时
        proxy_read_timeout 600s;
        client_max_body_size 16m;
    }
}
```

改用域名访问后，记得把域名加进 `NAI_ALLOWED_HOSTS`，否则 `Host` 校验会返回 `403`。

---

## 7. 排障

| 现象 | 原因与处理 |
| --- | --- |
| 页面提示「请启动 node nai-studio.cjs」 | 直接用 `file://` 打开了 HTML，必须通过 `http://127.0.0.1:8765` 访问 |
| `403` 空响应 | `Host` 头没通过校验。改成 `NAI_BIND=0.0.0.0` 时记得同步设置 `NAI_ALLOWED_HOSTS` |
| `401` + 「请填写中转站密钥（设置 → 访问口令）」 | 选了「服务端默认」但没填默认上游密钥 |
| `401` + 「请先在设置里填写该上游的密钥」 | 选了自定义上游但该上游没填密钥 |
| `401` + 「访问口令不正确」 | 设了 `NAI_ACCESS_TOKEN` 但请求头没带上或不匹配 |
| `400` + 「上游地址不可用，请确认协议为 http/https 且指向公网地址」 | 自定义上游协议不是 http/https、指向内网地址，或域名解析失败。访问内网中转站需设 `NAI_ALLOW_PRIVATE_UPSTREAM=1` |
| `400` + 「该模型未开放所选尺寸或参数」 | 尺寸/步数/采样器/负面词与当前模型能力不匹配，刷新页面重新选择 |
| `400` + 「需要有效 PNG；局部重绘的原图和蒙版须与输出尺寸一致」 | 蒙版模型要求原图与蒙版都是 PNG，且宽高都等于所选输出尺寸 |
| `402` | 上游点数/积分不足，不是本服务的限制 |
| `429` | 并发达到 `NAI_MAX_CONCURRENT`，5 秒后重试 |
| `413` | 请求体超过 14 MB（单张图上限 5 MB） |
| `502` | 上游不可达或超时（内置 300 秒上限），检查 `NAI_UPSTREAM` 或所选上游地址 |
| 静态部署下点生成无反应 / 控制台报 CORS | 浏览器直连的上游未允许跨域，见第 9.3 节；或改用 Node 服务模式 |
| 静态部署下提示「请先在设置 → 上游里新增上游」 | 静态模式没有服务端默认上游，必须先新增并选中一个自定义上游 |
| PM2 反复重启 | 看 `pm2 logs nai-studio`；`max_restarts: 10` 后会停止重启，需排查后 `pm2 restart` |

---

## 8. 更新代码

```bash
git pull
pm2 restart nai-studio
```

模型能力改动只需改 `nai-models.config.cjs`，重启后前端刷新页面即可生效，**不需要改 HTML**。
页面本身没有构建步骤，服务端每次请求都从磁盘读取 HTML，改完刷新浏览器即可。

---

## 9. GitHub Pages（纯静态部署）

不想自己开服务器时，可以把前端托管到 GitHub Pages。仓库已内置 `.github/workflows/pages.yml`。

### 9.1 开启步骤

1. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**
2. 把代码推送到 `master` 或 `main`，工作流自动运行
3. 构建完成后访问 `https://<用户名>.github.io/<仓库名>/`

工作流做的事：

```bash
# 组装静态站点（等价于工作流里的步骤）
mkdir -p _site
cp "NAI本地绘图.html" _site/index.html
node -e "const {models}=require('./nai-models.config.cjs');require('fs').writeFileSync('_site/models.json',JSON.stringify(models))"
```

`_site/` 是本地构建产物，已在 `.gitignore` 中，不参与提交。

### 9.2 与 Node 服务模式的区别

| | Node 服务模式 | GitHub Pages 静态模式 |
| --- | --- | --- |
| 模型能力 | `GET /models` | 同目录 `models.json` |
| 生成请求 | 浏览器 → 本地服务 → 上游 | 浏览器 → 上游（直连） |
| 上游选择 | 可用「服务端默认」，也可自定义 | 必须新增并选择自定义上游 |
| 密钥 | 页面填写，服务端转发时不落盘 | 页面填写，保存在浏览器 localStorage |
| 跨域要求 | 无（同源请求本地服务） | **上游必须允许 CORS** |
| SSRF 防护 | 服务端校验上游地址 | 无（浏览器无法访问内网，但请自行确认上游可信） |

页面会自动探测：`/models` 可用时进入服务端模式，否则回退读取 `models.json` 进入静态模式，
并隐藏服务端专属的「访问口令」与「服务端默认」选项。

### 9.3 上游必须允许跨域

静态模式下浏览器直接 `POST {上游}/v1/images/generations`，上游需返回允许跨域的响应头，例如：

```
Access-Control-Allow-Origin: https://<用户名>.github.io
Access-Control-Allow-Headers: Content-Type, Authorization
Access-Control-Allow-Methods: POST, OPTIONS
```

如果上游不支持 CORS，改用 Node 服务模式（浏览器同源请求本地服务，由服务端转发），或自建反向代理。

### 9.4 本地预览静态模式

```bash
# 任选一种静态服务器，不要用 file:// 直接打开
npx serve _site
# 或
python -m http.server 8899 --directory _site
```

访问 <http://127.0.0.1:8899>，页面应显示「上游：未选择」，设置里没有「服务端默认」与「访问口令」。
