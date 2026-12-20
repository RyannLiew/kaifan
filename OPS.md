# 开饭 KAI FAN · 运维手册与资产清单

> 最后核对：2026-12-20 19:15 CST · 生产 commit c5eca48（随后 docs 更新不改运行代码）
> 本文只记录当前服务器上可验证的事实；未验证项会标明。

## 1. 一句话架构

阿里云 ECS（Ubuntu 22.04.5）上，**Nginx 1.18 是唯一公网入口**：:80 只做 ACME 和 301，:443 终止 TLS；静态站跑在 Docker 容器 `site`（nginx:alpine，只监听 127.0.0.1:8080），/api/ 反向代理到 systemd 托管的 Python 标准库服务 127.0.0.1:8090，数据在 SQLite /var/lib/kaifan/kaifan.db。

## 2. 运行资产

| 项目 | 现状 |
| --- | --- |
| 云主机 | 阿里云 ECS，Ubuntu 22.04.5 LTS；磁盘 40G（12% 使用），内存约 1.7G |
| 主站 | https://8.138.98.67/ （无域名；IP 地址证书） |
| 静态站 | Docker 容器 `site`，镜像 nginx:alpine，restart=always；127.0.0.1:8080→80，挂载 /var/www/site:/usr/share/nginx/html:ro |
| 后端 | systemd `kaifan-api`（enabled，active），User=kaifan，WorkingDirectory=/opt/kaifan/server，Python3 app.py；127.0.0.1:8090 |
| systemd 加固 | ProtectSystem=strict、ProtectHome=true、NoNewPrivileges、PrivateTmp、ReadWritePaths=/var/lib/kaifan、RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX、UMask=0027、Restart=always |
| 数据库 | SQLite WAL：/var/lib/kaifan/kaifan.db；内容种子 736 道菜 / 391 日常菜 / 66 门店 / 26 片区；真实用户数据保留 |
| 公网端口 | 22（sshd）、80、443；80/443 外部可达，已实测 HTTPS 证书校验通过 |
| 本机端口 | 127.0.0.1:8080 静态容器、127.0.0.1:8090 API；另见主机原有 MariaDB 127.0.0.1:3306（非本项目） |
| 启动自启 | nginx、docker、kaifan-api 均 enabled；容器 restart=always |
| 防火墙 | Ubuntu UFW 为 inactive；公网边界依赖阿里云安全组（22/80/443 已验证可达；控制台规则以阿里云控制台为准） |

## 3. HTTPS / TLS

- 证书：**Let's Encrypt IP 地址证书**（shortlived profile，160 小时 / 约 6 天），SAN = IP 8.138.98.67，Issuer = Let's Encrypt YE2。
- 签发：2026-12-20 19:01 CST；到期：2026-12-27 10:02 CST。证书/私钥：/etc/letsencrypt/live/8.138.98.67/{fullchain,privkey}.pem。
- 工具：Certbot 5.12.1（snap）；首次签发用 webroot：/var/www/letsencrypt；已有 80 端口的 /.well-known/acme-challenge/ 放行。
- Nginx：:443 TLS 1.2/1.3；HSTS max-age=31536000；TLS 用全链证书；:80 除 ACME 外全部 301 到 https://$host$request_uri。
- 续期：snap.certbot.renew.timer 每 12 小时触发；renewal hook 为 systemctl reload nginx；certbot renew --dry-run 已通过。
- Cookie：HTTPS 下 Nginx 传 X-Forwarded-Proto=https，app.py 自动给会话 cookie 加 Secure；HttpOnly + SameSite=Lax + Path=/ + Max-Age=2592000。
- 风险：160 小时证书寿命短；续期失败后很快会浏览器不信任。health-check 会在剩余 <12h 时 [ALERT]；但目前没有外部通知渠道。长期建议换域名 + 常规 90 天证书。

## 4. 发布流水线（手动触发）

`git push origin master` 后执行 `/usr/local/bin/deploy-site.sh`（服务器副本需同步自 repo 的 deploy/aliyun/deploy-site.sh）：

