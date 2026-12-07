#!/bin/sh
/etc/init.d/xbox stop >/dev/null 2>&1 || true
/etc/init.d/xbox disable >/dev/null 2>&1 || true
nft delete table inet x-box >/dev/null 2>&1 || true
rm -f /etc/hotplug.d/iface/99-xbox /tmp/xbox.log
rm -rf /tmp/xbox-run
exit 0

