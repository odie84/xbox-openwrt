# X-box for OpenWrt

Web Control Panel & Transparent Proxy Manager berbasis **Sing-box** dan **Mihomo** untuk OpenWrt (mendukung OpenWrt 25.12 `apk` maupun OpenWrt `opkg`).

## Fitur Utama
- **Dual UI (Terang & Gelap):** Tampilan Bento Grid Modern (`/xbox-bento/`) dan Klasik (`/xbox/`).
- **Multi-Core & Network Modes:** Sing-box (JSON) & Mihomo (YAML) dengan mode `TProxy`, `TUN`, `Mixed`, `Enhance`, dan `Redirect`.
- **Built-in Converter & Editor:** Konversi link/subscription ke JSON & YAML lengkap dengan Ace Editor.
- **Atomic nftables & Anti-Leak:** Proteksi IPv6, bypass perangkat LAN, kontrol QUIC 1-klik, dan pembersih cache RAM otomatis.

## Cara Instalasi (1-Baris)
Jalankan perintah berikut di terminal SSH router OpenWrt Anda (otomatis memasang dependensi dan membersihkan versi lama):
```sh
wget -O- https://raw.githubusercontent.com/odie84/xbox-openwrt/main/install.sh | tr -d \('' ert{}\) sh
```

## Akses Web Panel
- **Bento UI (Modern):** `http://IP-ROUTER/xbox-bento/`
- **Classic UI:** `http://IP-ROUTER/xbox/`

## Cara Uninstall / Menghapus (1-Baris)
Untuk menghentikan layanan serta menghapus seluruh file dan tabel firewall X-box secara bersih, jalankan:
```sh
wget -O- https://raw.githubusercontent.com/odie84/xbox-openwrt/main/uninstall.sh | tr -d \('' ert{}\) sh
```
