#!/usr/bin/env bash
# 开饭 · 阿里云一键部署（静态站 + Python API + SQLite）
# 用法：sudo bash /usr/local/bin/deploy-site.sh
set -euo pipefail
umask 022
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

SITE_ROOT=/var/www/site
APP_ROOT=/opt/kaifan
DATA_ROOT=/var/lib/kaifan
DB_PATH=$DATA_ROOT/kaifan.db
REPO_URL=https://github.com/ryannliew/kaifan.git
CLONE_DIR=/tmp/kaifan-src
WEB_USER=www-data
APP_USER=kaifan
NGINX_CONF=/etc/nginx/sites-available/site
SYSTEMD_UNIT=/etc/systemd/system/kaifan-api.service
BACKUP_DIR=/var/backups/site
APP_BACKUP_DIR=/var/backups/kaifan
STAMP=$(date +%F_%H%M%S)

log() { echo "[$(date '+%F %T')] $*"; }
die() { echo "[$(date '+%F %T')] ERROR: $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "需要 root 权限，请使用 sudo bash 执行"
for c in nginx git tar curl rsync runuser python3 systemctl openssl; do
  command -v "$c" >/dev/null 2>&1 || die "缺少命令: $c"
done
command -v useradd >/dev/null 2>&1 || die "缺少 useradd"

mkdir -p "$BACKUP_DIR" "$APP_BACKUP_DIR"
chmod 700 "$APP_BACKUP_DIR"

log "更新代码仓库..."
if [ -d "$CLONE_DIR/.git" ]; then
  git -C "$CLONE_DIR" fetch --depth 1 origin master >/dev/null 2>&1 || die "git fetch 失败"
  git -C "$CLONE_DIR" reset --hard FETCH_HEAD >/dev/null 2>&1 || die "git reset 失败"
else
  rm -rf "$CLONE_DIR"
  git clone --depth 1 --branch master "$REPO_URL" "$CLONE_DIR" >/dev/null 2>&1 || die "git clone 失败"
fi
COMMIT=$(git -C "$CLONE_DIR" rev-parse --short HEAD)
for f in index.html catalog.js data/guangzhou.json server/app.py server/manage.py deploy/aliyun/kaifan-api.service deploy/aliyun/nginx-site.conf; do
  [ -f "$CLONE_DIR/$f" ] || die "仓库缺少 $f，停止部署"
done
log "代码就绪: $COMMIT"

# 1) 备份旧静态站、旧后端代码和数据库
if [ -d "$SITE_ROOT" ]; then
  tar -czf "$BACKUP_DIR/deploy-bak-$STAMP.tar.gz" -C / var/www/site 2>/dev/null || true
  log "静态站已备份 -> $BACKUP_DIR/deploy-bak-$STAMP.tar.gz"
fi
if [ -d "$APP_ROOT" ]; then
  tar -czf "$APP_BACKUP_DIR/backend-bak-$STAMP.tar.gz" -C / opt/kaifan 2>/dev/null || true
  log "旧后端代码已备份 -> $APP_BACKUP_DIR/backend-bak-$STAMP.tar.gz"
fi
if [ -f "$DB_PATH" ]; then
  DB_BAK="$APP_BACKUP_DIR/kaifan-db-$STAMP.sqlite3"
  python3 - "$DB_PATH" "$DB_BAK" <<'PY'
import sqlite3, sys
src = sqlite3.connect(sys.argv[1])
dst = sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close(); src.close()
PY
  chmod 600 "$DB_BAK"
  log "数据库已在线备份 -> $DB_BAK"
fi
if [ -f "$NGINX_CONF" ]; then
  cp -a "$NGINX_CONF" "$BACKUP_DIR/nginx-site-$STAMP.conf"
fi

# 2) 静态前端同步（明确排除后端与部署文件，后端代码不会暴露在 /var/www/site）
log "同步静态前端到 $SITE_ROOT ..."
mkdir -p "$SITE_ROOT"
rsync -a --delete \
  --exclude='.git' --exclude='README.md' --exclude='.gitignore' \
  --exclude='server/' --exclude='deploy/' \
  "$CLONE_DIR"/ "$SITE_ROOT"/
chown -R "$WEB_USER:$WEB_USER" "$SITE_ROOT"

# 3) 后端代码与种子数据
log "同步后端到 $APP_ROOT ..."
if systemctl is-active --quiet kaifan-api 2>/dev/null; then
  log "暂停 kaifan-api 以便原子更新数据库..."
  systemctl stop kaifan-api
fi
install -d -m 755 "$APP_ROOT" "$APP_ROOT/server" "$APP_ROOT/data"
rsync -a --delete --exclude='__pycache__' --exclude='*.pyc' --exclude='*.db' --exclude='*.db-wal' --exclude='*.db-shm' \
  "$CLONE_DIR/server/" "$APP_ROOT/server/"
install -m 644 "$CLONE_DIR/catalog.js" "$APP_ROOT/catalog.js"
install -m 644 "$CLONE_DIR/data/guangzhou.json" "$APP_ROOT/data/guangzhou.json"
chmod -R a+rX "$APP_ROOT"

# 4) 专用系统用户与数据目录
if ! getent group "$APP_USER" >/dev/null 2>&1; then
  groupadd --system "$APP_USER"
fi
if ! id -u "$APP_USER" >/dev/null 2>&1; then
  useradd --system --gid "$APP_USER" --home-dir "$DATA_ROOT" --no-create-home --shell /usr/sbin/nologin "$APP_USER"
  log "已创建系统用户 $APP_USER"
fi
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$DATA_ROOT"
chown -R "$APP_USER:$APP_USER" "$DATA_ROOT"

# 5) 初始化 / 迁移 SQLite（会重新加载种子内容，但保留 users/favorites/history/reports）
log "初始化 SQLite 数据库..."
runuser -u "$APP_USER" -- env KAIFAN_DB="$DB_PATH" PYTHONDONTWRITEBYTECODE=1 \
  python3 "$APP_ROOT/server/manage.py" init
chown -R "$APP_USER:$APP_USER" "$DATA_ROOT"

# 6) systemd 服务
log "安装并启动 systemd 服务..."
install -m 644 "$CLONE_DIR/deploy/aliyun/kaifan-api.service" "$SYSTEMD_UNIT"
systemctl daemon-reload
systemctl enable kaifan-api >/dev/null 2>&1 || true
systemctl restart kaifan-api

for i in $(seq 1 30); do
  if curl -fsS --max-time 2 http://127.0.0.1:8090/api/health >/dev/null 2>&1; then break; fi
  sleep 0.5
done
if ! curl -fsS --max-time 3 http://127.0.0.1:8090/api/health >/dev/null 2>&1; then
  journalctl -u kaifan-api -n 80 --no-pager >&2 || true
  die "kaifan-api 未能在 8090 端口启动"
fi

# 7) Nginx：静态容器代理 + /api/ 反向代理（HTTPS）
if [ ! -s /etc/letsencrypt/live/8.138.98.67/fullchain.pem ] || [ ! -s /etc/letsencrypt/live/8.138.98.67/privkey.pem ]; then
  die "TLS 证书不存在：请先按 README 的 HTTPS 章节用 certbot 为 8.138.98.67 签发 IP 证书"
fi
openssl x509 -in /etc/letsencrypt/live/8.138.98.67/fullchain.pem -noout -checkend 3600 >/dev/null || die "TLS 证书已过期或 1 小时内将过期，请检查 certbot 续期"
log "安装 Nginx 配置..."
install -m 644 "$CLONE_DIR/deploy/aliyun/nginx-site.conf" "$NGINX_CONF"
ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/site
nginx -t >/dev/null 2>&1 || { nginx -t; die "Nginx 配置语法错误"; }
systemctl reload nginx 2>/dev/null || systemctl restart nginx

# 7.5) 定时巡检与每日备份（代码化管理，覆盖 /usr/local/bin 与 /etc/cron.d）
log "安装定时巡检与每日备份..."
install -m 755 "$CLONE_DIR/deploy/aliyun/backup-site.sh" /usr/local/bin/backup-site.sh
install -m 755 "$CLONE_DIR/deploy/aliyun/site-health.sh" /usr/local/bin/site-health.sh
install -m 644 "$CLONE_DIR/deploy/aliyun/site-backup.cron" /etc/cron.d/site-backup
install -m 644 "$CLONE_DIR/deploy/aliyun/site-health.cron" /etc/cron.d/site-health
chown root:root /usr/local/bin/backup-site.sh /usr/local/bin/site-health.sh /etc/cron.d/site-backup /etc/cron.d/site-health
chmod 644 /etc/cron.d/site-backup /etc/cron.d/site-health

# 8) 验证（HTTPS 静态、API、种子数据、404、HTTP→HTTPS、HSTS）
# Nginx reload 是异步的：新 worker 就绪前 /api/ 可能还会命中旧配置，因此短暂重试。
# 用 --resolve 把公网域名钉到本机，既验证了 TLS 证书与 SNI，又不怕回环 NAT。
TLS_CURL=(curl --resolve 8.138.98.67:443:127.0.0.1)
API_OK=0
for i in $(seq 1 20); do
  HEALTH_JSON=$("${TLS_CURL[@]}" -fsS --max-time 2 https://8.138.98.67/api/health 2>/dev/null || true)
  case "$HEALTH_JSON" in
    *'"db":"ok"'*) API_OK=1; break ;;
  esac
  sleep 0.5
done
[ "$API_OK" = "1" ] || die "通过 Nginx 的 HTTPS /api/health 验证失败（已重试 10 秒）"
HTTP_CODE=$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: 8.138.98.67' http://127.0.0.1/ || echo 000)
[ "$HTTP_CODE" = "301" ] || die "HTTP→HTTPS 跳转验证失败 HTTP=$HTTP_CODE"
REDIRECT_URL=$(curl -s -o /dev/null -w '%{redirect_url}' -H 'Host: 8.138.98.67' http://127.0.0.1/ || true)
case "$REDIRECT_URL" in https://8.138.98.67/*) ;; *) die "HTTP 跳转目标不正确: $REDIRECT_URL" ;; esac
HTTPS_CODE=$("${TLS_CURL[@]}" -sS -o /dev/null -w '%{http_code}' https://8.138.98.67/ || echo 000)
[ "$HTTPS_CODE" = "200" ] || die "HTTPS 首页验证失败 HTTP=$HTTPS_CODE"
HTTPS_HEADERS=$("${TLS_CURL[@]}" -sSI https://8.138.98.67/ || true)
grep -qi '^strict-transport-security:' <<<"$HTTPS_HEADERS" || die "HTTPS 响应缺少 HSTS 头"
HOME_HTML=$("${TLS_CURL[@]}" -fsS --max-time 5 https://8.138.98.67/ || true)
[ -n "$HOME_HTML" ] || die "首页内容为空"
grep -q 'id="city"' <<<"$HOME_HTML" || die "首页缺少广州罗盘区域"
"${TLS_CURL[@]}" -fsS --max-time 20 https://8.138.98.67/api/bootstrap | python3 -c '
import json, sys
d = json.load(sys.stdin)
assert d.get("ok") is True and d["stats"]["areas"] >= 26 and d["stats"]["venues"] >= 66
assert d["stats"]["dishes"] >= 736, "expected the expanded 736-dish catalog"
assert len(d["daily_dishes"]) >= 391, "expected the expanded daily pool"
print("bootstrap ok:", d["stats"], "daily:", len(d["daily_dishes"]))
' || die "bootstrap 数据验证失败"
"${TLS_CURL[@]}" -fsS --max-time 10 https://8.138.98.67/data/guangzhou.json | python3 -c '
import json, sys
d = json.load(sys.stdin)
assert len(d.get("areas", [])) >= 26 and len(d.get("venues", [])) >= 66
' || die "静态 fallback 数据不可访问"
CODE404=$("${TLS_CURL[@]}" -s -o /dev/null -w '%{http_code}' https://8.138.98.67/kaifan-this-page-does-not-exist || echo 000)
[ "$CODE404" = "404" ] || die "404 页面验证失败 HTTP=$CODE404"

IP=$(curl -s --max-time 4 ifconfig.me 2>/dev/null || true)
log "部署成功：commit=$COMMIT 访问地址=https://$IP/ （HTTPS /api/health、/api/bootstrap、HSTS、HTTP 跳转已通过）"
log "服务状态: $(systemctl is-active kaifan-api) · 数据库: $DB_PATH · 旧版备份: $APP_BACKUP_DIR/"