1. `git pull` master（实际在 /tmp 的 clone 中）
2. 备份静态站 → /var/backups/site/deploy-bak-*.tar.gz
3. 备份后端代码 → /var/backups/kaifan/backend-bak-*.tar.gz
4. 在线备份 SQLite → /var/backups/kaifan/kaifan-db-*.sqlite3
5. 同步 /var/www/site、/opt/kaifan（排除 server/、deploy/ 的静态同步）
6. 停 kaifan-api 后运行 `manage.py init`（幂等重载内容种子；历史数据/账号保留；schema 增量迁移）
7. systemd daemon-reload / restart；安装 Nginx 443 配置并 reload（先 nginx -t）
8. 安装 /usr/local/bin/{backup-site.sh,site-health.sh} 与 /etc/cron.d/{site-backup,site-health}
9. HTTPS 验证：用 curl --resolve 把 8.138.98.67:443 钉到 127.0.0.1，检查 /api/health、/api/bootstrap、首页、404、HTTP→HTTPS 跳转、HSTS；重试等待 Nginx worker 就绪
10. 打印部署成功 commit / 状态 / 备份目录

说明：部署脚本自身不会自动升级（服务器上的 /usr/local/bin/deploy-site.sh 需要从 repo 同步）；证书必须已存在且 1 小时内不过期。

## 5. 备份与恢复

### 定时备份（/etc/cron.d/site-backup，每天 02:30，7 天保留）

- `/usr/local/bin/backup-site.sh`
- 静态站 + Nginx 配置 + sshd_config + /opt/kaifan + 当前 systemd unit → /var/backups/site/site-*.tar.gz（600，目录 700）
- 使用 Python sqlite3 backup API 做在线一致备份 → /var/backups/kaifan/kaifan-db-daily-*.sqlite3（600），并做 PRAGMA integrity_check
- 生成 sha256；tar 完整性检查；旧每日备份按 7 天清理
- 日志：/var/log/site-backup.log

### 发布时备份（deploy-site.sh）

- /var/backups/site/deploy-bak-*.tar.gz
- /var/backups/kaifan/backend-bak-*.tar.gz、kaifan-db-*.sqlite3、nginx-site-*.conf
- /var/backups/kaifan/ops-pre-https-*/ 保存了 HTTPS 改造前的 backup-site.sh、site-health.sh 和 cron 文件

### 恢复（数据库）

```bash
systemctl stop kaifan-api
install -o kaifan -g kaifan -m 640 /var/backups/kaifan/kaifan-db-daily-YYYY...sqlite3 /var/lib/kaifan/kaifan.db
systemctl start kaifan-api
curl --resolve 8.138.98.67:443:127.0.0.1 -fsS https://8.138.98.67/api/health
```

- 当前没有自动化的 restore 命令；恢复是手动、停止服务后覆盖。
- 没有异地/对象存储备份，没有备份加密；deploy 备份目前不自动清理（每天定时备份有 7 天保留）。

## 6. 巡检与告警

- /etc/cron.d/site-health：**每分钟**运行 /usr/local/bin/site-health.sh
- 检查：HTTP→HTTPS 301 + Location 正确；HTTPS 200；/api/health db=ok；证书剩余 >12h；站点容器运行；磁盘使用 <80%；可用内存 >100MB
- 成功日志行：`[OK] http=301 https=200 api=ok cert_until=12-27 10:02 container=running disk=12% mem_avail=...`
- 失败写 `[ALERT] ...` 到 /var/log/site-health.log 并以非零退出；**没有外部告警渠道**（无邮件/钉钉/微信 webhook），日志为本地文件，依赖人去看。可接 webhook 或 systemd OnFailure 进一步补。
- 日志：/var/log/site-health.log（按日轮转）；备份：/var/log/site-backup.log
- systemd 日志：journalctl -u kaifan-api；Nginx：/var/log/nginx/{access,error}.log
- 已知误报历史：2026-12-20 19:02–19:13 HTTP→HTTPS 切换后旧巡检把 301 当失败，每分钟写 ALERT；已升级巡检并验证 19:13:49 起恢复 OK。

## 7. 安全基线

