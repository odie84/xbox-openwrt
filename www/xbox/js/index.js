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
      status: false,
      connection: 0,
      log: "",
      coreLog: "",
      isInitialLoad: true,
      isSyncingMode: false,
      connectedTimer: null,
      dashboardTimer: null,
      ipTimer: null,
      connected: { timestamp: 0, days: 0, hours: 0, minutes: 0, seconds: 0 },
      wan_ip: "-",
      wan_country: "",
      wan_isp: "-",
      isCheckingIp: false,
      pingMs: null,
      pingError: false,
      isPinging: false,
      isRestarting: false,
      total_data: { tx: 0, rx: 0 },
      dns_mode: "-",
      sysSwitches: {
        disable_quic: true,
        ipv6: false,
        mihomo_dns_forward: true,
        block_doh: false,
      },
      quic_status: "-",
      ip_stack: "-",
      ram_usage: "-",
      config: {
        mode: 0,
        network_mode: "tproxy",
        dns_mode: "redir-host",
        profile: "",
        profiles: [],
        temp: {
          mode: 0,
          profile: "",
                    modes: [
            { value: 0, name: "sing-box" },
            { value: 1, name: "sing-box-ebpf" },
            { value: 2, name: "sing-box-onering" },
            { value: 3, name: "mihomo" },
            { value: 4, name: "mihomo-ebpf" },
            { value: 5, name: "mihomo-onering" },
            { value: 6, name: "xray" },
            { value: 7, name: "xray-ebpf" },
            { value: 8, name: "xray-onering" },
            { value: 9, name: "meow" },
          ],
        },
      },
    };
  },
  computed: {
    statusText() {
      return this.status === true ? "Stop" : "Start";
    },
    connectionText() {
      switch (this.connection) {
        case 0:
          return "ready";
        case 1:
          return "connecting";
        case 2:
          return "connected";
        case 3:
          return "stopping";
        default:
          return "ready";
      }
    },
    connectedTime() {
      return (
        "[" +
        this.pad(this.connected.days, 2) +
        ":" +
        this.pad(this.connected.hours, 2) +
        ":" +
        this.pad(this.connected.minutes, 2) +
        ":" +
        this.pad(this.connected.seconds, 2) +
        "]"
      );
    },
    pingText() {
      if (this.isPinging) return "measuring...";
      if (this.pingError) return "Timeout";
      if (this.pingMs !== null) return this.pingMs + " ms";
      return "-";
    },
    pingColor() {
      if (this.pingError) return "text-danger";
      if (this.pingMs === null) return "text-secondary";
      if (this.pingMs < 150) return "text-success";
      if (this.pingMs < 350) return "text-warning";
      return "text-danger";
    },
    ramColor() {
      if (!this.status || !this.ram_usage || this.ram_usage === "-")
        return "text-secondary";
      const val = parseFloat(this.ram_usage);
      if (isNaN(val)) return "text-secondary";
      if (val < 50) return "text-success";
      if (val < 100) return "text-warning";
      return "text-danger";
    },
    activeCoreName() {
            const m = {
        0: "sing-box",
        1: "sing-box-ebpf",
        2: "sing-box-onering",
        3: "mihomo",
        4: "mihomo-ebpf",
        5: "mihomo-onering",
        6: "xray",
        7: "xray-ebpf",
        8: "xray-onering",
        9: "meow",
      };
      return m[Number(this.config.mode)] || "sing-box";
    },
    formattedCoreLog() {
      return this.formatLogLines(this.coreLog, "Belum ada log core...");
    },
    sortedModes() {
      return this.config.temp.modes.slice();
    },
    formattedLog() {
      return this.formatLogLines(this.log, "Belum ada log layanan...");
    },
  },
  watch: {
    "config.mode"(mode) {
      if ([1, 4, 6, 7, 8].includes(Number(mode))) { this.config.dns_mode = "redir-host"; }
      if (this.isInitialLoad) return;
      this.isSyncingMode = true;
      this.getProfiles(mode)
        .then(() => this.getCoreLog())
        .then(() => this.applyConfig())
        .then(() => {
                    const nameMap = {
            0: "Sing-Box",
            1: "Sing-Box eBPF",
            2: "Sing-Box OneRing",
            3: "Mihomo",
            4: "Mihomo eBPF",
            5: "Mihomo OneRing",
            6: "Xray-core",
            7: "Xray eBPF",
            8: "Xray OneRing",
            9: "Meow (Rust)",
          };
          const coreName = nameMap[Number(mode)] || "Sing-Box";
          if ([1, 4, 7].includes(Number(mode))) {
            this.config.network_mode = "ebpf";
          } else if (this.config.network_mode === "ebpf") {
            this.config.network_mode = "tproxy";
          }
          this.showToast("Core: " + coreName, "info");
        })
        .finally(() => {
          this.isSyncingMode = false;
        });
    },
    "config.network_mode"(nm) {
      if (nm && !this.isInitialLoad && !this.isSyncingMode) {
        this.applyConfig().then(() => {
          this.showToast("Network mode: " + nm.toUpperCase(), "info");
        });
      }
    },
    "config.dns_mode"(dm) {
      if (dm && !this.isInitialLoad && !this.isSyncingMode) {
        this.applyConfig().then(() => {
          this.showToast(
            "DNS mode: " + (dm === "fake-ip" ? "Fake-IP" : "Redir-Host"),
            "info",
          );
        });
      }
    },
    "config.profile"(prof) {
      if (
        prof &&
        !this.isInitialLoad &&
        !this.isSyncingMode &&
        typeof prof === "string" &&
        prof !== "--- Empty ---"
      ) {
        this.applyConfig().then(() => {
          this.showToast("Profil '" + prof + "' diterapkan", "info");
        });
      }
    },
  },
  methods: {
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
    restartXbox() {
      if (this.isRestarting) return;
      if (!this.config.profile || this.config.profile === "--- Empty ---") {
        this.showToast("Pilih profil yang valid terlebih dahulu!", "error");
        return;
      }
      this.isRestarting = true;
      this.wan_ip = "-"; this.wan_country = ""; this.wan_isp = "-"; this.pingMs = null; this.showToast("Merestart layanan...", "info");
      this.applyConfig()
        .then(() => axios.post("api.php", { action: "restart_xbox" }))
        .then(() => {
          setTimeout(() => {
            this.getDashboardInfo();
            this.getCoreLog();
            setTimeout(() => {
              this.getWanIp();
              this.checkPing();
              this.showToast("Layanan berhasil direstart", "success");
              this.isRestarting = false;
            }, 500);
          }, 2500);
        })
        .catch(() => {
          this.isRestarting = false;
          this.showToast("Gagal merestart layanan!", "error");
        });
    },
    runXbox() {
      if (!this.status) {
        if (!this.config.profile || this.config.profile === "--- Empty ---") {
          this.showToast(
            "Profil kosong, tidak dapat memulai layanan!",
            "error",
          );
          return;
        }
        this.wan_ip = "-"; this.wan_country = ""; this.wan_isp = "-"; this.pingMs = null; this.showToast("Memulai layanan...", "info");
        this.applyConfig()
          .then(() => axios.post("api.php", { action: "start_xbox" }))
          .then(() => {
            setTimeout(() => {
              this.getDashboardInfo();
              this.getCoreLog();
              setTimeout(() => {
                this.getWanIp();
                this.checkPing();
              }, 500);
            }, 2500);
          });
      } else {
        this.showToast("Menghentikan layanan...", "warning");
        axios.post("api.php", { action: "stop_xbox" }).then(() => {
          this.status = false;
          this.connection = 0;
          this.showToast("Layanan dihentikan", "success");
          setTimeout(() => {
            this.getWanIp();
          }, 1000);
        });
      }
    },
    getProfiles(mode) {
      return axios
        .post("api.php", { action: "get_profiles", mode: Number(mode) })
        .then((res) => {
          if (
            res.data &&
            Array.isArray(res.data.data) &&
            res.data.data.length > 0
          ) {
            this.config.profiles = res.data.data;
            if (!this.config.profiles.includes(this.config.profile)) {
              this.config.profile = this.config.profiles.find(Boolean) || "";
            }
          } else {
            this.config.profiles = ["--- Empty ---"];
            this.config.profile = "--- Empty ---";
          }
        });
    },
    applyConfig() {
      return axios.post("api.php", {
        action: "apply_config",
        data: {
          mode: this.config.mode,
          profile: this.config.profile,
          network_mode: this.config.network_mode,
          dns_mode: this.config.dns_mode,
        },
      });
    },
    saveQuickSwitches() {
      axios
        .post("api.php", {
          action: "save_system_settings",
          data: {
            mode: this.config.mode,
            network_mode: this.config.network_mode,
            disable_quic: this.sysSwitches.disable_quic,
            ipv6: this.sysSwitches.ipv6,
            mihomo_dns_forward: this.sysSwitches.mihomo_dns_forward,
            block_doh: this.sysSwitches.block_doh,
          },
        })
        .then(() => {
          this.showToast("Pengaturan jaringan disimpan", "success");
          this.getDashboardInfo();
          this.getCoreLog();
        });
    },
    getSystemConfig() {
      return axios
        .post("api.php", { action: "get_system_config" })
        .then((res) => {
          const d = res.data && res.data.data ? res.data.data : null;
          if (d && d.tunnel) {
            this.sysSwitches.disable_quic = !!d.tunnel.disable_quic;
            this.sysSwitches.ipv6 = !!d.tunnel.ipv6;
            this.sysSwitches.mihomo_dns_forward =
              d.tunnel.mihomo_dns_forward !== false;
            this.sysSwitches.block_doh = !!d.tunnel.block_doh;
          }
          return d;
        });
    },
    getWanIp(retryArg = 0, forceCheck = false) {
      const isManualClick = typeof retryArg === "object" && retryArg !== null;
      const retry = typeof retryArg === "number" ? retryArg : 0;
      if (this.isCheckingIp && !forceCheck && !isManualClick) return;
      this.isCheckingIp = true;
      const scheduleRetry = () => {
        if (retry < 3) {
          setTimeout(() => {
            this.getWanIp(retry + 1, true);
          }, 1500);
        }
      };
      const payload = { action: "check_ip" };
      if (isManualClick || forceCheck || retry > 0) payload.force = 1;
      axios
        .post("api.php", payload, { timeout: 9000 })
        .then((res) => {
          this.isCheckingIp = false;
          if (
            res.data &&
            res.data.data &&
            res.data.data.ip &&
            res.data.data.ip !== "-"
          ) {
            const d = res.data.data;
            this.wan_ip = d.ip;
            this.wan_country = d.country ? "(" + d.country + ")" : "";
            this.wan_isp = d.isp || "-";
          } else {
            scheduleRetry();
          }
        })
        .catch(() => {
          this.isCheckingIp = false;
          scheduleRetry();
        });
    },
    getDashboardInfo() {
      axios.post("api.php", { action: "get_dashboard_info" }).then((res) => {
        if (!res.data || !res.data.data) return;
        const d = res.data.data;
        this.status = Number(d.status) === 2 || Number(d.status) === 1;
        const prevConn = this.connection;
        const prevLog = this.log || "";
        const nextLog = d.log || "";
        this.connection = Number(d.status);
        const justConnected = prevConn !== 2 && this.connection === 2;
        const logJustConnected = !/is connected\./i.test(prevLog) && /is connected\./i.test(nextLog);
        if (justConnected || logJustConnected) {
          this.getWanIp(0, true);
          this.checkPing();
        }
        if (d.dns_mode) this.dns_mode = d.dns_mode;
        if (d.quic) this.quic_status = d.quic;
        if (d.ip_stack) this.ip_stack = d.ip_stack;
        if (d.ram_usage) this.ram_usage = d.ram_usage;
        if (parseFloat(d.connected) > 0) {
          this.connected.timestamp = d.connected;
          this.updateConnectedTime();
        } else {
          this.connected.timestamp = 0;
          this.connected.days = 0;
          this.connected.hours = 0;
          this.connected.minutes = 0;
          this.connected.seconds = 0;
        }
        const isFirstLog = !prevLog;
        this.log = nextLog;
        if (d.total_data) {
          this.total_data.tx = d.total_data.tx;
          this.total_data.rx = d.total_data.rx;
        }
        this.$nextTick(() => {
          const el = this.$refs.log;
          if (
            el &&
            (isFirstLog ||
              el.scrollHeight - el.scrollTop - el.clientHeight < 60)
          ) {
            el.scrollTop = el.scrollHeight;
          }
        });
      });
    },
    checkPing() {
      if (this.isPinging) return;
      this.isPinging = true;
      this.pingError = false;
      axios
        .get("api.php?action=ping_check", { timeout: 6000 })
        .then((res) => {
          this.isPinging = false;
          if (res.data && res.data.data && res.data.data.ok) {
            this.pingMs = res.data.data.ms;
            this.pingError = false;
          } else {
            this.pingMs = null;
            this.pingError = true;
          }
        })
        .catch(() => {
          this.isPinging = false;
          this.pingError = true;
        });
    },
    formatLogLines(rawText, emptyMsg) {
      const str = Array.isArray(rawText)
        ? rawText.join("\n")
        : rawText
          ? String(rawText)
          : "";
      if (!str.trim()) return '<span class="log-ts">' + emptyMsg + "</span>";
      const esc = (s) =>
        s
          .replace(/\x1b\[[0-9;]*m/g, "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
      return str
        .split(/\r?\n/)
        .map((line) => {
          const clean = esc(line);
          const m = clean.match(
            /^(\[[^\]]+\]|\+0700\s+\S+|\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}\S*)\s*(INFO|DEBUG|WARN(?:ING)?|ERROR|FATAL|PANIC):?\s*(.*)$/i,
          );
          if (m) {
            let cls = "log-info";
            if (/^debug/i.test(m[2])) cls = "log-debug";
            else if (/^warn/i.test(m[2])) cls = "log-warn";
            else if (/^(error|fatal|panic)/i.test(m[2])) cls = "log-err";
            return (
              '<span class="log-ts">' +
              m[1] +
              '</span> <span class="' +
              cls +
              '">' +
              m[2] +
              '</span> <span class="log-msg">' +
              m[3] +
              "</span>"
            );
          }
          return '<span class="log-msg">' + clean + "</span>";
        })
        .join("\n");
    },
    getCoreLog() {
      axios
        .get("log.php?ajax=1&file=" + encodeURIComponent(this.activeCoreName))
        .then((res) => {
          if (res.data && res.data.status === "OK") {
            const isFirst = !this.coreLog;
            this.coreLog = res.data.content || "";
            this.$nextTick(() => {
              const el = this.$refs.coreLog;
              if (
                el &&
                (isFirst ||
                  el.scrollHeight - el.scrollTop - el.clientHeight < 60)
              ) {
                el.scrollTop = el.scrollHeight;
              }
            });
          }
        })
        .catch(() => {});
    },
    refreshCoreLog() {
      this.getCoreLog();
      this.$nextTick(() => {
        const el = this.$refs.coreLog;
        if (el) el.scrollTop = el.scrollHeight;
      });
      this.showToast("Log " + this.activeCoreName + " diperbarui", "info");
    },
    clearCoreLog() {
      axios
        .post(
          "log.php?ajax=1&file=" + encodeURIComponent(this.activeCoreName),
          { action: "clear" },
        )
        .then(() => {
          this.coreLog = "";
          this.showToast(
            "Log " + this.activeCoreName + " berhasil dibersihkan",
            "success",
          );
        });
    },
    copyText(txt, label) {
      if (!txt) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(txt)
          .then(() => this.showToast(label + " disalin!", "info"));
      } else {
        const ta = document.createElement("textarea");
        ta.value = txt;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        this.showToast(label + " disalin!", "info");
      }
    },
    clearLog() {
      axios.post("api.php", { action: "clear_log" }).then(() => {
        this.log = "";
        this.showToast("Log berhasil dibersihkan", "success");
      });
    },
    formatBytes(bytes, decimals) {
      decimals = decimals !== undefined ? decimals : 2;
      bytes = parseFloat(bytes);
      if (!bytes || bytes <= 0) return "0 B";
      const k = 1024;
      const dm = decimals < 0 ? 0 : decimals;
      const sizes = ["B", "KB", "MB", "GB", "TB"];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return (
        parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) +
        " " +
        sizes.slice(i, i + 1).join("")
      );
    },
    updateConnectedTime() {
      const now = Math.round(new Date().getTime() / 1000);
      let diff = Math.abs(now - this.connected.timestamp);
      const d = Math.floor(diff / 86400);
      diff -= d * 86400;
      const h = Math.floor(diff / 3600);
      diff -= h * 3600;
      const m = Math.floor(diff / 60);
      diff -= m * 60;
      this.connected.days = d;
      this.connected.hours = h;
      this.connected.minutes = m;
      this.connected.seconds = Math.floor(diff);
    },
    pad(n, w) {
      n = n + "";
      return n.length >= w ? n : new Array(w - n.length + 1).join("0") + n;
    },
  },
  created() {
    this.getSystemConfig()
      .then((res) => {
        if (!res || !res.tunnel) return;
        const mode = Number(res.tunnel.mode) || 0;
        this.config.mode = mode;
        if (res.network_mode) this.config.network_mode = res.network_mode;
        if ([1, 4, 6, 7, 8].includes(Number(this.config.mode))) { this.config.dns_mode = "redir-host"; } else if (res.dns_mode) { this.config.dns_mode = res.dns_mode; }
        else if (res.tunnel && res.tunnel.network_mode)
          this.config.network_mode = res.tunnel.network_mode;
                const coreMap = {
          0: "sing-box",
          1: "sing-box-ebpf",
          2: "sing-box-onering",
          3: "mihomo",
          4: "mihomo-ebpf",
          5: "mihomo-onering",
          6: "xray",
          7: "xray-ebpf",
          8: "xray-onering",
          9: "meow",
        };
        const activeKey = coreMap[mode] || "sing-box";
        if (res.tunnel.profile && res.tunnel.profile[activeKey]) {
          this.config.profile = res.tunnel.profile[activeKey];
        }
        return this.getProfiles(mode);
      })
      .finally(() => {
        this.$nextTick(() => {
          this.isInitialLoad = false;
        });
      });

    setTimeout(() => {
      this.getWanIp();
      this.checkPing();
    }, 350);

    this.ipTimer = setInterval(() => {
      if (!document.hidden) {
        this.getWanIp();
        this.checkPing();
      }
    }, 60000);

    this.getDashboardInfo();
    this.getCoreLog();
    this.connectedTimer = setInterval(() => {
      if (this.connection === 2 && parseFloat(this.connected.timestamp) > 0) {
        this.updateConnectedTime();
      }
    }, 1000);

    this.dashboardTimer = setInterval(() => {
      if (!document.hidden) {
        this.getDashboardInfo();
        this.getCoreLog();
      }
    }, 2500);
  },
  beforeUnmount() {
    if (this.connectedTimer) clearInterval(this.connectedTimer);
    if (this.dashboardTimer) clearInterval(this.dashboardTimer);
    if (this.ipTimer) clearInterval(this.ipTimer);
  },
}).mount("#app");
