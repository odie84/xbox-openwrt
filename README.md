# X-box for OpenWrt

Web control panel ringan berbasis **Bento UI** dan **Classic UI** untuk menjalankan proxy **Sing-box** dan **Mihomo** di router/STB OpenWrt dengan dukungan firewall `nftables` (TProxy, Redirect, TUN, Enhance, Mixed).

---

## Fitur Utama

* **Dual Web Interface:** Tampilan modern **X-box Bento** (`/xbox-bento/`) dan tampilan klasik (`/xbox/`).
* **Multi-Core Engine:** Mendukung **Sing-box** (`.json`) dan **Mihomo** (`.yaml`) lengkap dengan *editor* kode terintegrasi dan *auto-mirror*.
* **Built-in Link & Subscription Converter:** Konversi langsung link (`vmess://`, `vless://`, `trojan://`, `ss://`, `hysteria2://`, `tuic://`, `wireguard://`), Base64, maupun URL *subscription* ke konfigurasi Sing-box / Mihomo.
* **Atomic `nftables` Firewall:** Mode **TProxy**, **Enhance** (TCP Redirect + UDP TProxy), **Mixed** (TCP Redirect + UDP TUN), **Redirect**, dan **TUN**.
* **One-Click Updater (3-Status):** Pengecekan versi dan pembaruan 1-klik untuk biner **Sing-box**, **Mihomo**, maupun aplikasi **X-box** langsung dari Web UI tanpa menghapus profil VPN.
* **Per-Device LAN Bypass & Hotplug Auto-Renew:** Pengecualian IP perangkat lokal (STB, CCTV, Konsol) dan penyegaran *routing* otomatis saat WAN terhubung ulang.

---

## Persyaratan Paket OpenWrt

Sebelum memasang X-box (atau jika memasang secara manual), pastikan paket-paket berikut sudah terinstal di OpenWrt Anda:

| Kategori | Nama Paket | Fungsi |
| :--- | :--- | :--- |
| **PHP Runtime** | `php8`, `php8-cgi`, `php8-cli` | Menjalankan Web UI & skrip backend |
| **Modul PHP** | `php8-mod-curl`, `php8-mod-session` | Koneksi API GitHub/Subscription & login sesi |
| **Modul Kernel** | `kmod-nft-tproxy`, `kmod-tun` | Dukungan *transparent proxy* (TProxy) & antarmuka TUN |
| **Jaringan & SSL** | `curl`, `ca-bundle`, `ip-full` | Mengunduh *core*, verifikasi HTTPS, & *policy routing* |
| **Web Server** | `uhttpd` | Melayani halaman panel web (bawaan OpenWrt) |

### Instalasi Paket Dependensi Manual

* **OpenWrt 21.02 / 22.03 / 23.05 / 24.10 (`opkg`):**
  ```sh
  opkg update
  opkg install php8 php8-cgi php8-cli php8-mod-curl php8-mod-session kmod-nft-tproxy kmod-tun uhttpd uhttpd-mod-ubus curl ca-bundle ip-full
  ```

* **OpenWrt 25.x / Snapshot (`apk`):**
  ```sh
  apk update
  apk add php8 php8-cgi php8-cli php8-mod-curl php8-mod-session kmod-nft-tproxy kmod-tun uhttpd uhttpd-mod-ubus curl ca-bundle ip-full
  ```

---

## Instalasi Otomatis (1-Baris)

Skrip `install.sh` akan otomatis mendeteksi arsitektur CPU (`aarch64`), memasang seluruh paket dependensi di atas, mengunduh Web UI X-box, serta mengunduh biner **Sing-box** dan **Mihomo**:

```sh
wget -qO- https://raw.githubusercontent.com/odie84/xbox-openwrt/main/install.sh | sh
```

Setelah selesai, buka panel melalui browser:
* **Bento UI (Modern):** `http://<IP-ROUTER>/xbox-bento/`
* **Classic UI:** `http://<IP-ROUTER>/xbox/`
* **Password Default:** `admin` *(segera ubah melalui menu **System Settings -> Change Password**)*

---

## Uninstall (Hapus Instalasi)

Untuk menghentikan layanan dan menghapus seluruh file **X-box** (Web UI, skrip, profil, dan aturan *firewall*) secara bersih tanpa menghapus paket sistem OpenWrt (`php8`, `uhttpd`, dll.):

```sh
/etc/init.d/xbox stop 2>/dev/null || true
/etc/init.d/xbox disable 2>/dev/null || true
nft delete table inet xbox 2>/dev/null || true
rm -rf /etc/init.d/xbox /etc/hotplug.d/iface/99-xbox /etc/xbox /www/xbox /www/xbox-bento
```
