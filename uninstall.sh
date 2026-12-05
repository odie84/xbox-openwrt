#!/bin/sh
echo "=== Menghapus X-box dari OpenWrt ==="
/etc/init.d/xbox stop 2>/dev/null || true
/etc/init.d/xbox disable 2>/dev/null || true
rm -f /etc/init.d/xbox /etc/hotplug.d/iface/99-xbox
rm -rf /www/xbox /www/xbox-bento /etc/xbox
nft delete table inet xbox 2>/dev/null || true
echo "=== X-box berhasil dihapus bersih! ==="
