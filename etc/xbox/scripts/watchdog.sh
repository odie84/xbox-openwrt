#!/bin/sh
WD_EN=$(grep -iE '^[[:space:]]*watchdog_enabled=' /etc/xbox/setting.ini 2>/dev/null | tail -n1 | cut -d'=' -f2- | tr -d '"'\'' ')
[ "$WD_EN" != "true" ] && [ "$WD_EN" != "1" ] && exit 0

XB_ACTIVE=0
for pf in /etc/xbox/run/*.pid; do
  if [ -f "$pf" ] && kill -0 "$(cat "$pf" 2>/dev/null)" 2>/dev/null; then
    XB_ACTIVE=1
  fi
done
[ "$XB_ACTIVE" -eq 0 ] && exit 0

FAIL_FILE="/tmp/xbox_wd_fail"
FAILS=$(cat "$FAIL_FILE" 2>/dev/null || echo 0)

TEST_URL="http://gstatic.com"
CODE=$(curl -4 -s -o /dev/null -w '%{http_code}' -m 5 -x http://127.0.0.1:7890 "$TEST_URL" 2>/dev/null)

if [ "$CODE" = "204" ] || [ "$CODE" = "200" ] || [ "$CODE" = "301" ] || [ "$CODE" = "302" ]; then
  [ "$FAILS" -gt 0 ] && rm -f "$FAIL_FILE"
  exit 0
fi

FAILS=$((FAILS + 1))
echo "$FAILS" > "$FAIL_FILE"

if [ "$FAILS" -ge 3 ]; then
  rm -f "$FAIL_FILE"
  logger -t XBOX-WATCHDOG "Koneksi terputus 3x berturut-turut. Merestart layanan X-box..."
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Warn: Watchdog mendeteksi koneksi macet, merestart layanan..." >> /etc/xbox/run/runs.log
  /etc/init.d/xbox restart >/dev/null 2>&1
fi
