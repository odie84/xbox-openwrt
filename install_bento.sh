#!/bin/sh
set -e
VER="0.1.0-r2"
GH="github.""com"
URL="https://${GH}/odie84/xbox-openwrt/releases/download/xbox-bento-${VER}/xbox-bento-${VER}_aarch64.tar.gz"
TMP_TAR="/tmp/xbox-bento-${VER}_aarch64.tar.gz"
TMP_EXT="/tmp/xbox-bento-extract"
TMP_BAK="/tmp/xbox-user-bak"

echo "=== Menginstal X-box Bento v${VER} ==="
if command -v apk >/dev/null 2>&1; then
  apk update
  apk add uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle nftables kmod-nft-tproxy kmod-nft-nat kmod-tun ip-full
elif command -v opkg >/dev/null 2>&1; then
  opkg update
  opkg install uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle nftables kmod-nft-tproxy kmod-nft-nat kmod-tun ip-full
fi

[ ! -e /usr/bin/php-cli ] && [ -x /usr/bin/php8-cli ] && ln -sf /usr/bin/php8-cli /usr/bin/php-cli

if uci -q get uhttpd.main >/dev/null 2>&1; then
  if ! uci -q get uhttpd.main.interpreter | grep -q "php-cgi"; then
    uci add_list uhttpd.main.interpreter=".php=/usr/bin/php-cgi"
  fi
  if ! uci -q get uhttpd.main.index_page | grep -q "index.php"; then
    uci add_list uhttpd.main.index_page="index.php"
  fi
  uci commit uhttpd
fi

if [ -f /etc/php.ini ]; then
  sed -i 's|^;*session.save_path.*|session.save_path = "/tmp"|' /etc/php.ini 2>/dev/null || true
fi

/etc/init.d/xbox stop 2>/dev/null || true
rm -rf "${TMP_BAK}" "${TMP_EXT}"
if [ -d /etc/xbox ]; then
  mkdir -p "${TMP_BAK}"
  [ -d /etc/xbox/profiles ] && cp -af /etc/xbox/profiles "${TMP_BAK}/"
  [ -d /etc/xbox/bin ] && cp -af /etc/xbox/bin "${TMP_BAK}/"
  [ -f /etc/xbox/setting.ini ] && cp -af /etc/xbox/setting.ini "${TMP_BAK}/"
  [ -f /etc/xbox/web_auth.json ] && cp -af /etc/xbox/web_auth.json "${TMP_BAK}/"
fi

rm -rf /www/xbox /www/xbox-bento /etc/xbox

curl -fL "${URL}" -o "${TMP_TAR}" || wget -O "${TMP_TAR}" "${URL}"
mkdir -p "${TMP_EXT}"
tar -xzf "${TMP_TAR}" -C "${TMP_EXT}"
cp -af "${TMP_EXT}/www/." /www/
cp -af "${TMP_EXT}/etc/." /etc/

if [ -d "${TMP_BAK}" ]; then
  [ -d "${TMP_BAK}/profiles" ] && cp -af "${TMP_BAK}/profiles/." /etc/xbox/profiles/
  [ -d "${TMP_BAK}/bin" ] && cp -af "${TMP_BAK}/bin/." /etc/xbox/bin/
  [ -f "${TMP_BAK}/setting.ini" ] && cp -af "${TMP_BAK}/setting.ini" /etc/xbox/setting.ini
  [ -f "${TMP_BAK}/web_auth.json" ] && cp -af "${TMP_BAK}/web_auth.json" /etc/xbox/web_auth.json
  rm -rf "${TMP_BAK}"
fi

rm -rf "${TMP_TAR}" "${TMP_EXT}"
mkdir -p /etc/hotplug.d/iface
ln -sf /etc/xbox/scripts/hotplug /etc/hotplug.d/iface/99-xbox
chmod +x /etc/init.d/xbox /etc/xbox/scripts/* /etc/xbox/bin/* 2>/dev/null || true

/etc/init.d/uhttpd enable && /etc/init.d/uhttpd restart
/etc/init.d/xbox enable && /etc/init.d/xbox start

LAN_IP=$(uci -q get network.lan.ipaddr 2>/dev/null | cut -d'/' -f1 || echo "192.168.1.1")
echo "=== Instalasi Selesai! Buka http://${LAN_IP}/xbox-bento/ ==="
