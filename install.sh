#!/bin/sh
set -e
VER="0.1.1-r7"
GH="github.""com"
URL="https://${GH}/odie84/xbox-openwrt/releases/download/xbox-${VER}/xbox-${VER}_aarch64.tar.gz"
TMP_TAR="/tmp/xbox-${VER}_aarch64.tar.gz"
TMP_EXT="/tmp/xbox-extract"
TMP_BAK="/tmp/xbox-user-bak"

echo "=== Menginstal X-box v${VER} ==="
if command -v apk >/dev/null 2>&1; then
  apk update
  apk add uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle nftables kmod-nft-tproxy kmod-nft-nat kmod-tun ip-full
elif command -v opkg >/dev/null 2>&1; then
  opkg update
  opkg install uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle nftables kmod-nft-tproxy kmod-nft-nat kmod-tun ip-full
fi

[ ! -e /usr/bin/php-cli ] && [ -x /usr/bin/php8-cli ] && ln -sf /usr/bin/php8-cli /usr/bin/php-cli
[ ! -e /usr/sbin/ip ] && [ -x /usr/libexec/ip-full ] && ln -sf /usr/libexec/ip-full /usr/sbin/ip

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
  [ -f /etc/xbox/bypass_ips.txt ] && cp -af /etc/xbox/bypass_ips.txt "${TMP_BAK}/"
fi

rm -rf /www/xbox /www/xbox-bento /etc/xbox

curl -fL --retry 3 --http1.1 "${URL}" -o "${TMP_TAR}" || wget -O "${TMP_TAR}" "${URL}"
mkdir -p "${TMP_EXT}"
tar -xzf "${TMP_TAR}" -C "${TMP_EXT}"
cp -af "${TMP_EXT}/www/." /www/
cp -af "${TMP_EXT}/etc/." /etc/

if [ -d "${TMP_BAK}" ]; then
  [ -d "${TMP_BAK}/profiles" ] && cp -af "${TMP_BAK}/profiles/." /etc/xbox/profiles/
  if [ -d "${TMP_BAK}/bin" ]; then
    for b in "${TMP_BAK}/bin/"*; do
      [ -f "$b" ] && [ ! -f "/etc/xbox/bin/$(basename "$b")" ] && cp -af "$b" /etc/xbox/bin/
    done
  fi
  [ -f "${TMP_BAK}/setting.ini" ] && cp -af "${TMP_BAK}/setting.ini" /etc/xbox/setting.ini
  [ -f "${TMP_BAK}/web_auth.json" ] && cp -af "${TMP_BAK}/web_auth.json" /etc/xbox/web_auth.json
  [ -f "${TMP_BAK}/bypass_ips.txt" ] && cp -af "${TMP_BAK}/bypass_ips.txt" /etc/xbox/bypass_ips.txt
  rm -rf "${TMP_BAK}"
fi

rm -rf "${TMP_TAR}" "${TMP_EXT}"
mkdir -p /etc/hotplug.d/iface /etc/xbox/run/state /etc/xbox/mihomo/rule_providers /etc/xbox/sing-box/rules /etc/xbox/xray /etc/xbox/profiles/xray/template /etc/xbox/meow /etc/xbox/profiles/meow/template
[ ! -f /etc/hotplug.d/iface/99-xbox ] && ln -sf /etc/xbox/scripts/hotplug /etc/hotplug.d/iface/99-xbox
chmod +x /etc/init.d/xbox /etc/xbox/scripts/* /etc/xbox/bin/* /etc/hotplug.d/iface/99-xbox 2>/dev/null || true

if [ ! -f /etc/xbox/setting.ini ]; then
  cat << 'INI' > /etc/xbox/setting.ini
bin_list="sing-box sing-box-ebpf mihomo xray meow"
profile_sing-box="default"
profile_mihomo="default"
bin_name="sing-box"
watchdog_enabled="false"
block_doh="true"

bin_dir="/etc/xbox/bin"
bin_path="${bin_dir}/${bin_name}"

box_dir="/etc/xbox"
settings="${box_dir}/setting.ini"
box_run="${box_dir}/run"
box_pid="${box_run}/${bin_name}.pid"
bin_log="${box_run}/${bin_name}.log"
box_log="${box_run}/runs.log"
run_state="${box_run}/state"

network_mode="tproxy"
tproxy_port="9898"
redir_port="9797"

box_user_group="root:root"
auto_modify_config="true"
quic="disable"
mihomo_dns_forward="enable"
mihomo_enhanced_mode="redir-host"
proxy_mode="core"
ipv6="false"
hotplug_enabled="true"

proxy_tcp="true"
proxy_udp="true"

name_mihomo_config="config.yaml"
mihomo_config="${box_dir}/mihomo/${name_mihomo_config}"

name_sing_config="config.json"
sing_config="${box_dir}/sing-box/${name_sing_config}"

lan_bridge="br-lan"
routing_mark="0x29A"
proxy_fwmark="0x1000000"
proxy_route_table="2024"
pref="32765"
bypass_ips=""
INI
  chmod 644 /etc/xbox/setting.ini
fi

/etc/init.d/cron enable >/dev/null 2>&1 && /etc/init.d/cron start >/dev/null 2>&1 || true
/etc/init.d/uhttpd enable && /etc/init.d/uhttpd restart
/etc/init.d/xbox enable && /etc/init.d/xbox start

LAN_IP=$(uci -q get network.lan.ipaddr 2>/dev/null | cut -d'/' -f1 || echo "192.168.1.1")
echo "=== Instalasi Selesai! Buka http://${LAN_IP}/xbox/ ==="
