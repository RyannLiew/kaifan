#!/usr/bin/env bash
# 开饭 · 站点健康巡检（cron 每分钟一次）
# 检查：HTTP→HTTPS 跳转、HTTPS 首页、API 健康、TLS 证书剩余时间、静态容器、磁盘、内存
set -uo pipefail

LOG=/var/log/site-health.log
TS=$(date '+%F %T')
FAIL=0
MSG=""
CERT=/etc/letsencrypt/live/8.138.98.67/fullchain.pem
CURL_OPTS=(--resolve 8.138.98.67:443:127.0.0.1 --max-time 5)

CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H 'Host: 8.138.98.67' http://127.0.0.1/ || echo "000")
if [ "$CODE" != "301" ]; then FAIL=1; MSG="$MSG http=$CODE"; fi
REDIRECT=$(curl -s -o /dev/null -w '%{redirect_url}' --max-time 5 -H 'Host: 8.138.98.67' http://127.0.0.1/ || true)
if [ "$REDIRECT" != "https://8.138.98.67/" ]; then FAIL=1; MSG="$MSG redirect=$REDIRECT"; fi

HTTPS_CODE=$(curl "${CURL_OPTS[@]}" -s -o /dev/null -w '%{http_code}' https://8.138.98.67/ || echo "000")
if [ "$HTTPS_CODE" != "200" ]; then FAIL=1; MSG="$MSG https=$HTTPS_CODE"; fi

API_JSON=$(curl "${CURL_OPTS[@]}" -fsS https://8.138.98.67/api/health 2>/dev/null || true)
case "$API_JSON" in
  *'"db":"ok"'*) ;;
  *) FAIL=1; MSG="$MSG api=down" ;;
esac

CERT_UNTIL="?"
if [ -s "$CERT" ]; then
  NOT_AFTER=$(openssl x509 -in "$CERT" -noout -enddate 2>/dev/null | cut -d= -f2-)
  CERT_UNTIL=$(date -d "$NOT_AFTER" '+%m-%d %H:%M' 2>/dev/null || echo "?")
  if ! openssl x509 -in "$CERT" -noout -checkend 43200 >/dev/null 2>&1; then
    FAIL=1; MSG="$MSG cert_expiring"
  fi
else
  FAIL=1; MSG="$MSG cert_missing"
fi

RUNNING=$(docker inspect -f '{{.State.Running}}' site 2>/dev/null || echo "missing")
if [ "$RUNNING" != "true" ]; then FAIL=1; MSG="$MSG container=$RUNNING"; fi

DISK=$(df / | awk 'NR==2 {gsub("%","",$5); print $5}')
if [ "$DISK" -ge 80 ]; then FAIL=1; MSG="$MSG disk=${DISK}%"; fi

AVAIL=$(free -m | awk '/^Mem:/ {print $7}')
if [ "$AVAIL" -lt 100 ]; then FAIL=1; MSG="$MSG mem_avail=${AVAIL}MB"; fi

if [ "$FAIL" -eq 0 ]; then
  echo "$TS [OK] http=301 https=200 api=ok cert_until=$CERT_UNTIL container=running disk=${DISK}% mem_avail=${AVAIL}MB" >> "$LOG"
else
  echo "$TS [ALERT]$MSG" >> "$LOG"
fi

exit "$FAIL"
