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
      sys: {
        network_mode: "tproxy",
        disable_quic: true,
        ipv6: false,
        mihomo_dns_forward: true,
        block_doh: false,
      },
      config: {
        mode: 0,
        selectedProfile: "",
        profileName: "",
        content: "",
        profiles: [],
        modes: [
          { value: 0, name: "sing-box", ext: "json" },
          { value: 1, name: "sing-box-ebpf", ext: "json" },
          { value: 2, name: "mihomo", ext: "yaml" },
          { value: 3, name: "xray", ext: "json" },
          { value: 4, name: "xray-onering", ext: "json" },
          { value: 5, name: "meow", ext: "yaml" },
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
        1: "sing-box-ebpf",
        2: "mihomo",
        3: "xray",
        4: "xray-onering",
        5: "meow",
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
      if (this.currentExt === "yaml") {
        const cleaned = (this.config.content || "")
          .replace(/\r\n/g, "\n")
          .split("\n")
          .map((l) => l.replace(/[ \t]+$/g, ""))
          .join("\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim() + "\n";
        this.config.content = cleaned;
        this.showToast("YAML berhasil dirapikan", "success");
        return;
      }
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
            block_doh: this.sys.block_doh,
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
      const isActiveDefault = this.config.selectedProfile === "";
      if (!isActiveDefault && !this.config.profileName.trim()) {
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
          profile: isActiveDefault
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
            if (res.data.data !== "Active Default Config") {
              this.config.selectedProfile = res.data.data;
            }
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
              this.getProfiles(this.config.mode);
              this.loadProfileContent();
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
        this.sys.block_doh = !!t.block_doh;
        const coreMap = {
        0: "sing-box",
        1: "sing-box-ebpf",
        2: "mihomo",
        3: "xray",
        4: "xray-onering",
        5: "meow",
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
