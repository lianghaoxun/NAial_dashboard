// =====================================================================
// PM2 配置示例 · Linux
// =====================================================================
// 这是一个脱敏后的模板，用于生成你自己的部署配置。
//
// 使用方法：
//   1. 复制到项目根目录并改名：
//        cp deploy/pm2.linux.example.js pm2.linux.config.js
//   2. 编辑 pm2.linux.config.js，按需修改 env 里的值
//      （尤其是 NAI_UPSTREAM 换成你自己的中转站地址）
//   3. 启动：
//        pm2 start pm2.linux.config.js
//
// 注意：pm2.linux.config.js 已在 .gitignore 中，不会被提交到仓库。
//
// 日常命令：
//   pm2 list                 查看进程状态
//   pm2 logs nai-studio      查看日志（默认在 ~/.pm2/logs）
//   pm2 restart nai-studio   改完配置后重启
//   pm2 stop nai-studio      停止
//   pm2 delete nai-studio    从 PM2 列表中移除
//
// 开机自启（只需做一次）：
//   pm2 save
//   pm2 startup systemd      按提示执行输出的那行 sudo 命令
//   pm2 save                 再次保存，确保开机恢复本次进程列表
//   取消自启：pm2 unstartup systemd
//
// 注意事项：
//   1. 服务内部自己统计并发（NAI_MAX_CONCURRENT），必须单实例运行，
//      不要加 instances / cluster 模式。
//   2. 默认只监听 127.0.0.1，外部无法访问。需要局域网访问时把
//      NAI_BIND 改为 0.0.0.0，并把访问用的域名/IP 填进
//      NAI_ALLOWED_HOSTS（例如 "192.168.1.10:8765"）。
//   3. 下面的 env 就是最终生效的环境变量，改完执行 pm2 restart nai-studio。
//   4. 不要用 "pm2 start nai-studio.cjs" 直接启动，那样会丢掉这些环境变量。
// =====================================================================
module.exports = {
  apps: [
    {
      name: 'nai-studio',
      script: './nai-studio.cjs',
      cwd: __dirname,
      interpreter: 'node',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      kill_timeout: 5000,
      time: true, // 日志带时间戳
      env: {
        NODE_ENV: 'production',
        NAI_PORT: 8765,
        NAI_BIND: '127.0.0.1',
        // 上游中转站地址：换成你自己的（需兼容 OpenAI 的 /v1/images/generations）
        // 注意：用户可在页面「设置 → 上游」里自行切换到其他上游，
        //       此时会转发到用户填写的地址并使用用户为该上游填的密钥。
        NAI_UPSTREAM: 'https://your-upstream.example.com',
        NAI_MAX_CONCURRENT: 40,
        // 出站密钥由每个用户在页面「设置 → 访问口令」里自行填写，不写入配置。
        // 仅当需要在服务端固定一把共享密钥时，才设置 NAI_RELAY_KEY：
        // NAI_RELAY_KEY: '共享密钥',
        // 可选的页面访问口令（与出站密钥相互独立；不设则不校验）：
        // NAI_ACCESS_TOKEN: '改成你的口令',
        // 是否允许用户把上游指向内网地址（默认禁止，防 SSRF）：
        // NAI_ALLOW_PRIVATE_UPSTREAM: '1',
        // 额外允许的域名（逗号分隔，局域网访问时填）：
        // NAI_ALLOWED_HOSTS: 'example.com,192.168.1.10',
        // 额外允许的跨域来源（逗号分隔）：
        // NAI_ALLOWED_ORIGINS: 'http://example.com',
      },
    },
  ],
};