- SSH：PasswordAuthentication no（密码认证关闭）、仅密钥登录；PubkeyAuthentication 已生效。PermitRootLogin yes（root 仍可密钥登录，未禁用；建议改为 prohibit-password 并确认 key 可用）。
- 密码：PBKDF2-SHA256，210,000 次迭代 + 随机盐；登录失败统一提示。
- 会话：token 只存 SHA-256 摘要；30 天过期；HttpOnly + SameSite=Lax + Secure（HTTPS 下）；退出删会话。
- 应用接口：SQL 参数化；POST 同源 Origin 校验；请求体 64KB；用户名/密码校验；注册、登录、纠错、推荐有按 IP 哈希的限频；Nginx 覆盖 X-Real-IP；API 与 8080 只绑定 127.0.0.1。
- 响应头：HSTS、X-Content-Type-Options nosniff、Referrer-Policy strict-origin-when-cross-origin、X-Frame-Options SAMEORIGIN。
- 未做：CSP、WAF、fail2ban、外部 uptime 告警、异地备份、数据库加密。
- 端口暴露：22/80/443；UFW inactive；安全组实际规则需在阿里云控制台确认。

## 8. 缓存与旧页面治理

- 所有 CSS/JS/字体/data/图片引用带 ?v=20261220d；Nginx 静态 location 设 expires -1（每次带 ETag 回验），API 为 no-store。
- app.js 写入 __KAIFAN_BUILD__ / __KAIFAN_STARTED__；页面启动检测失败时显示“刷新重试”提示。
- 旧缓存故障：旧 app.js 与新 HTML 混跑，旧脚本找不到 heroCombo 导致初始化中断；v3 用版本号 + expires -1 + 启动警告修复。
- GitHub Pages：默认跳 https://8.138.98.67/?v=20261220d（保留 hash）；?static=1 提供只读镜像（不使用 /api/，无账号/饭历）。

## 9. 已知缺口 / 下一步（按优先级）

1. 无域名；IP 证书 160h 依赖 Certbot 自动续期；建议尽早绑域名、换 90 天证书。
2. 无外部告警：巡检只写本地 [ALERT] 日志；建议接 webhook/邮件 uptime。
3. deploy 备份不自动清理；无异地备份；建议对象存储 + 定期恢复演练。
4. PermitRootLogin yes；建议改为 prohibit-password（保留密钥登录）。
5. 单机单实例、无高可用/负载均衡；SQLite 无读写副本；只适合个人项目。
6. 无 CI/CD 自动测试再部署；无 CSP/WAF/fail2ban。
7. 恢复流程为手工（DB）；建议写一条可执行的 restore 脚本并演练。

## 10. 常用命令

```bash
# 健康（本机钉解析，同时验证证书）
curl --resolve 8.138.98.67:443:127.0.0.1 -fsS https://8.138.98.67/api/health

# 证书
certbot certificates
certbot renew --dry-run --non-interactive --no-random-sleep-on-renew
systemctl list-timers --all | grep certbot

# 站点
systemctl status kaifan-api nginx docker
docker ps --format '{{.Names}} {{.Image}} {{.Status}}'
nginx -t && systemctl reload nginx
ss -ltnp | grep -E ':(22|80|443|8080|8090) '

# 日志与巡检
tail -5 /var/log/site-health.log
tail -20 /var/log/site-backup.log
journalctl -u kaifan-api -n 80 --no-pager

# 手动备份/巡检
/usr/local/bin/backup-site.sh
/usr/local/bin/site-health.sh
```

## 11. 可写进简历的运维关键词

阿里云 ECS、Ubuntu 22.04、Nginx 反向代理与 TLS 终止、Let's Encrypt IP 证书（160h shortlived）、Certbot 自动续期、HTTP→HTTPS 301、HSTS、Secure Cookie、Docker（nginx:alpine）、systemd 服务加固、SQLite WAL、在线一致性备份、sha256 校验、每日 Cron 巡检（HTTP/HTTPS/API/证书/容器/磁盘/内存）、发布前备份与回滚、缓存版本号与 ETag、GitHub Pages 自动跳转、HTTP-01 ACME challenge、部署脚本健康断言、PBKDF2/Session/Rate-limit。
