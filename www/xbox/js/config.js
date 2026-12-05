axios.interceptors.request.use(function (cfg) {
  if (
    cfg.method === "post" &&
    cfg.data &&
    typeof cfg.data === "object" &&
    !(cfg.data instanceof URLSearchParams)
  ) {
    var p = new URLSearchParams();
    for (var k in cfg.data) {
      p.append(
        k,
        typeof cfg.data[k] === "object"
          ? JSON.stringify(cfg.data[k])
          : cfg.data[k],
      );
    }
    cfg.data = p;
  }
  return cfg;
});

const { createApp } = Vue;

createApp({
  data() {
    return {
      isInitialLoad: true,
      importUrl: "",
      saveToast: "",
      toastTimer: null,
      sys: {
        network_mode: "tproxy",
        disable_quic: true,
        ipv6: false,
        mihomo_dns_forward: true,
      },
      config: {
        mode: 0,
        selectedProfile: "",
        profileName: "",
        content: "",
        profiles: [],
        modes: [
          { value: 0, name: "sing-box", ext: "json" },
          { value: 1, name: "mihomo", ext: "yaml" },
        ],
      },
    };
  },
  computed: {
    currentExt() {
      const m = this.config.modes.find((x) => x.value === this.config.mode);
      return m ? m.ext : "json";
    },
    detectedDnsMode() {
      const raw = (this.config.content || "").trim();
      if (!raw) return "";
      if (this.currentExt === "yaml") {
        if (/^\s*enhanced-mode:\s*["']?fake-ip/im.test(raw)) return "Fake-IP";
        if (/^\s*enhanced-mode:\s*["']?redir-host/im.test(raw))
          return "Redir-Host";
        return /^\s*fake-ip-range:/m.test(raw) ? "Fake-IP" : "Redir-Host";
      }
      if (
        /"fakeip"\s*:\s*\{[\s\S]*?"enabled"\s*:\s*true/.test(raw) ||
        /"type"\s*:\s*"fakeip"/.test(raw)
      ) {
        return "Fake-IP";
      }
      return "Redir-Host";
    },
  },
  watch: {
    "config.mode"(newMode) {
      if (this.isInitialLoad) return;
      const coreMap = {
        0: "sing-box",
        1: "mihomo",
      };
      const activeKey = coreMap[Number(newMode)] || "sing-box";
      this.getProfiles(newMode);
      axios
        .post("api.php", { action: "get_system_config" })
        .then((res) => {
          const profMap =
            res.data &&
            res.data.data &&
            res.data.data.tunnel &&
            res.data.data.tunnel.profile;
          const saved = profMap && profMap[activeKey] ? profMap[activeKey] : "";
          this.config.selectedProfile = saved;
          this.config.profileName = saved;
          this.loadProfileContent();
        })
        .catch(() => {
          this.config.selectedProfile = "";
          this.config.profileName = "";
          this.loadProfileContent();
        });
    },
  },
  methods: {
    formatJson() {
      try {
        const parsed = JSON.parse(this.config.content);
        this.config.content = JSON.stringify(parsed, null, 2);
        this.showToast("JSON berhasil dirapikan", "success");
      } catch (err) {
        Swal.fire({
          icon: "error",
          title: "Format JSON Tidak Valid",
          text: err.message,
        });
      }
    },
    copyConfig() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(this.config.content).then(() => {
          this.showToast("Konfigurasi disalin", "info");
        });
      } else {
        const ta = document.createElement("textarea");
        ta.value = this.config.content;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        this.showToast("Konfigurasi disalin", "info");
      }
    },
    showToast(msg, iconType) {
      if (typeof Swal === "undefined") return;
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: iconType || "success",
        title: msg,
        showConfirmButton: false,
        timer: 2000,
        timerProgressBar: true,
      });
    },
    importAccountUrl() {
      const raw = this.importUrl.trim();
      if (!raw) {
        return Swal.fire({
          icon: "warning",
          title: "URL Kosong",
          text: "Tempel link vmess://, vless://, atau trojan:// terlebih dahulu.",
        });
      }
      try {
        let node = null;
        if (raw.startsWith("vmess://")) {
          const decoded = JSON.parse(atob(raw.slice(8)));
          node = {
            type: "vmess",
            tag: decoded.ps || "vmess-node",
            server: decoded.add,
            server_port: parseInt(decoded.port, 10),
            uuid: decoded.id,
            alter_id: parseInt(decoded.aid || 0, 10),
            security: decoded.scy || "auto",
            network: decoded.net || "tcp",
            tls: decoded.tls === "tls",
            sni: decoded.sni || decoded.host || decoded.add,
            path: decoded.path || "/",
            host: decoded.host || decoded.add,
          };
        } else if (raw.startsWith("vless://") || raw.startsWith("trojan://")) {
          const isVless = raw.startsWith("vless://");
          const u = new URL(raw);
          const params = u.searchParams;
          node = {
            type: isVless ? "vless" : "trojan",
            tag:
              decodeURIComponent(u.hash.replace(/^#/, "")) ||
              (isVless ? "vless-node" : "trojan-node"),
            server: u.hostname,
            server_port: parseInt(u.port || 443, 10),
            uuid: isVless ? u.username : "",
            password: !isVless ? u.username : "",
            network: params.get("type") || "tcp",
            tls:
              (params.get("security") || (isVless ? "none" : "tls")) === "tls",
            sni: params.get("sni") || params.get("peer") || u.hostname,
            path: params.get("path") || "/",
            host: params.get("host") || u.hostname,
          };
        } else {
          throw new Error(
            "Protokol tidak didukung. Gunakan vmess://, vless://, atau trojan://",
          );
        }

        if (this.currentExt === "json") {
          const sbOutbound = {
            type: node.type,
            tag: "proxy",
            server: node.server,
            server_port: node.server_port,
          };
          if (node.type === "vmess") {
            sbOutbound.uuid = node.uuid;
            sbOutbound.security = node.security;
            sbOutbound.alter_id = node.alter_id;
          } else if (node.type === "vless") {
            sbOutbound.uuid = node.uuid;
          } else if (node.type === "trojan") {
            sbOutbound.password = node.password;
          }
          if (node.tls)
            sbOutbound.tls = {
              enabled: true,
              server_name: node.sni,
              insecure: false,
            };
          if (node.network === "ws")
            sbOutbound.transport = {
              type: "ws",
              path: node.path,
              headers: { Host: node.host },
            };

          if (this.config.content.trim()) {
            try {
              const cfg = JSON.parse(this.config.content);
              if (Array.isArray(cfg.outbounds)) {
                let replaced = false;
                cfg.outbounds = cfg.outbounds.map((o) => {
                  if (
                    !replaced &&
                    (o.tag === "proxy" ||
                      o.type === "vmess" ||
                      o.type === "vless" ||
                      o.type === "trojan")
                  ) {
                    replaced = true;
                    sbOutbound.tag = o.tag;
                    return sbOutbound;
                  }
                  return o;
                });
                if (!replaced) cfg.outbounds.unshift(sbOutbound);
                this.config.content = JSON.stringify(cfg, null, 2);
                this.importUrl = "";
                return this.showToast("Outbound JSON diperbarui!", "success");
              }
            } catch (e) {}
          }
          this.config.content = JSON.stringify(sbOutbound, null, 2);
        } else {
          let yamlLines = [
            "proxies:",
            "  - name: " + JSON.stringify(node.tag),
            "    type: " + node.type,
            "    server: " + node.server,
            "    port: " + node.server_port,
          ];
          if (node.type === "vmess") {
            yamlLines.push(
              "    uuid: " + node.uuid,
              "    alterId: " + node.alter_id,
              "    cipher: " + node.security,
            );
          } else if (node.type === "vless") {
            yamlLines.push("    uuid: " + node.uuid);
          } else if (node.type === "trojan") {
            yamlLines.push("    password: " + node.password);
          }
          yamlLines.push("    udp: true");
          if (node.tls) {
            yamlLines.push(
              "    tls: true",
              "    servername: " + node.sni,
              "    skip-cert-verify: true",
              "    client-fingerprint: chrome",
            );
          }
          if (node.network === "ws") {
            yamlLines.push(
              "    network: ws",
              "    ws-opts:",
              "      path: " + node.path,
              "      headers:",
              "        Host: " + node.host,
            );
          }

          if (
            this.config.content.trim() &&
            /^proxies:/m.test(this.config.content)
          ) {
            this.config.content = this.config.content.replace(
              /^proxies:[\s\S]*?(?=^[a-zA-Z0-9_-]+:|(?![\s\S]))/m,
              yamlLines.join("\n") + "\n",
            );
          } else {
            this.config.content = yamlLines.join("\n") + "\n";
          }
        }

        if (!this.config.profileName) {
          this.config.profileName = node.tag.replace(/[^a-zA-Z0-9_-]/g, "_");
        }
        this.importUrl = "";
        this.showToast("Akun berhasil diimpor!", "success");
      } catch (err) {
        Swal.fire({
          icon: "error",
          title: "Gagal Import URL",
          text: err.message,
        });
      }
    },
    saveSystemSettings() {
      axios
        .post("api.php", {
          action: "save_system_settings",
          data: {
            mode: this.config.mode,
            network_mode: this.sys.network_mode,
            disable_quic: this.sys.disable_quic,
            ipv6: this.sys.ipv6,
            mihomo_dns_forward: this.sys.mihomo_dns_forward,
          },
        })
        .then((res) => {
          if (res.data && res.data.status === "OK") {
            this.showToast("Pengaturan tersimpan", "success");
          } else {
            this.showToast("Gagal menyimpan pengaturan", "error");
          }
        });
    },
    getProfiles(mode) {
      axios
        .post("api.php", { action: "get_profiles", mode: Number(mode) })
        .then((res) => {
          this.config.profiles = (res.data && res.data.data) || [];
        });
    },
    loadProfileContent() {
      this.config.profileName = this.config.selectedProfile;
      axios
        .post("api.php", {
          action: "get_raw_config",
          mode: this.config.mode,
          profile: this.config.selectedProfile,
        })
        .then((res) => {
          if (res.data && res.data.status === "OK") {
            let raw = String(res.data.data || "");
            if (raw.trim().startsWith("{") || raw.trim().startsWith("[")) {
              try {
                raw = JSON.stringify(JSON.parse(raw), null, 2);
              } catch (e) {}
            }
            this.config.content = raw;
          }
        });
    },
    saveProfile() {
      const isSpecial =
        this.config.selectedProfile === "" ||
        this.config.selectedProfile === "__setting_ini__";
      if (!isSpecial && !this.config.profileName.trim()) {
        return Swal.fire({
          icon: "warning",
          title: "Nama Profil Kosong",
          text: "Silakan masukkan nama profil terlebih dahulu.",
        });
      }
      axios
        .post("api.php", {
          action: "save_raw_config",
          mode: this.config.mode,
          profile:
            this.config.selectedProfile === "__setting_ini__"
              ? "__setting_ini__"
              : this.config.selectedProfile === ""
                ? "__active_default__"
                : this.config.profileName.trim(),
          content: this.config.content,
        })
        .then((res) => {
          if (res.data && res.data.status === "OK") {
            Swal.fire({
              icon: "success",
              title: "Berhasil Disimpan!",
              text:
                "Profil '" + res.data.data + "' telah disimpan dan diterapkan.",
              timer: 2200,
              showConfirmButton: false,
            });
            this.getProfiles(this.config.mode);
            if (
              res.data.data !== "setting.ini" &&
              res.data.data !== "Active Default Config"
            )
              this.config.selectedProfile = res.data.data;
          } else {
            Swal.fire({
              icon: "error",
              title: "Validasi Gagal",
              text:
                (res.data && res.data.data) ||
                "Terjadi kesalahan saat menyimpan profil.",
            });
          }
        });
    },
    deleteProfile() {
      if (
        !this.config.selectedProfile ||
        this.config.selectedProfile === "default"
      )
        return;
      Swal.fire({
        title: "Hapus Profil?",
        text:
          "Profil '" + this.config.selectedProfile + "' akan dihapus permanen.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        cancelButtonColor: "#6c757d",
        confirmButtonText: "Ya, Hapus!",
        cancelButtonText: "Batal",
      }).then((result) => {
        if (result.isConfirmed) {
          axios
            .post("api.php", {
              action: "delete_raw_config",
              mode: this.config.mode,
              profile: this.config.selectedProfile,
            })
            .then(() => {
              this.showToast("Profil berhasil dihapus", "success");
              this.config.selectedProfile = "";
              this.config.profileName = "";
              this.config.content = "";
              this.getProfiles(this.config.mode);
            });
        }
      });
    },
  },
  created() {
    axios.post("api.php", { action: "get_system_config" }).then((res) => {
      if (res.data && res.data.data && res.data.data.tunnel) {
        const t = res.data.data.tunnel;
        this.config.mode = Number(t.mode) || 0;
        this.sys.network_mode = t.network_mode || "tproxy";
        this.sys.disable_quic = !!t.disable_quic;
        this.sys.ipv6 = !!t.ipv6;
        this.sys.mihomo_dns_forward = t.mihomo_dns_forward !== false;
        const coreMap = {
        0: "sing-box",
        1: "mihomo",
      };
        const activeKey = coreMap[Number(t.mode)] || "sing-box";
        this.getProfiles(t.mode);
        if (t.profile && t.profile[activeKey]) {
          this.config.selectedProfile = t.profile[activeKey];
          this.config.profileName = t.profile[activeKey];
        }
        this.loadProfileContent();
        this.$nextTick(() => {
          this.isInitialLoad = false;
        });
      }
    });
  },
}).mount("#app");
