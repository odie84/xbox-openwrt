# X-box OpenWrt

**X-box** adalah antarmuka manajemen *transparent proxy* berbasis web untuk router OpenWrt yang mendukung inti **Sing-box (1.12+)** dan **Mihomo** dengan konfigurasi firewall `nftables` atomik.

---

## Varian Antarmuka (Edition)

| Fitur | X-box Classic (Aktif) | X-box Bento (Arsip / Legacy) |
| :--- | :--- | :--- |
| **Status Pengembangan** | **Aktif (v0.1.1-r8)** | Diarsipkan (Tidak ada pembaruan baru) |
| **Direktori Web** | `/www/xbox/` | `/www/xbox-bento/` |
| **Alamat Akses** | `http://<IP-Router>/xbox/` | `http://<IP-Router>/xbox-bento/` |
| **Tag Rilis GitHub** | `xbox-0.1.1-r8` | `xbox-bento-0.1.0-r2` |
| **Inti Proxy** | Sing-box & Mihomo | Sing-box & Mihomo |

---

## Fitur Utama (X-box Classic)

* **Multi Core Engine (All-in-One XHTTP + eBPF + OneRing v2):** Mendukung **Sing-box** (`.json`), **Mihomo** (`.yaml`), **Xray-core** (`.json`), **Xray-Onering**, dan **Meow** (`.yaml` berbasis Rust) dengan akselerasi kernel `cgroup + tcx` (*Zero-NFT*), transport **XHTTP**, dan injeksi SNI **OneRing v2** lengkap dengan pembaruan biner otomatis (*Core Updater*) serta *Unified Real-Time Log Viewer*.
* **Multi Network & DNS Mode:** Mendukung mode akselerasi **`eBPF` (`cgroup + tcx` Zero-NFT)**, `TProxy`, `TUN`, `Enhance` (Redirect + TProxy), `Mixed` (Redirect + TUN), dan `Redirect` dengan mode DNS `Redir-Host` maupun `Fake-IP`.
* **Built-in Config & Subscription Converter:** Mengonversi link `vmess://`, `vless://` (termasuk Reality), `trojan://`, `ss://`, `hysteria2://`, `tuic://`, serta transport `ws`, `grpc`, `httpupgrade`, Base64, dan URL *subscription* menjadi konfigurasi penuh dengan fitur *Custom Tag*, *Custom SNI Wildcard*, serta pemisahan rute **Google** & **Region**.
* **Two-Way Rule-Set Converter (`.srs` &harr; `.mrs`):** Konversi dua arah antara format biner rule-set Sing-box dan Mihomo langsung dari antarmuka web.
* **Ace Code Editor & Profile Manager:** Penyunting, pemuat, dan penghapus profil konfigurasi langsung di browser dengan dukungan tema terang/gelap (*Dark/Light Mode*).
* **Keamanan & Stabilitas Otomatis:** Dilengkapi sakelar cepat *Block QUIC*, *Block Public DoH*, kontrol *IPv6*, *Bypass IP* perangkat LAN, *Hotplug Auto-Renew* (anti-spam *debounce*), serta *Connection Watchdog* (auto-heal saat koneksi terputus).
* **Ramah Penyimpanan & Pembaruan 1-Klik:** Mengunduh pembaruan Web UI maupun biner core langsung di `/tmp` (RAM) melalui proxy lokal atau jalur langsung.

---

## Cara Instalasi

### 1. Otomatis via Skrip (Direkomendasikan untuk OpenWrt 24.10+ `apk` maupun 23.05 `opkg`)
Jalankan perintah berikut melalui terminal SSH router OpenWrt Anda:

```sh
wget -O /tmp/install.sh https://raw.githubusercontent.com/odie84/xbox-openwrt/main/install.sh && sh /tmp/install.sh
```

### 2. Manual via Paket `.ipk` (Khusus OpenWrt 23.05 ke bawah / `opkg`)

