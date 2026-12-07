# X-box OpenWrt

**X-box** adalah antarmuka manajemen *transparent proxy* berbasis web untuk router OpenWrt yang mendukung inti **Sing-box (1.12+)** dan **Mihomo** dengan konfigurasi firewall `nftables` atomik.

---

## Varian Antarmuka (Edition)

Repositori ini menyediakan dua pilihan tampilan antarmuka web yang menggunakan mesin backend dan skrip sistem yang sama:

| Fitur | X-box Classic | X-box Bento |
| :--- | :--- | :--- |
| **Direktori Web** | `/www/xbox/` | `/www/xbox-bento/` |
| **Alamat Akses** | `http://<IP-Router>/xbox/` | `http://<IP-Router>/xbox-bento/` |
| **Gaya Tata Letak** | Klasik & Ringkas (Bootstrap 5) | Bento Grid Modular (Kartu Modern) |
| **Tag Rilis GitHub** | `xbox-x.x.x` | `xbox-bento-x.x.x` |
| **Inti Proxy** | Sing-box & Mihomo | Sing-box & Mihomo |

---

## Fitur Utama

* **Dual Core Support:** Beralih dengan mudah antara **Sing-box** (`.json`) dan **Mihomo** (`.yaml`).
* **Multi Network Mode:** Mendukung mode `TProxy`, `TUN`, `Enhance` (Redirect + TProxy), `Mixed` (Redirect + TUN), dan `Redirect`.
* **Built-in Config Converter:** Mengonversi link `vmess://`, `vless://` (termasuk Reality), `trojan://`, `ss://`, `hysteria2://`, Base64, dan URL subscription menjadi konfigurasi penuh.
* **Ace Code Editor:** Penyunting konfigurasi langsung di browser dengan dukungan tema terang/gelap dan *code folding*.
* **Ramah Penyimpanan Flash:** Menggunakan RAM (`/tmp/xbox-run`) untuk file runtime dan log agar penyimpanan internal router tetap awet.
* **Manajemen Sistem Terintegrasi:** Pembaruan core langsung dari rilis resmi, *Bypass IP* perangkat LAN, *Backup & Restore*, serta *Hotplug Auto-Renew*.

---

## Cara Instalasi

### 1. X-box Classic (`/www/xbox/`)
Jalankan perintah berikut melalui terminal SSH router OpenWrt Anda:

```sh
wget -O /tmp/install.sh https://raw.githubusercontent.com/odie84/xbox-openwrt/main/install.sh && sh /tmp/install.sh
```

Setelah selesai, buka browser dan akses:
* **URL:** `http://192.168.1`
* **Password Bawaan:** `admin`

### 2. X-box Bento (`/www/xbox-bento/`)
Jalankan perintah berikut melalui terminal SSH router OpenWrt Anda:

```sh
wget -O /tmp/install_bento.sh https://raw.githubusercontent.com/odie84/xbox-openwrt/main/install_bento.sh && sh /tmp/install_bento.sh
```

Setelah selesai, buka browser dan akses:
* **URL:** `http://192.168.1`
* **Password Bawaan:** `admin`

---

## Cara Menghapus (Uninstall)

```sh
wget -O /tmp/uninstall.sh https://raw.githubusercontent.com/odie84/xbox-openwrt/main/uninstall.sh && sh /tmp/uninstall.sh
```
