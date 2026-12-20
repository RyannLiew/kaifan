#!/usr/bin/env bash
# 开饭 · 每日自动备份（cron 02:30）：
#   - 静态站 + Nginx/SSHD 配置 + 后端代码/systemd unit → /var/backups/site/site-*.tar.gz
#   - SQLite 在线一致性备份（sqlite3 backup API）→ /var/backups/kaifan/kaifan-db-daily-*.sqlite3
#   - sha256 + tar 完整性检查；保留 7 天
set -euo pipefail

BACKUP_DIR=/var/backups/site
DB_BACKUP_DIR=/var/backups/kaifan
DATE=$(date +%F_%H%M)
KEEP_DAYS=7

mkdir -p "$BACKUP_DIR" "$DB_BACKUP_DIR"
chmod 700 "$BACKUP_DIR" "$DB_BACKUP_DIR"

EXTRA=()
[ -d /opt/kaifan ] && EXTRA+=(opt/kaifan)
[ -f /etc/systemd/system/kaifan-api.service ] && EXTRA+=(etc/systemd/system/kaifan-api.service)

SITE_ARCHIVE="$BACKUP_DIR/site-$DATE.tar.gz"
tar -czf "$SITE_ARCHIVE" -C / var/www/site etc/nginx/sites-available etc/nginx/sites-enabled etc/ssh/sshd_config "${EXTRA[@]}"
chmod 600 "$SITE_ARCHIVE"
sha256sum "$SITE_ARCHIVE" > "$SITE_ARCHIVE.sha256"
chmod 600 "$SITE_ARCHIVE.sha256"

if ! tar -tzf "$SITE_ARCHIVE" > /dev/null 2>&1; then
  echo "[$(date '+%F %T')] FAIL 站点备份损坏"
  exit 1
fi

DB_FILE="$DB_BACKUP_DIR/kaifan-db-daily-$DATE.sqlite3"
python3 - "$DB_FILE" <<'PY'
import sqlite3, sys
src = sqlite3.connect('/var/lib/kaifan/kaifan.db')
dst = sqlite3.connect(sys.argv[1])
try:
    src.backup(dst)
    dst.execute('PRAGMA journal_mode=DELETE')
    ok = dst.execute('PRAGMA integrity_check').fetchone()[0]
finally:
    dst.close()
    src.close()
if ok != 'ok':
    raise SystemExit('integrity_check: ' + str(ok))
PY
chmod 600 "$DB_FILE"
sha256sum "$DB_FILE" > "$DB_FILE.sha256"
chmod 600 "$DB_FILE.sha256"

find "$BACKUP_DIR" -name "site-*.tar.gz" -mtime +$KEEP_DAYS -delete
find "$BACKUP_DIR" -name "site-*.sha256" -mtime +$KEEP_DAYS -delete
find "$DB_BACKUP_DIR" -name "kaifan-db-daily-*.sqlite3" -mtime +$KEEP_DAYS -delete
find "$DB_BACKUP_DIR" -name "kaifan-db-daily-*.sha256" -mtime +$KEEP_DAYS -delete

echo "[$(date '+%F %T')] OK   $(basename "$SITE_ARCHIVE") $(du -h "$SITE_ARCHIVE" | cut -f1)   $(basename "$DB_FILE") $(du -h "$DB_FILE" | cut -f1)"
