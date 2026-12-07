#!/bin/sh
set -e

echo "=== Menghapus X-box Transparent Proxy Manager ==="
/etc/init.d/xbox stop >/dev/null 2>&1 || true
/etc/init.d/xbox disable >/dev/null 2>&1 || true

nft delete table inet x-box >/dev/null 2>&1 || true
rm -f /etc/hotplug.d/iface/99-xbox /etc/init.d/xbox /tmp/xbox.log
rm -rf /www/xbox /www/xbox-bento /etc/xbox /tmp/xbox-run

echo "=== X-box berhasil dihapus sepenuhnya! ==="
