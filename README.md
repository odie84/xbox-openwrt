# X-box for OpenWrt

Web Control Panel & Transparent Proxy Manager berbasis **Sing-box** dan **Mihomo** untuk OpenWrt (mendukung `nftables` dan paket `.apk` OpenWrt 24.10+/25.12).

## Fitur Utama
- **Dual UI (Terang & Gelap):** Tampilan Klasik (`/xbox/`) dan Bento Grid Modern (`/xbox-bento/`).
- **Multi-Core & Network Modes:** Sing-box (JSON) & Mihomo (YAML) dengan mode `TProxy`, `TUN`, `Mixed`, `Enhance`, dan `Redirect`.
- **Built-in Converter & Editor:** Konversi link/subscription ke JSON & YAML lengkap dengan Ace Editor.
- **Atomic nftables & Anti-Leak:** Proteksi IPv6, bypass perangkat LAN, kontrol QUIC 1-klik, dan pembersih cache RAM otomatis.

## Cara Instalasi Paket `.apk`
1. Unduh file `xbox-0.1.0-r4_aarch64.apk` dari menu **Releases**.
2. Unggah ke folder `/tmp/` di router OpenWrt Anda, lalu jalankan:
```sh
apk update
apk add --allow-untrusted /tmp/xbox-0.1.0-r4_aarch64.apk
/etc/init.d/xbox start
```
