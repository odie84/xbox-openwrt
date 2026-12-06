#!/bin/sh
set -e
VER="0.1.1-r1"
URL="https://github.com/odie84/xbox-openwrt/releases/download/xbox-${VER}/xbox-${VER}_aarch64.tar.gz"
TMP_TAR="/tmp/xbox-${VER}_aarch64.tar.gz"
TMP_EXT="/tmp/xbox-extract"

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

# Hentikan layanan lama & bersihkan folder instalasi sebelumnya
/etc/init.d/xbox stop 2>/dev/null || true
rm -rf /www/xbox /www/xbox-bento /etc/xbox "${TMP_EXT}"

# Unduh & ekstrak ke folder sementara agar izin folder sistem (/) tetap aman
wget -O "${TMP_TAR}" "${URL}" || curl -fL "${URL}" -o "${TMP_TAR}"
mkdir -p "${TMP_EXT}"
tar -xzf "${TMP_TAR}" -C "${TMP_EXT}"
cp -af "${TMP_EXT}/www/." /www/
cp -af "${TMP_EXT}/etc/." /etc/
rm -rf "${TMP_TAR}" "${TMP_EXT}"

chmod +x /etc/init.d/xbox /etc/xbox/scripts/* /etc/xbox/bin/* 2>/dev/null || true
/etc/init.d/uhttpd enable && /etc/init.d/uhttpd restart
/etc/init.d/xbox enable && /etc/init.d/xbox start
echo "=== Instalasi Selesai! Buka http://$(uci get network.lan.ipaddr 2>/dev/null | cut -d'/' -f1 || echo 192.168.1.1)/xbox-bento/ ==="
