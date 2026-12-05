#!/bin/sh
set -e

PKG_NAME="xbox"
PKG_VER="${1:-0.1.0-r1}"
PKG_ARCH=$(apk --print-arch 2>/dev/null || uname -m)
STAGE="/tmp/xbox_apk_stage"
CTRL_DIR="${STAGE}/ctrl"
DATA_DIR="${STAGE}/data"
OUT_APK="/root/${PKG_NAME}-${PKG_VER}_${PKG_ARCH}.apk"

echo "=== Membangun Paket ${PKG_NAME} v${PKG_VER} (${PKG_ARCH}) ==="
rm -rf "${STAGE}"
mkdir -p "${CTRL_DIR}" "${DATA_DIR}/www" "${DATA_DIR}/etc/init.d" "${DATA_DIR}/etc/hotplug.d/iface"

echo "[1/4] Menyalin Web Panel (/www/xbox)..."
cp -a /www/xbox "${DATA_DIR}/www/"
[ -d /www/xbox-bento ] && cp -a /www/xbox-bento "${DATA_DIR}/www/"

echo "[2/4] Menyalin Konfigurasi, Rules, Skrip & Binary (/etc/xbox)..."
mkdir -p "${DATA_DIR}/etc/xbox"
tar -cf - \
  --exclude='xbox/run/*' \
  --exclude='*.db' \
  --exclude='*.bak' \
  -C /etc xbox | tar -xf - -C "${DATA_DIR}/etc/"
mkdir -p "${DATA_DIR}/etc/xbox/run/state"

[ -f /etc/init.d/xbox ] && cp -a /etc/init.d/xbox "${DATA_DIR}/etc/init.d/"
for hp in /etc/hotplug.d/iface/*xbox*; do
  [ -e "$hp" ] && cp -a "$hp" "${DATA_DIR}/etc/hotplug.d/iface/"
done
if [ ! -e "${DATA_DIR}/etc/hotplug.d/iface/99-xbox" ]; then
  ln -sf /etc/xbox/scripts/hotplug "${DATA_DIR}/etc/hotplug.d/iface/99-xbox"
fi

echo "[3/4] Menyusun Metadata .PKGINFO & Skrip Pasca-Instalasi..."
BUILD_DATE=$(date +%s)
INST_SIZE=$(du -sb "${DATA_DIR}" 2>/dev/null | awk '{print $1}' || du -sk "${DATA_DIR}" | awk '{print $1 * 1024}')

cat << PKG > "${CTRL_DIR}/.PKGINFO"
pkgname = ${PKG_NAME}
pkgver = ${PKG_VER}
pkgdesc = X-box Transparent Proxy Manager (Sing-box & Mihomo) for OpenWrt
url = http://localhost/xbox/
builddate = ${BUILD_DATE}
packager = root@Minix
size = ${INST_SIZE}
arch = ${PKG_ARCH}
license = MIT
depend = php8
depend = php8-cli
depend = php8-cgi
depend = php8-mod-session
depend = php8-mod-curl
depend = nftables
depend = kmod-nft-tproxy
depend = kmod-nft-nat
depend = kmod-tun
depend = curl
depend = ca-bundle
PKG

cat << 'POST' > "${CTRL_DIR}/.post-install"
#!/bin/sh
chmod +x /etc/init.d/xbox /etc/xbox/scripts/* /etc/xbox/bin/* 2>/dev/null || true
mkdir -p /etc/xbox/run/state /etc/hotplug.d/iface
ln -sf /etc/xbox/scripts/hotplug /etc/hotplug.d/iface/99-xbox 2>/dev/null || true

if command -v uci >/dev/null 2>&1 && uci -q get uhttpd.main >/dev/null 2>&1; then
  if ! uci -q get uhttpd.main.interpreter | grep -q "php-cgi"; then
    uci add_list uhttpd.main.interpreter='.php=/usr/bin/php-cgi'
  fi
  if ! uci -q get uhttpd.main.index_page | grep -q "index.php"; then
    uci add_list uhttpd.main.index_page='index.php'
  fi
  uci commit uhttpd
  /etc/init.d/uhttpd restart >/dev/null 2>&1 || true
fi

if [ -f /etc/php.ini ]; then
  sed -i 's|^;*session.save_path.*|session.save_path = "/tmp"|' /etc/php.ini 2>/dev/null || true
fi

/etc/init.d/xbox enable >/dev/null 2>&1 || true
LAN_IP=$(uci -q get network.lan.ipaddr 2>/dev/null || echo "192.168.1.1")
echo "===================================================="
echo " X-box berhasil terpasang!"
echo " Akses Web Panel: http://${LAN_IP}/xbox/"
echo " Jalankan Layanan : /etc/init.d/xbox start"
echo "===================================================="
exit 0
POST

cat << 'PRE' > "${CTRL_DIR}/.pre-deinstall"
#!/bin/sh
/etc/init.d/xbox stop >/dev/null 2>&1 || true
/etc/init.d/xbox disable >/dev/null 2>&1 || true
nft delete table inet x-box >/dev/null 2>&1 || true
rm -f /etc/hotplug.d/iface/99-xbox
exit 0
PRE

chmod 0755 "${CTRL_DIR}/.post-install" "${CTRL_DIR}/.pre-deinstall"

echo "[4/4] Menggabungkan Stream Control & Data menjadi .apk..."
tar -czf "${STAGE}/control.tar.gz" -C "${CTRL_DIR}" .PKGINFO .post-install .pre-deinstall
tar -czf "${STAGE}/data.tar.gz" -C "${DATA_DIR}" .
cat "${STAGE}/control.tar.gz" "${STAGE}/data.tar.gz" > "${OUT_APK}"

rm -rf "${STAGE}"
echo "=== SELESAI ==="
ls -lh "${OUT_APK}"
