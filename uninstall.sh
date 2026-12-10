#!/bin/sh
set -e

echo "=== Menghapus X-box Transparent Proxy Manager ==="
/etc/init.d/xbox stop >/dev/null 2>&1 || true
/etc/init.d/xbox disable >/dev/null 2>&1 || true

if [ -f /etc/crontabs/root ]; then
  sed -i '\|/etc/xbox/scripts/watchdog.sh|d' /etc/crontabs/root
  /etc/init.d/cron reload >/dev/null 2>&1 || true
fi

if uci -q get firewall.xbox_tun >/dev/null 2>&1; then
  uci -q delete firewall.xbox_lan_tun
  uci -q delete firewall.xbox_tun
  uci commit firewall
  /etc/init.d/firewall restart >/dev/null 2>&1 || true
fi

nft delete table inet x-box >/dev/null 2>&1 || true
rm -f /etc/hotplug.d/iface/99-xbox /etc/init.d/xbox /tmp/xbox.log /tmp/xbox_hotplug.last /tmp/xbox_wd_fail
rm -rf /www/xbox /www/xbox-bento /etc/xbox /tmp/xbox-run

echo "=== X-box berhasil dihapus sepenuhnya! ==="