#### A. Pasang Paket Dependensi Wajib Terlebih Dahulu
Sebelum memasang file `.ipk` atau `.apk` secara manual, pastikan paket pendukung berikut sudah terpasang di router:

* **OpenWrt 23.05 / `opkg`:**
  ```sh
  opkg update && opkg install uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle nftables kmod-nft-tproxy kmod-nft-nat kmod-tun ip-full
  ```
* **OpenWrt 24.10+ / `apk`:**
  ```sh
  apk update && apk add uhttpd uhttpd-mod-ubus php8 php8-cgi php8-cli php8-mod-session php8-mod-curl curl ca-bundle nftables kmod-nft-tproxy kmod-nft-nat kmod-tun ip-full
  ```

#### B. Pasang Paket X-box (`aarch64_generic`)
Unduh file `.ipk` atau `.apk` dari halaman [GitHub Releases](https://github.com), lalu jalankan:

* **Via `opkg` (`.ipk`) atau menu LuCI (`System -> Software -> Upload Package`):**
  ```sh
  opkg install /tmp/xbox_0.1.1-r5_aarch64_generic.ipk
  ```
* **Via `apk` (`.apk`):**
  ```sh
  apk add --allow-untrusted /tmp/xbox-0.1.1-r8_p7-r0.apk
  ```

Setelah instalasi selesai, buka browser dan akses:
* **URL:** `http://<IP-Router>/xbox/` (default: `http://192.168.1.1`)
* **Password Bawaan:** `admin`

### 3. X-box Bento (`/www/xbox-bento/`) — *Versi Arsip*
```sh
wget -O /tmp/install_bento.sh https://raw.githubusercontent.com/odie84/xbox-openwrt/main/install_bento.sh && sh /tmp/install_bento.sh
```

---

## Cara Menghapus (Uninstall)

* **Jika diinstal via `install.sh`:**
  ```sh
  wget -O /tmp/uninstall.sh https://raw.githubusercontent.com/odie84/xbox-openwrt/main/uninstall.sh && sh /tmp/uninstall.sh
  ```
* **Jika diinstal via paket `.ipk` / `.apk`:**
  ```sh
  opkg remove xbox   # untuk opkg
  apk del xbox       # untuk apk
  ```


---

## Kredit & Apresiasi (Credits)

Proyek **X-box OpenWrt** dapat berjalan berkat karya dan kontribusi luar biasa dari para pengembang berikut:

* **[SagerNet (sing-box)](https://github.com)** — Mesin inti (*core*) universal proxy platform Sing-box.
* **[MetaCubeX (Mihomo)](https://github.com)** — Mesin inti (*core*) Mihomo (Clash.Meta).
* **[XTLS (Xray-core)](https://github.com)** — Mesin inti (*core*) Xray-core dengan dukungan VLESS Reality & XHTTP.
* **[mrFrok (meow-openwrt)](https://github.com)** — Mesin inti (*core*) Meow berbasis Rust yang kompatibel YAML Mihomo & hemat RAM.
* **[reF1nd (sing-box-releases)](https://github.com)** — Penyedia build biner **Sing-box eBPF** dengan akselerasi kernel `cgroup` + `tcx` (*Zero-NFT*).
* **[malikshi](https://github.com)** — Penyedia *rule-set* biner (`.srs` & `.mrs`) untuk domain dan IP regional Indonesia.
* **[haishanh (Yacd)](https://github.com)** & **[MetaCubeX (metacubexd)](https://github.com)** — Antarmuka dashboard panel kontrol koneksi dan pemilih node.
* **[OpenWrt Project](https://openwrt.org)** — Sistem operasi router sumber terbuka berbasis Linux.
* **[Bootstrap](https://getbootstrap.com)**, **[Vue.js](https://vuejs.org)**, & **[Ace Editor](https://c9.io)** — Pustaka antarmuka web responsif dan penyunting kode konfigurasi.

## Credits & Acknowledgements
* **[dharak36/xray-onering](https://github.com)** — Xray-core custom build dengan dukungan injeksi SNI `onering` untuk CDN tunneling.
