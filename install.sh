#!/bin/sh
set -e
VER="0.1.0-r5"
URL="https://github.com/odie84/xbox-openwrt/releases/download/xbox-${VER}/xbox-${VER}_aarch64.tar.gz"
TMP_TAR="/tmp/xbox-${VER}_aarch64.tar.gz"

echo "=== Menginstal X-box v${VER} ==="
if command -v apk >/dev/null 2>&1; then
  apk update
  apk add uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle kmod-nft-tproxy kmod-tun ip-full
elif command -v opkg >/dev/null 2>&1; then
  opkg update
  opkg install uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle kmod-nft-tproxy kmod-tun ip-full
fi

# Pastikan interpreter .php terdaftar di uhttpd
if ! uci -q get uhttpd.main.interpreter | grep -q "php-cgi"; then
  uci add_list uhttpd.main.interpreter=".php=/usr/bin/php-cgi"
  uci commit uhttpd
fi

wget -O "${TMP_TAR}" "${URL}" || curl -fL "${URL}" -o "${TMP_TAR}"
tar -xzf "${TMP_TAR}" -C /
rm -f "${TMP_TAR}"

chmod +x /etc/init.d/xbox /etc/xbox/scripts/* /etc/xbox/bin/* 2>/dev/null || true
/etc/init.d/uhttpd enable && /etc/init.d/uhttpd restart
/etc/init.d/xbox enable && /etc/init.d/xbox start
echo "=== Instalasi Selesai! Buka http://$(uci get network.lan.ipaddr 2>/dev/null | cut -d/ -f1 || echo 192.168.1.1)/xbox-bento/ ==="
