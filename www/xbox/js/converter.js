axios.interceptors.request.use(function (cfg) {
  if (
    cfg.method === "post" &&
    cfg.data &&
    typeof cfg.data === "object" &&
    !(cfg.data instanceof URLSearchParams)
  ) {
    const p = new URLSearchParams();
    for (const k in cfg.data) {
      if (Object.prototype.hasOwnProperty.call(cfg.data, k)) {
        const val = cfg.data[k];
        if (val !== undefined && val !== null) {
          p.append(k, typeof val === "object" ? JSON.stringify(val) : val);
        }
      }
    }
    cfg.data = p;
  }
  return cfg;
});

const SUPPORTED_PROTOCOLS = new Set([
  "vmess://",
  "vless://",
  "trojan://",
  "hysteria2://",
  "hy2://",
  "hysteria://",
  "hy://",
  "ss://",
  "ssr://",
  "tuic://",
  "anytls://",
  "wireguard://",
  "wg://",
  "socks5://",
  "socks://",
]);
const TLS_PORTS = new Set([443, 2053, 2083, 2087, 2096, 8443]);

function isIpAddress(host) {
  const clean = stripBrackets(host);
  return /^[0-9.]+$/.test(clean) || clean.includes(":");
}

function stripBrackets(host) {
  return host ? String(host).replace(/^\[|\]$/g, "") : "";
}

function formatHost(host) {
  const clean = stripBrackets(host);
  return clean.includes(":") ? `[${clean}]` : clean;
}

function createTransport(data) {
  const transport = {};
  if (data.net && data.net !== "tcp") {
    transport.type = data.net;
    if (data.net === "grpc") {
      if (data.path) transport.service_name = data.path;
    } else {
      if (data.path) transport.path = data.path;
      if (data.host) transport.headers = { Host: data.host };
    }
  }
  return transport;
}

function createTransportFromParams(params) {
  const transport = {};
  const type = (params.get("type") || "").toLowerCase();
  if (type && type !== "tcp" && type !== "raw") {
    transport.type = type === "splithttp" ? "xhttp" : type;
    if (transport.type === "grpc") {
      const svc = params.get("serviceName") || params.get("path");
      if (svc) transport.service_name = svc;
    } else {
      if (params.get("path")) transport.path = params.get("path");
      if (params.get("host")) transport.headers = { Host: params.get("host") };
      if (params.get("mode")) transport.mode = params.get("mode");
      if (params.get("extra")) {
        try {
          transport.extra = JSON.parse(params.get("extra"));
        } catch (e) {}
      }
    }
  }
  return transport;
}

function generateUUID() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function safeBtoa(input) {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  let bin = "";
  data.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function safeAtob(str) {
  let clean = str.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  while (clean.length % 4 !== 0) clean += "=";
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function generateTag(protocol, enableCustomTag, customTagName) {
  if (enableCustomTag && customTagName && customTagName.trim()) {
    const count = (window[protocol + "Count"] || 0) + 1;
    window[protocol + "Count"] = count;
    return protocol + "-" + customTagName.trim() + "-" + count;
  }
  return protocol + "-" + generateUUID().slice(0, 8);
}

function convertToVmess(outbound) {
  const { server, server_port, uuid, security, alter_id, transport, tls, tag } =
    outbound;
  if (!server || !server_port || !uuid) return null;
  const isGrpc = transport && transport.type === "grpc";
  const data = {
    v: "2",
    ps: tag || "vmess",
    add: stripBrackets(server),
    port: server_port,
    id: uuid,
    aid: alter_id || 0,
    scy: security || "auto",
    net: (transport && transport.type) || "tcp",
    type: "none",
    host: (transport && transport.headers && transport.headers.Host) || "",
    path: isGrpc
      ? transport.service_name || ""
      : (transport && transport.path) || "",
    tls: tls && tls.enabled ? "tls" : "",
    sni: (tls && tls.server_name) || "",
  };
  if (tls && tls.utls && tls.utls.fingerprint) data.fp = tls.utls.fingerprint;
  if (tls && Array.isArray(tls.alpn) && tls.alpn.length) {
    data.alpn = tls.alpn.join(",");
  }
  return "vmess://" + safeBtoa(JSON.stringify(data));
}

function convertToVless(outbound) {
  const { server, server_port, uuid, flow, transport, tls, tag } = outbound;
  if (!server || !server_port || !uuid) return null;
  const params = new URLSearchParams();
  if (flow) params.set("flow", flow);
  if (transport && transport.type && transport.type !== "tcp") {
    params.set("type", transport.type);
    if (transport.type === "grpc" && transport.service_name) {
      params.set("serviceName", transport.service_name);
    }
    if (transport.mode) params.set("mode", transport.mode);
    if (transport.extra) {
      params.set("extra", typeof transport.extra === "string" ? transport.extra : JSON.stringify(transport.extra));
    }
  }
  if (transport && transport.path) params.set("path", transport.path);
  if (transport && transport.headers && transport.headers.Host) {
    params.set("host", transport.headers.Host);
  }
  if (tls && tls.enabled) {
    params.set(
      "security",
      tls.reality && tls.reality.enabled ? "reality" : "tls",
    );
    if (tls.server_name) params.set("sni", tls.server_name);
    if (tls.utls && tls.utls.fingerprint) {
      params.set("fp", tls.utls.fingerprint);
    }
    if (Array.isArray(tls.alpn) && tls.alpn.length) {
      params.set("alpn", tls.alpn.join(","));
    }
    if (tls.reality && tls.reality.enabled) {
      if (tls.reality.public_key) params.set("pbk", tls.reality.public_key);
      if (tls.reality.short_id) params.set("sid", tls.reality.short_id);
    }
  } else {
    params.set("security", "none");
  }
  const query = params.toString();
  return (
    "vless://" +
    encodeURIComponent(uuid) +
    "@" +
    formatHost(server) +
    ":" +
    server_port +
    (query ? "?" + query : "") +
    "#" +
    encodeURIComponent(tag || "vless")
  );
}

function convertToTrojan(outbound) {
  const { server, server_port, password, transport, tls, tag } = outbound;
  if (!server || !server_port || !password) return null;
  const params = new URLSearchParams();
  if (transport && transport.type && transport.type !== "tcp") {
    params.set("type", transport.type);
    if (transport.type === "grpc" && transport.service_name) {
      params.set("serviceName", transport.service_name);
    }
    if (transport.mode) params.set("mode", transport.mode);
    if (transport.extra) {
      params.set("extra", typeof transport.extra === "string" ? transport.extra : JSON.stringify(transport.extra));
    }
  }
  if (transport && transport.path) params.set("path", transport.path);
  if (transport && transport.headers && transport.headers.Host) {
    params.set("host", transport.headers.Host);
  }
  if (tls && tls.enabled === false) {
    params.set("security", "none");
  } else {
    if (tls && tls.server_name) params.set("sni", tls.server_name);
    if (tls && tls.insecure) params.set("insecure", "1");
    if (tls && tls.utls && tls.utls.fingerprint) {
      params.set("fp", tls.utls.fingerprint);
    }
    if (tls && Array.isArray(tls.alpn) && tls.alpn.length) {
      params.set("alpn", tls.alpn.join(","));
    }
  }
  const query = params.toString();
  return (
    "trojan://" +
    encodeURIComponent(password) +
    "@" +
    formatHost(server) +
    ":" +
    server_port +
    (query ? "?" + query : "") +
    "#" +
    encodeURIComponent(tag || "trojan")
  );
}

function convertToHysteria2(outbound) {
  const { server, server_port, password, tls, tag, obfs } = outbound;
  if (!server || !server_port) return null;
  const params = new URLSearchParams();
  if (tls && tls.server_name) params.set("sni", tls.server_name);
  if (tls && tls.insecure) params.set("insecure", "1");
  if (obfs && obfs.type) params.set("obfs", obfs.type);
  if (obfs && obfs.password) params.set("obfs-password", obfs.password);
  const query = params.toString();
  return (
    "hysteria2://" +
    encodeURIComponent(password || "") +
    "@" +
    formatHost(server) +
    ":" +
    server_port +
    (query ? "?" + query : "") +
    "#" +
    encodeURIComponent(tag || "hysteria2")
  );
}

function convertToHysteria(outbound) {
  const { server, server_port, auth_str, obfs, up_mbps, down_mbps, tls, tag } =
    outbound;
  if (!server || !server_port) return null;
  const params = new URLSearchParams();
  if (auth_str) params.set("auth", auth_str);
  if (obfs) params.set("obfsParam", obfs);
  if (up_mbps) params.set("upmbps", up_mbps);
  if (down_mbps) params.set("downmbps", down_mbps);
  if (tls && tls.server_name) params.set("peer", tls.server_name);
  if (tls && tls.insecure) params.set("insecure", "1");
  if (tls && Array.isArray(tls.alpn) && tls.alpn.length) {
    params.set("alpn", tls.alpn.join(","));
  }
  const query = params.toString();
  return (
    "hysteria://" +
    formatHost(server) +
    ":" +
    server_port +
    (query ? "?" + query : "") +
    "#" +
    encodeURIComponent(tag || "hysteria")
  );
}

function convertToShadowsocks(outbound) {
  const { server, server_port, method, password, tag } = outbound;
  if (!server || !server_port || !method || !password) return null;
  const auth = safeBtoa(method + ":" + password);
  return (
    "ss://" +
    auth +
    "@" +
    formatHost(server) +
    ":" +
    server_port +
    "#" +
    encodeURIComponent(tag || "ss")
  );
}

function convertToTuic(outbound) {
  const {
    server,
    server_port,
    uuid,
    password,
    congestion_control,
    udp_relay_mode,
    tls,
    tag,
  } = outbound;
  if (!server || !server_port || !uuid) return null;
  const params = new URLSearchParams();
  if (congestion_control) params.set("congestion_control", congestion_control);
  if (udp_relay_mode) params.set("udp_relay_mode", udp_relay_mode);
  if (tls && tls.server_name) params.set("sni", tls.server_name);
  if (tls && tls.insecure) params.set("allow_insecure", "1");
  if (tls && Array.isArray(tls.alpn) && tls.alpn.length) {
    params.set("alpn", tls.alpn.join(","));
  }
  const query = params.toString();
  return (
    "tuic://" +
    encodeURIComponent(uuid) +
    ":" +
    encodeURIComponent(password || "") +
    "@" +
    formatHost(server) +
    ":" +
    server_port +
    (query ? "?" + query : "") +
    "#" +
    encodeURIComponent(tag || "tuic")
  );
}

function convertToAnytls(outbound) {
  const { server, server_port, password, tls, tag } = outbound;
  if (!server || !server_port || !password) return null;
  const params = new URLSearchParams();
  if (tls && tls.server_name) params.set("sni", tls.server_name);
  if (tls && tls.insecure) params.set("insecure", "1");
  if (tls && Array.isArray(tls.alpn) && tls.alpn.length) {
    params.set("alpn", tls.alpn.join(","));
  }
  if (tls && tls.utls && tls.utls.fingerprint) {
    params.set("fp", tls.utls.fingerprint);
  }
  const query = params.toString();
  return (
    "anytls://" +
    encodeURIComponent(password) +
    "@" +
    formatHost(server) +
    ":" +
    server_port +
    (query ? "?" + query : "") +
    "#" +
    encodeURIComponent(tag || "anytls")
  );
}

function convertToWireguard(outbound) {
  const {
    server,
    server_port,
    private_key,
    peer_public_key,
    pre_shared_key,
    local_address,
    reserved,
    mtu,
    tag,
  } = outbound;
  if (!server || !server_port || !private_key) return null;
  const params = new URLSearchParams();
  if (peer_public_key) params.set("publickey", peer_public_key);
  if (pre_shared_key) params.set("psk", pre_shared_key);
  if (Array.isArray(local_address) && local_address.length) {
    params.set("address", local_address.join(","));
  }
  if (Array.isArray(reserved) && reserved.length) {
    params.set("reserved", reserved.join(","));
  }
  if (mtu) params.set("mtu", mtu);
  const query = params.toString();
  return (
    "wireguard://" +
    encodeURIComponent(private_key) +
    "@" +
    formatHost(server) +
    ":" +
    server_port +
    (query ? "?" + query : "") +
    "#" +
    encodeURIComponent(tag || "wireguard")
  );
}

function convertToSocks(outbound) {
  const { server, server_port, username, password, tag } = outbound;
  if (!server || !server_port) return null;
  const auth = username
    ? encodeURIComponent(username) + ":" + encodeURIComponent(password || "") + "@"
    : "";
  return (
    "socks5://" +
    auth +
    formatHost(server) +
    ":" +
    server_port +
    "#" +
    encodeURIComponent(tag || "socks5")
  );
}

const { createApp } = Vue;

createApp({
  data() {
    return {
      rawLinks: "",
      targetCore: "sing-box",
      outputMode: "full",
      singboxDnsMode: "standard",
      networkMode: window.XBOX_ACTIVE_NET || "tproxy",
      ipv6: false,
      isOutputYaml: false,
      templateName: "default",
      templateList: ["default"],
      rawTemplateJson: "",
      inboundType: "tproxy",
      dnsMode: "remote",
      enableCustomTag: false,
      customTagName: "",
      enableCustomSni: false,
      customSniName: "",
      enableOnering: false,
      syncSniToHost: false,
      jsonOutput: "",
      isOutputJson: true,
      profileName: "",
      selectedExistingProfile: "",
      existingProfiles: [],
      isConverting: false,
    };
  },
  computed: {
    isInputJson() {
      return this.isSingboxJSON(this.rawLinks.trim());
    },
        convertBtnLabel() {
      if (this.isInputJson) return "Convert to Proxy Configs";
      if (this.targetCore.startsWith("mihomo")) return "Convert to " + this.targetCore;
      if (this.targetCore === "meow") return "Convert to Meow (YAML)";
      if (this.targetCore.startsWith("xray")) return "Convert to " + this.targetCore;
      return "Convert to " + this.targetCore;
    },
    downloadBtnLabel() {
      if (this.isOutputYaml) return "Download YAML";
      return this.isOutputJson ? "Download JSON" : "Download TXT";
    },
    resultTitle() {
      if (
        !this.isOutputJson &&
        !this.isOutputYaml &&
        !this.targetCore.startsWith("mihomo") &&
        this.targetCore !== "meow"
      ) {
        return "Proxy Links Result";
      }
      if (this.targetCore === "meow") {
        return "Meow YAML Result";
      }
      if (this.isOutputYaml || this.targetCore.startsWith("mihomo")) {
        return "Mihomo YAML Result";
      }
      return this.targetCore.startsWith("xray")
        ? "Xray-core JSON Result"
        : "Sing-box JSON Result";
    },
  },
  watch: {
    targetCore(val) {
      this.selectedExistingProfile = "";
      this.fetchExistingProfiles();
      this.isOutputYaml = val.startsWith("mihomo") || val === "meow";
      this.isOutputJson = !val.startsWith("mihomo") && val !== "meow";
      this.templateName = "default";
      if (
        val.startsWith("xray") &&
        (this.networkMode === "tun" || this.networkMode === "tun-auto")
      ) {
        this.networkMode = "tproxy";
      }
      this.onTargetCoreChange();
    },
  },
  methods: {
    onTargetCoreChange() {
      if (this.targetCore.endsWith("-ebpf")) { this.networkMode = "ebpf"; }
      if (this.targetCore.endsWith("-onering")) {
        this.enableCustomSni = true;
        this.enableOnering = true;
        this.syncSniToHost = false;
      } else {
        this.enableCustomSni = false;
        this.enableOnering = false;
      }
    },
    onNetworkModeChange() {},
    loadTemplate() {
      this.fetchTemplateNow().catch(() => {});
    },
    async fetchTemplateNow() {
      const res = await axios.post("api.php", {
        action: "get_sb_template",
        core: this.targetCore,
        template: this.templateName,
      });
      if (res.data && res.data.status === "OK" && res.data.data) {
        this.rawTemplateJson = res.data.data.content || "";
        if (
          Array.isArray(res.data.data.templates) &&
          res.data.data.templates.length
        ) {
          this.templateList = res.data.data.templates;
        }
      }
      return this.rawTemplateJson;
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
    insertTab(e) {
      const el = e.target;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      this.jsonOutput =
        this.jsonOutput.substring(0, start) +
        "  " +
        this.jsonOutput.substring(end);
      this.$nextTick(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    },
    resetTagCounters() {
      [
        "VMess",
        "VLESS",
        "Trojan",
        "Hysteria2",
        "Hysteria",
        "SS",
        "SSR",
        "TUIC",
        "AnyTLS",
        "WireGuard",
        "SOCKS5",
      ].forEach((p) => {
        window[p + "Count"] = 0;
      });
    },
    isSingboxJSON(str) {
      if (!str || (!str.startsWith("{") && !str.startsWith("["))) return false;
      try {
        const obj = JSON.parse(str);
        return (
          Array.isArray(obj.outbounds) ||
          (Array.isArray(obj) && obj.some((x) => x && x.type))
        );
      } catch (e) {
        return false;
      }
    },
    isLink(str) {
      return (
        str.startsWith("http://") ||
        str.startsWith("https://") ||
        str.startsWith("ssconf://")
      );
    },
    isBase64(str) {
      if (!str || str.length < 16) return false;
      const clean = str
        .replace(/\s+/g, "")
        .replace(/-/g, "+")
        .replace(/_/g, "/");
      let hasProto = false;
      SUPPORTED_PROTOCOLS.forEach((p) => {
        if (str.toLowerCase().startsWith(p)) hasProto = true;
      });
      if (hasProto || !/^[A-Za-z0-9+/=]+$/.test(clean)) return false;
      try {
        safeAtob(clean);
        return true;
      } catch (e) {
        return false;
      }
    },
    isDataUriBase64(str) {
      return str.startsWith("data:") && str.includes("base64,");
    },
    extractBase64FromDataUri(str) {
      const parts = str.split("base64,");
      return parts.length > 1 ? parts.slice(1).join("base64,") : str;
    },
    extractConfigsFromText(text) {
      const configs = [];
      SUPPORTED_PROTOCOLS.forEach((protocol) => {
        const regex = new RegExp(
          "(" + protocol.replace("://", ":\\/\\/") + "[^\\s\"'<>]+)",
          "gi",
        );
        const matches = text.match(regex);
        if (matches) configs.push(...matches);
      });
      return configs;
    },
    async fetchContent(link) {
      try {
        const res = await axios.post("api.php", {
          action: "fetch_sub",
          url: link,
        });
        if (res.data && res.data.status === "OK" && res.data.data) {
          return String(res.data.data).trim();
        }
      } catch (e) {}
      return null;
    },
    async processContent(content, depth) {
      depth = depth || 0;
      if (!content || depth > 3) return [];
      const trimmed = content.trim();

      if (this.isDataUriBase64(trimmed)) {
        try {
          const decoded = safeAtob(this.extractBase64FromDataUri(trimmed));
          return await this.processContent(decoded, depth + 1);
        } catch (e) {}
      }

      if (this.isBase64(trimmed)) {
        try {
          const decoded = safeAtob(trimmed);
          let matched = false;
          SUPPORTED_PROTOCOLS.forEach((p) => {
            if (decoded.toLowerCase().includes(p)) matched = true;
          });
          if (matched) return await this.processContent(decoded, depth + 1);
        } catch (e) {}
      }

      const found = [];
      const lines = trimmed
        .split(/[\r\n]+/)
        .map((l) => l.trim())
        .filter(Boolean);

      for (const line of lines) {
        const lower = line.toLowerCase();
        let isDirectUri = false;
        SUPPORTED_PROTOCOLS.forEach((p) => {
          if (lower.startsWith(p)) isDirectUri = true;
        });

        if (isDirectUri) {
          found.push(line);
        } else if (this.isBase64(line)) {
          try {
            const decLine = safeAtob(line);
            let matchedLine = false;
            SUPPORTED_PROTOCOLS.forEach((p) => {
              if (decLine.toLowerCase().includes(p)) matchedLine = true;
            });
            if (matchedLine) {
              const sub = await this.processContent(decLine, depth + 1);
              found.push(...sub);
            }
          } catch (e) {}
        } else {
          found.push(...this.extractConfigsFromText(line));
        }
      }
      return Array.from(new Set(found));
    },
    async extractStandardConfigs(input) {
      const configs = [];
      const lines = input
        .split(/[\r\n]+/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        if (this.isLink(line)) {
          const fetched = await this.fetchContent(line);
          if (fetched) {
            const sub = await this.processContent(fetched);
            configs.push(...sub);
          }
        } else {
          const sub = await this.processContent(line);
          configs.push(...sub);
        }
      }
      return Array.from(new Set(configs));
    },
    convertVmess(input, enableCustomTag, customTagName) {
      try {
        const data = JSON.parse(safeAtob(input.replace(/^vmess:\/\//i, "")));
        if (!data.add || !data.port || !data.id) return null;
        const transport = createTransport(data);
        let tls = { enabled: false };
        if (data.tls === "tls") {
          tls = {
            enabled: true,
            server_name: data.sni || stripBrackets(data.add),
            insecure: false,
            utls: { enabled: true, fingerprint: data.fp || "chrome" },
          };
          if (data.alpn) {
            tls.alpn = String(data.alpn).split(",").filter(Boolean);
          }
        }
        const out = {
          type: "vmess",
          tag: generateTag("VMess", enableCustomTag, customTagName),
          server: stripBrackets(data.add),
          server_port: parseInt(data.port, 10),
          uuid: data.id,
          security: data.scy || "auto",
          alter_id: parseInt(data.aid || 0, 10),
          tls: tls,
        };
        if (Object.keys(transport).length > 0) out.transport = transport;
        return out;
      } catch (error) {
        return null;
      }
    },
    convertVless(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (url.protocol.toLowerCase() !== "vless:" || !url.hostname)
          return null;
        const address = stripBrackets(url.hostname);
        const port = parseInt(url.port || 443, 10);
        const params = new URLSearchParams(url.search);
        const transport = createTransportFromParams(params);
        let tls = { enabled: false };
        const sec = (params.get("security") || "").toLowerCase();
        const isInsecure =
          params.get("allowInsecure") === "1" || params.get("insecure") === "1";
        const tls_enabled =
          sec !== "none" &&
          (sec === "tls" || sec === "reality" || TLS_PORTS.has(port));
        if (tls_enabled) {
          tls = {
            enabled: true,
            server_name: params.get("sni") || address,
            insecure: isInsecure,
            utls: { enabled: true, fingerprint: params.get("fp") || "chrome" },
          };
          const rawAlpn = params.get("alpn");
          if (rawAlpn) tls.alpn = rawAlpn.split(",").filter(Boolean);
          else if (transport.type === "ws") tls.alpn = ["http/1.1"];
          if (sec === "reality") {
            tls.reality = {
              enabled: true,
              public_key: params.get("pbk") || "",
              short_id: params.get("sid") || "",
            };
          }
        }
        const out = {
          type: "vless",
          tag: generateTag("VLESS", enableCustomTag, customTagName),
          server: address,
          server_port: port,
          uuid: decodeURIComponent(url.username),
          tls: tls,
        };
        if (params.get("flow")) out.flow = params.get("flow");
        if (Object.keys(transport).length > 0) out.transport = transport;
        return out;
      } catch (error) {
        return null;
      }
    },
    convertTrojan(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (url.protocol.toLowerCase() !== "trojan:" || !url.hostname)
          return null;
        const address = stripBrackets(url.hostname);
        const params = new URLSearchParams(url.search);
        const transport = createTransportFromParams(params);
        const sec = (params.get("security") || "tls").toLowerCase();
        const isInsecure =
          params.get("allowInsecure") === "1" || params.get("insecure") === "1";
        let tls = { enabled: false };
        if (sec !== "none") {
          const rawAlpn = params.get("alpn");
          tls = {
            enabled: true,
            server_name: params.get("sni") || params.get("peer") || address,
            insecure: isInsecure,
            utls: { enabled: true, fingerprint: params.get("fp") || "chrome" },
          };
          if (rawAlpn) {
            tls.alpn = rawAlpn.split(",").filter(Boolean);
          } else if (transport.type === "grpc") {
            tls.alpn = ["h2"];
          } else if (transport.type === "ws") {
            tls.alpn = ["http/1.1"];
          }
        }
        const out = {
          type: "trojan",
          tag: generateTag("Trojan", enableCustomTag, customTagName),
          server: address,
          server_port: parseInt(url.port || 443, 10),
          password: decodeURIComponent(url.username),
          tls: tls,
        };
        if (Object.keys(transport).length > 0) out.transport = transport;
        return out;
      } catch (error) {
        return null;
      }
    },
    convertHysteria2(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (
          !["hysteria2:", "hy2:"].includes(url.protocol.toLowerCase()) ||
          !url.hostname
        ) {
          return null;
        }
        const address = stripBrackets(url.hostname);
        const params = new URLSearchParams(url.search);
        const isInsecure =
          params.get("insecure") === "1" || params.get("allowInsecure") === "1";
        const out = {
          type: "hysteria2",
          tag: generateTag("Hysteria2", enableCustomTag, customTagName),
          server: address,
          server_port: parseInt(url.port || 443, 10),
          password:
            decodeURIComponent(url.username) || params.get("password") || "",
          tls: {
            enabled: true,
            server_name: params.get("sni") || address,
            insecure: isInsecure,
          },
        };
        if (params.get("obfs")) {
          out.obfs = {
            type: params.get("obfs"),
            password: params.get("obfs-password") || "",
          };
        }
        return out;
      } catch (error) {
        return null;
      }
    },
    convertHysteria(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (
          !["hysteria:", "hy:"].includes(url.protocol.toLowerCase()) ||
          !url.hostname
        ) {
          return null;
        }
        const address = stripBrackets(url.hostname);
        const params = new URLSearchParams(url.search);
        const isInsecure =
          params.get("insecure") === "1" || params.get("allowInsecure") === "1";
        const tls = {
          enabled: true,
          server_name: params.get("peer") || params.get("sni") || address,
          insecure: isInsecure,
        };
        if (params.get("alpn")) {
          tls.alpn = params.get("alpn").split(",").filter(Boolean);
        }
        const out = {
          type: "hysteria",
          tag: generateTag("Hysteria", enableCustomTag, customTagName),
          server: address,
          server_port: parseInt(url.port || 443, 10),
          up_mbps: parseInt(params.get("upmbps") || params.get("up") || 50, 10),
          down_mbps: parseInt(
            params.get("downmbps") || params.get("down") || 100,
            10,
          ),
          tls: tls,
        };
        const auth =
          params.get("auth") || decodeURIComponent(url.username || "");
        if (auth) out.auth_str = auth;
        const obfs = params.get("obfsParam") || params.get("obfs");
        if (obfs && obfs !== "none") out.obfs = obfs;
        return out;
      } catch (error) {
        return null;
      }
    },
    convertShadowsocks(input, enableCustomTag, customTagName) {
      try {
        let raw = input.trim();
        if (!/^ss:\/\//i.test(raw)) return null;
        const hashIdx = raw.indexOf("#");
        const hashPart = hashIdx !== -1 ? raw.slice(hashIdx) : "";
        const body = hashIdx !== -1 ? raw.slice(5, hashIdx) : raw.slice(5);
        if (!body.includes("@")) {
          const qIdx = body.indexOf("?");
          const b64Part = qIdx !== -1 ? body.slice(0, qIdx) : body;
          const qPart = qIdx !== -1 ? body.slice(qIdx) : "";
          const decodedAll = safeAtob(b64Part);
          if (decodedAll.includes("@")) {
            raw = "ss://" + decodedAll + qPart + hashPart;
          }
        }
        const url = new URL(raw);
        const server = stripBrackets(url.hostname);
        const port = parseInt(url.port, 10);
        if (!server || !port || isNaN(port)) return null;
        let method = "";
        let password = "";
        if (url.password) {
          method = decodeURIComponent(url.username);
          password = decodeURIComponent(url.password);
        } else {
          const decodedUserInfo = safeAtob(decodeURIComponent(url.username));
          const sep = decodedUserInfo.indexOf(":");
          if (sep === -1) return null;
          method = decodedUserInfo.slice(0, sep);
          password = decodedUserInfo.slice(sep + 1);
        }
        if (!method || !password) return null;
        return {
          type: "shadowsocks",
          tag: generateTag("SS", enableCustomTag, customTagName),
          server: server,
          server_port: port,
          method: method,
          password: password,
        };
      } catch (error) {
        return null;
      }
    },
    convertShadowsocksR(input, enableCustomTag, customTagName) {
      try {
        const raw = safeAtob(input.replace(/^ssr:\/\//i, ""));
        const parts = raw.split("/?");
        const mainParts = parts[0].split(":");
        if (mainParts.length < 6) return null;
        const server = mainParts[0];
        const port = parseInt(mainParts[1], 10);
        const protocol = mainParts[2];
        const method = mainParts[3];
        const obfs = mainParts[4];
        const password = safeAtob(mainParts[5]);
        const params = new URLSearchParams(parts[1] || "");
        const out = {
          type: "ssr",
          tag: generateTag("SSR", enableCustomTag, customTagName),
          server: server,
          server_port: port,
          method: method,
          password: password,
          protocol: protocol,
          obfs: obfs,
        };
        if (params.get("protoparam")) {
          out.protocol_param = safeAtob(params.get("protoparam"));
        }
        if (params.get("obfsparam")) {
          out.obfs_param = safeAtob(params.get("obfsparam"));
        }
        return out;
      } catch (error) {
        return null;
      }
    },
    convertAnytls(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (url.protocol.toLowerCase() !== "anytls:" || !url.hostname)
          return null;
        const address = stripBrackets(url.hostname);
        const params = new URLSearchParams(url.search);
        const isInsecure =
          params.get("allow_insecure") === "1" ||
          params.get("allowInsecure") === "1" ||
          params.get("insecure") === "1";
        const rawAlpn = params.get("alpn");
        const fp = params.get("fp") || params.get("fingerprint") || "chrome";
        const tls = {
          enabled: true,
          server_name: params.get("sni") || address,
          insecure: isInsecure,
          utls: { enabled: true, fingerprint: fp },
        };
        if (rawAlpn) tls.alpn = rawAlpn.split(",").filter(Boolean);
        return {
          type: "anytls",
          tag: generateTag("AnyTLS", enableCustomTag, customTagName),
          server: address,
          server_port: parseInt(url.port || 443, 10),
          password: decodeURIComponent(url.username || ""),
          tls: tls,
        };
      } catch (error) {
        return null;
      }
    },
    convertTuic(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (url.protocol.toLowerCase() !== "tuic:" || !url.hostname)
          return null;
        const address = stripBrackets(url.hostname);
        const params = new URLSearchParams(url.search);
        const isInsecure =
          params.get("allow_insecure") === "1" ||
          params.get("allowInsecure") === "1" ||
          params.get("insecure") === "1";
        const rawAlpn = params.get("alpn");
        const tls = {
          enabled: true,
          server_name: params.get("sni") || address,
          insecure: isInsecure,
        };
        if (rawAlpn) tls.alpn = rawAlpn.split(",").filter(Boolean);
        const out = {
          type: "tuic",
          tag: generateTag("TUIC", enableCustomTag, customTagName),
          server: address,
          server_port: parseInt(url.port || 443, 10),
          uuid: decodeURIComponent(url.username),
          password: decodeURIComponent(url.password || ""),
          congestion_control: params.get("congestion_control") || "bbr",
          tls: tls,
        };
        if (params.get("udp_relay_mode"))
          out.udp_relay_mode = params.get("udp_relay_mode");
        return out;
      } catch (error) {
        return null;
      }
    },
    convertWireguard(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (
          !["wireguard:", "wg:"].includes(url.protocol.toLowerCase()) ||
          !url.hostname
        ) {
          return null;
        }
        const address = stripBrackets(url.hostname);
        const params = new URLSearchParams(url.search);
        const privKey =
          decodeURIComponent(url.username || "") ||
          params.get("privatekey") ||
          params.get("private_key") ||
          "";
        const pubKey =
          params.get("publickey") ||
          params.get("public_key") ||
          params.get("peer_public_key") ||
          "";
        if (!privKey || !pubKey) return null;
        const localAddrRaw =
          params.get("address") || params.get("ip") || "172.16.0.2/32";
        const local_address = localAddrRaw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const out = {
          type: "wireguard",
          tag: generateTag("WireGuard", enableCustomTag, customTagName),
          server: address,
          server_port: parseInt(url.port || 51820, 10),
          local_address: local_address,
          private_key: privKey,
          peer_public_key: pubKey,
          mtu: parseInt(params.get("mtu") || 1420, 10),
        };
        const psk = params.get("psk") || params.get("pre_shared_key");
        if (psk) out.pre_shared_key = psk;
        const resRaw = params.get("reserved");
        if (resRaw) {
          const resArr = resRaw
            .split(",")
            .map((n) => parseInt(n.trim(), 10))
            .filter((n) => !isNaN(n));
          if (resArr.length === 3) out.reserved = resArr;
        }
        return out;
      } catch (error) {
        return null;
      }
    },
    convertSocks(input, enableCustomTag, customTagName) {
      try {
        const url = new URL(input);
        if (
          !["socks5:", "socks:"].includes(url.protocol.toLowerCase()) ||
          !url.hostname
        ) {
          return null;
        }
        const out = {
          type: "socks",
          tag: generateTag("SOCKS5", enableCustomTag, customTagName),
          server: stripBrackets(url.hostname),
          server_port: parseInt(url.port || 1080, 10),
          version: "5",
        };
        if (url.username) out.username = decodeURIComponent(url.username);
        if (url.password) out.password = decodeURIComponent(url.password);
        return out;
      } catch (error) {
        return null;
      }
    },
    parseLink(raw) {
      const lower = raw.toLowerCase();
      let ob = null;
      if (lower.startsWith("vmess://"))
        ob = this.convertVmess(raw, this.enableCustomTag, this.customTagName);
      else if (lower.startsWith("vless://"))
        ob = this.convertVless(raw, this.enableCustomTag, this.customTagName);
      else if (lower.startsWith("trojan://"))
        ob = this.convertTrojan(raw, this.enableCustomTag, this.customTagName);
      else if (lower.startsWith("hysteria2://") || lower.startsWith("hy2://"))
        ob = this.convertHysteria2(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      else if (lower.startsWith("hysteria://") || lower.startsWith("hy://"))
        ob = this.convertHysteria(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      else if (lower.startsWith("ss://"))
        ob = this.convertShadowsocks(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      else if (lower.startsWith("ssr://"))
        ob = this.convertShadowsocksR(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      else if (lower.startsWith("tuic://"))
        ob = this.convertTuic(raw, this.enableCustomTag, this.customTagName);
      else if (lower.startsWith("anytls://"))
        ob = this.convertAnytls(raw, this.enableCustomTag, this.customTagName);
      else if (lower.startsWith("wireguard://") || lower.startsWith("wg://"))
        ob = this.convertWireguard(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      else if (lower.startsWith("socks5://") || lower.startsWith("socks://"))
        ob = this.convertSocks(raw, this.enableCustomTag, this.customTagName);
      if (
        ob &&
        !["shadowsocks", "ssr", "wireguard", "socks"].includes(ob.type) &&
        !this.targetCore.endsWith("-onering") &&
        !this.enableOnering &&
        this.enableCustomSni &&
        this.customSniName &&
        this.customSniName.trim()
      ) {
        const sniVal = this.customSniName
          .trim()
          .replace(/^https?:\/\//i, "")
          .replace(/\/.*$/, "");
        const isReality = ob.tls && ob.tls.reality && ob.tls.reality.enabled;
        if (!isReality) {
          const origHost =
            (ob.transport &&
              ob.transport.headers &&
              ob.transport.headers.Host) ||
            (ob.tls && ob.tls.server_name) ||
            ob.server;
          let finalSni = sniVal;
          if (
            this.syncSniToHost &&
            origHost &&
            !isIpAddress(origHost) &&
            !sniVal.endsWith("." + origHost) &&
            sniVal !== origHost
          ) {
            finalSni = sniVal + "." + origHost;
            ob.server = sniVal;
          }
          if (!ob.tls) ob.tls = { enabled: false };
          if (ob.tls.enabled) {
            ob.tls.server_name = finalSni;
          } else {
            ob.server = sniVal;
          }
          if (
            this.syncSniToHost &&
            ob.transport &&
            (ob.transport.type === "ws" || ob.transport.type === "httpupgrade")
          ) {
            if (!ob.transport.headers) ob.transport.headers = {};
            ob.transport.headers.Host = finalSni;
          }
        }
      }
      return ob;
    },
    xrayJsonToLinks(jsonStr) {
      const parsed = JSON.parse(jsonStr);
      const list = Array.isArray(parsed) ? parsed : parsed.outbounds || [];
      const links = [];
      list.forEach((ob) => {
        if (!ob || (ob.tls && ob.tls.server_name && ob.tls.server_name.startsWith("onering:")) || !ob.protocol) return;
        const proto = ob.protocol.toLowerCase();
        if (["freedom", "blackhole", "dns"].includes(proto)) return;
        const ss = ob.streamSettings || {};
        const net = ss.network || "tcp";
        const transport = {};
        if (net === "ws") {
          transport.type = "ws";
          if (ss.wsSettings && ss.wsSettings.path) transport.path = ss.wsSettings.path;
          if (ss.wsSettings && ss.wsSettings.host) transport.headers = { Host: ss.wsSettings.host };
        } else if (net === "xhttp" || net === "splithttp") {
          transport.type = "xhttp";
          if (ss.xhttpSettings && ss.xhttpSettings.path) transport.path = ss.xhttpSettings.path;
          if (ss.xhttpSettings && ss.xhttpSettings.host) transport.headers = { Host: ss.xhttpSettings.host };
        } else if (net === "grpc") {
          transport.type = "grpc";
          if (ss.grpcSettings && ss.grpcSettings.serviceName) transport.service_name = ss.grpcSettings.serviceName;
        } else if (net === "httpupgrade") {
          transport.type = "httpupgrade";
          if (ss.httpupgradeSettings && ss.httpupgradeSettings.path) transport.path = ss.httpupgradeSettings.path;
          if (ss.httpupgradeSettings && ss.httpupgradeSettings.host) transport.headers = { Host: ss.httpupgradeSettings.host };
        }
        let tls = { enabled: false };
        if (ss.security === "tls" && ss.tlsSettings) {
          let rawSni = ss.tlsSettings.serverName || "";
          if (rawSni.startsWith("onering:")) {
            const orParts = rawSni.split(":");
            if (orParts.length >= 3) rawSni = orParts[1];
          }
          tls = {
            enabled: true,
            server_name: rawSni,
            insecure: !!ss.tlsSettings.allowInsecure,
            utls: { enabled: true, fingerprint: ss.tlsSettings.fingerprint || "chrome" },
          };
          if (Array.isArray(ss.tlsSettings.alpn)) tls.alpn = ss.tlsSettings.alpn;
        } else if (ss.security === "reality" && ss.realitySettings) {
          tls = {
            enabled: true,
            server_name: ss.realitySettings.serverName || "",
            utls: { enabled: true, fingerprint: ss.realitySettings.fingerprint || "chrome" },
            reality: {
              enabled: true,
              public_key: ss.realitySettings.publicKey || "",
              short_id: ss.realitySettings.shortId || "",
            },
          };
        }
        if (proto === "vless" && ob.settings && ob.settings.vnext && ob.settings.vnext[0]) {
          const v = ob.settings.vnext[0];
          const u = (v.users && v.users[0]) || {};
          const l = convertToVless({
            tag: ob.tag || "vless",
            server: v.address,
            server_port: v.port,
            uuid: u.id,
            flow: u.flow || "",
            transport,
            tls,
          });
          if (l) links.push(l);
        } else if (proto === "vmess" && ob.settings && ob.settings.vnext && ob.settings.vnext[0]) {
          const v = ob.settings.vnext[0];
          const u = (v.users && v.users[0]) || {};
          const l = convertToVmess({
            tag: ob.tag || "vmess",
            server: v.address,
            server_port: v.port,
            uuid: u.id,
            alter_id: u.alterId || 0,
            security: u.security || "auto",
            transport,
            tls,
          });
          if (l) links.push(l);
        } else if (proto === "trojan" && ob.settings && ob.settings.servers && ob.settings.servers[0]) {
          const s = ob.settings.servers[0];
          const l = convertToTrojan({
            tag: ob.tag || "trojan",
            server: s.address,
            server_port: s.port,
            password: s.password,
            transport,
            tls,
          });
          if (l) links.push(l);
        } else if (proto === "shadowsocks" && ob.settings && ob.settings.servers && ob.settings.servers[0]) {
          const s = ob.settings.servers[0];
          const l = convertToShadowsocks({
            tag: ob.tag || "ss",
            server: s.address,
            server_port: s.port,
            method: s.method,
            password: s.password,
          });
          if (l) links.push(l);
        } else if (proto === "wireguard" && ob.settings && ob.settings.peers && ob.settings.peers[0]) {
          const p = ob.settings.peers[0];
          const ep = String(p.endpoint || "");
          const lastColon = ep.lastIndexOf(":");
          const srv = lastColon !== -1 ? ep.slice(0, lastColon) : ep;
          const prt = lastColon !== -1 ? parseInt(ep.slice(lastColon + 1), 10) : 51820;
          const l = convertToWireguard({
            tag: ob.tag || "wireguard",
            server: srv,
            server_port: prt,
            private_key: ob.settings.secretKey,
            peer_public_key: p.publicKey,
            pre_shared_key: p.preSharedKey,
            local_address: ob.settings.address,
            reserved: ob.settings.reserved,
            mtu: ob.settings.mtu,
          });
          if (l) links.push(l);
        } else if (proto === "socks" && ob.settings && ob.settings.servers && ob.settings.servers[0]) {
          const s = ob.settings.servers[0];
          const u = (s.users && s.users[0]) || {};
          const l = convertToSocks({
            tag: ob.tag || "socks5",
            server: s.address,
            server_port: s.port,
            username: u.user || "",
            password: u.pass || "",
          });
          if (l) links.push(l);
        }
      });
      return links;
    },
    mihomoYamlToLinks(yamlStr) {
      const links = [];
      const m = yamlStr.match(/^proxies:\s*\n([\s\S]*?)(?=^[a-zA-Z0-9_-]+:|\Z)/m);
      if (!m) return links;
      const items = m[1].split(/^\s*-\s+/m).map((s) => s.trim()).filter(Boolean);
      items.forEach((block) => {
        const getF = (key) => {
          const rx = new RegExp("^\\s*" + key + "\\s*:\\s*(.+)$", "m");
          const found = block.match(rx);
          if (!found) return "";
          return found[1].trim().replace(/^["']|["']$/g, "");
        };
        const type = getF("type").toLowerCase();
        const name = getF("name") || type;
        const server = getF("server");
        const port = parseInt(getF("port"), 10);
        if (!type || !server || !port) return;
        const net = getF("network") || "tcp";
        const path = getF("path");
        const host = getF("Host");
        const grpcSvc = getF("grpc-service-name");
        const transport = {};
        if (net === "ws") {
          transport.type = "ws";
          if (path) transport.path = path;
          if (host) transport.headers = { Host: host };
        } else if (net === "xhttp") {
          transport.type = "xhttp";
          if (path) transport.path = path;
          const xHost = getF("host") || host;
          if (xHost) transport.headers = { Host: xHost };
          const xMode = getF("mode");
          if (xMode) transport.mode = xMode;
        } else if (net === "grpc") {
          transport.type = "grpc";
          if (grpcSvc) transport.service_name = grpcSvc;
        }
        const tlsEnabled = getF("tls") === "true" || ["trojan", "hysteria2", "hysteria", "tuic", "anytls"].includes(type);
        let sni = getF("servername") || getF("sni") || "";
        if (sni.startsWith("onering:")) {
          const p = sni.split(":");
          if (p.length >= 3) sni = p[1];
        }
        const fp = getF("client-fingerprint") || "chrome";
        const pbk = getF("public-key");
        const sid = getF("short-id");
        const tls = {
          enabled: tlsEnabled,
          server_name: sni,
          insecure: getF("skip-cert-verify") === "true",
          utls: { enabled: true, fingerprint: fp },
        };
        if (pbk) tls.reality = { enabled: true, public_key: pbk, short_id: sid };
        let l = null;
        if (type === "vless") {
          l = convertToVless({ tag: name, server, server_port: port, uuid: getF("uuid"), flow: getF("flow"), transport, tls });
        } else if (type === "vmess") {
          l = convertToVmess({ tag: name, server, server_port: port, uuid: getF("uuid"), alter_id: parseInt(getF("alterId") || 0, 10), security: getF("cipher") || "auto", transport, tls });
        } else if (type === "trojan") {
          l = convertToTrojan({ tag: name, server, server_port: port, password: getF("password"), transport, tls });
        } else if (type === "ss" || type === "shadowsocks") {
          l = convertToShadowsocks({ tag: name, server, server_port: port, method: getF("cipher"), password: getF("password") });
        } else if (type === "hysteria2") {
          l = convertToHysteria2({ tag: name, server, server_port: port, password: getF("password"), tls, obfs: getF("obfs") ? { type: getF("obfs"), password: getF("obfs-password") } : undefined });
        } else if (type === "hysteria") {
          l = convertToHysteria({ tag: name, server, server_port: port, auth_str: getF("auth-str"), obfs: getF("obfs"), up_mbps: parseInt(getF("up") || 50, 10), down_mbps: parseInt(getF("down") || 100, 10), tls });
        } else if (type === "tuic") {
          l = convertToTuic({ tag: name, server, server_port: port, uuid: getF("uuid"), password: getF("password"), congestion_control: getF("congestion-controller") || "bbr", udp_relay_mode: getF("udp-relay-mode"), tls });
        } else if (type === "anytls") {
          l = convertToAnytls({ tag: name, server, server_port: port, password: getF("password"), tls });
        } else if (type === "wireguard") {
          l = convertToWireguard({ tag: name, server, server_port: port, private_key: getF("private-key"), peer_public_key: getF("public-key"), pre_shared_key: getF("pre-shared-key"), local_address: getF("ip") ? [getF("ip") + "/32"] : ["172.16.0.2/32"], mtu: parseInt(getF("mtu") || 1420, 10) });
        } else if (type === "socks5") {
          l = convertToSocks({ tag: name, server, server_port: port, username: getF("username"), password: getF("password") });
        }
        if (l) links.push(l);
      });
      return links;
    },
    reverseToLinks() {
      const src = this.rawLinks.trim() || this.jsonOutput.trim();
      if (!src) {
        return Swal.fire({
          icon: "warning",
          title: "Konten Kosong",
          text: "Tempel konfigurasi JSON/YAML di kolom Input atau muat profil terlebih dahulu.",
        });
      }
      let links = [];
      try {
        if (src.startsWith("{") || src.startsWith("[")) {
          const parsed = JSON.parse(src);
          const list = Array.isArray(parsed) ? parsed : parsed.outbounds || [];
          const isXray = list.some((x) => x && x.protocol);
          links = isXray ? this.xrayJsonToLinks(src) : this.singboxJsonToLinks(src);
        } else if (/^proxies\s*:/m.test(src)) {
          links = this.mihomoYamlToLinks(src);
        } else {
          return Swal.fire({
            icon: "warning",
            title: "Format Tidak Dikenali",
            text: "Pastikan konten berupa JSON (Sing-box/Xray) atau YAML (Mihomo/Meow) yang memiliki daftar proxies/outbounds.",
          });
        }
        if (links.length === 0) {
          return Swal.fire({
            icon: "warning",
            title: "Akun Tidak Ditemukan",
            text: "Tidak ada node proxy valid yang dapat diekstrak menjadi link.",
          });
        }
        this.isOutputYaml = false;
        this.isOutputJson = false;
        this.jsonOutput = links.join("\n");
        this.showToast(links.length + " link akun berhasil diekstrak!", "success");
      } catch (e) {
        Swal.fire({
          icon: "error",
          title: "Gagal Reverse Config",
          text: e.message,
        });
      }
    },
    singboxJsonToLinks(jsonStr) {
      const parsed = JSON.parse(jsonStr);
      const list = Array.isArray(parsed)
        ? parsed
        : (parsed.outbounds || []).concat(parsed.endpoints || []);
      const links = [];
      list.forEach((ob) => {
        if (!ob || (ob.tls && ob.tls.server_name && ob.tls.server_name.startsWith("onering:")) || !ob.type) return;
        let link = null;
        if (ob.type === "vmess") link = convertToVmess(ob);
        else if (ob.type === "vless") link = convertToVless(ob);
        else if (ob.type === "trojan") link = convertToTrojan(ob);
        else if (ob.type === "hysteria2") link = convertToHysteria2(ob);
        else if (ob.type === "hysteria") link = convertToHysteria(ob);
        else if (ob.type === "shadowsocks") link = convertToShadowsocks(ob);
        else if (ob.type === "tuic") link = convertToTuic(ob);
        else if (ob.type === "anytls") link = convertToAnytls(ob);
        else if (ob.type === "wireguard") {
          if (Array.isArray(ob.peers) && ob.peers[0]) {
            const p0 = ob.peers[0];
            link = convertToWireguard({
              tag: ob.tag,
              server: p0.address,
              server_port: p0.port,
              private_key: ob.private_key,
              peer_public_key: p0.public_key,
              pre_shared_key: p0.pre_shared_key,
              local_address: ob.address,
              reserved: p0.reserved,
              mtu: ob.mtu,
            });
          } else {
            link = convertToWireguard(ob);
          }
        } else if (ob.type === "socks") link = convertToSocks(ob);
        if (link) links.push(link);
      });
      return links;
    },
    buildSingboxInbounds() {
      const net = this.networkMode || "tproxy";
      const tunAddresses = this.ipv6
        ? ["172.19.0.1/30", "fdfe:dcba:9876::1/126"]
        : ["172.19.0.1/30"];
      const mixedIn = {
        type: "mixed",
        tag: "mixed-in",
        listen: "127.0.0.1",
        listen_port: 7890,
      };
      const dnsIn = {
        type: "direct",
        tag: "dns-in",
        listen: "::",
        listen_port: 1053,
      };
      if (net === "tun" || net === "tun-auto") {
        return [
          {
            type: "tun",
            tag: "tun-in",
            interface_name: "tun0",
            address: tunAddresses,
            mtu: 1420,
            auto_route: net === "tun-auto",
            strict_route: net === "tun-auto",
          },
          mixedIn,
          dnsIn,
        ];
      }
      if (net === "mixed") {
        return [
          {
            type: "redirect",
            tag: "redirect-in",
            listen: "::",
            listen_port: 9797,
          },
          {
            type: "tun",
            tag: "tun-in",
            interface_name: "tun0",
            address: tunAddresses,
            mtu: 1420,
            auto_route: false,
            strict_route: false,
          },
          mixedIn,
          dnsIn,
        ];
      }
      if (net === "redirect") {
        return [
          {
            type: "redirect",
            tag: "redirect-in",
            listen: "::",
            listen_port: 9797,
          },
          mixedIn,
          dnsIn,
        ];
      }
      if (net === "enhance") {
        return [
          {
            type: "redirect",
            tag: "redirect-in",
            listen: "::",
            listen_port: 9797,
          },
          {
            type: "tproxy",
            tag: "tproxy-in",
            listen: "::",
            listen_port: 9898,
            network: "udp",
          },
          mixedIn,
          dnsIn,
        ];
      }
      return [
        { type: "tproxy", tag: "tproxy-in", listen: "::", listen_port: 9898 },
        mixedIn,
        dnsIn,
      ];
    },
    buildXrayConfig(proxyOutbounds) {
      const orBugs =
        this.targetCore.endsWith("-onering") || this.enableOnering
          ? this.customSniName
              .split(/[\s,;]+/)
              .map((b) =>
                b
                  .trim()
                  .replace(/^https?:\/\//i, "")
                  .replace(/\/.*$/, ""),
              )
              .filter(Boolean)
          : [];
      if (
        (this.targetCore.endsWith("-onering") || this.enableOnering) &&
        orBugs.length > 0 &&
        Array.isArray(proxyOutbounds)
      ) {
        const expanded = [];
        proxyOutbounds.forEach((ob) => {
          if (
            !ob ||
            !["vless", "vmess", "trojan", "shadowsocks"].includes(ob.type)
          ) {
            expanded.push(ob);
            return;
          }
          orBugs.forEach((bugUse) => {
            const copy = JSON.parse(JSON.stringify(ob));
            const origHost =
              (copy.transport &&
                copy.transport.headers &&
                copy.transport.headers.Host) ||
              (copy.tls &&
              copy.tls.server_name &&
              copy.tls.server_name !== bugUse
                ? copy.tls.server_name
                : "") ||
              copy.server;
            copy.server = bugUse;
            if (!copy.tls) copy.tls = { enabled: true };
            copy.tls.server_name = "onering:" + origHost + ":" + bugUse;
            if (orBugs.length > 1) {
              const shortBug = bugUse.split(".").slice(-2).join(".");
              copy.tag = copy.tag + " [" + shortBug + "]";
            }
            expanded.push(copy);
          });
        });
        proxyOutbounds = expanded;
      }
      const xrayOutbounds = [];
      proxyOutbounds.forEach((ob) => {
        if (
          !ob ||
          ![
            "vless",
            "vmess",
            "trojan",
            "shadowsocks",
            "wireguard",
            "socks",
          ].includes(ob.type)
        )
          return;
        const streamSettings = {
          sockopt: { mark: 666 },
        };
        if (ob.transport && ob.transport.type) {
          const t = ob.transport.type;
          if (t === "ws") {
            streamSettings.network = "ws";
            streamSettings.wsSettings = { path: ob.transport.path || "/" };
            if (ob.transport.headers && ob.transport.headers.Host) {
              streamSettings.wsSettings.host = ob.transport.headers.Host;
            }
          } else if (t === "xhttp" || t === "splithttp") {
            streamSettings.network = "xhttp";
            streamSettings.xhttpSettings = {
              path: ob.transport.path || "/",
              mode: ob.transport.mode || "auto",
            };
            if (ob.transport.headers && ob.transport.headers.Host) {
              streamSettings.xhttpSettings.host = ob.transport.headers.Host;
            }
            if (ob.transport.extra) {
              streamSettings.xhttpSettings.extra = ob.transport.extra;
            }
          } else if (t === "grpc") {
            streamSettings.network = "grpc";
            streamSettings.grpcSettings = {
              serviceName: ob.transport.service_name || "",
            };
          } else if (t === "httpupgrade") {
            streamSettings.network = "httpupgrade";
            streamSettings.httpupgradeSettings = {
              path: ob.transport.path || "/",
            };
            if (ob.transport.headers && ob.transport.headers.Host) {
              streamSettings.httpupgradeSettings.host =
                ob.transport.headers.Host;
            }
          }
        }
        if (ob.tls && ob.tls.enabled) {
          if (ob.tls.reality && ob.tls.reality.enabled) {
            streamSettings.security = "reality";
            streamSettings.realitySettings = {
              serverName: ob.tls.server_name || ob.server,
              fingerprint: (ob.tls.utls && ob.tls.utls.fingerprint) || "chrome",
              publicKey: ob.tls.reality.public_key || "",
              shortId: ob.tls.reality.short_id || "",
              spiderX: "/",
            };
          } else {
            streamSettings.security = "tls";
            streamSettings.tlsSettings = {
              serverName: ob.tls.server_name || ob.server,
              allowInsecure: !!ob.tls.insecure,
              fingerprint: (ob.tls.utls && ob.tls.utls.fingerprint) || "chrome",
            };
            if (Array.isArray(ob.tls.alpn) && ob.tls.alpn.length > 0) {
              streamSettings.tlsSettings.alpn = ob.tls.alpn;
            }
          }
        }
        if (ob.type === "vless") {
          const user = { id: ob.uuid, encryption: "none" };
          if (ob.flow) user.flow = ob.flow;
          xrayOutbounds.push({
            tag: ob.tag || "proxy",
            protocol: "vless",
            settings: {
              vnext: [
                { address: ob.server, port: ob.server_port, users: [user] },
              ],
            },
            streamSettings: streamSettings,
          });
        } else if (ob.type === "vmess") {
          xrayOutbounds.push({
            tag: ob.tag || "proxy",
            protocol: "vmess",
            settings: {
              vnext: [
                {
                  address: ob.server,
                  port: ob.server_port,
                  users: [
                    {
                      id: ob.uuid,
                      alterId: ob.alter_id || 0,
                      security: ob.security || "auto",
                    },
                  ],
                },
              ],
            },
            streamSettings: streamSettings,
          });
        } else if (ob.type === "trojan") {
          xrayOutbounds.push({
            tag: ob.tag || "proxy",
            protocol: "trojan",
            settings: {
              servers: [
                {
                  address: ob.server,
                  port: ob.server_port,
                  password: ob.password || "",
                },
              ],
            },
            streamSettings: streamSettings,
          });
        } else if (ob.type === "shadowsocks") {
          xrayOutbounds.push({
            tag: ob.tag || "proxy",
            protocol: "shadowsocks",
            settings: {
              servers: [
                {
                  address: ob.server,
                  port: ob.server_port,
                  method: ob.method,
                  password: ob.password || "",
                },
              ],
            },
            streamSettings: streamSettings,
          });
        } else if (ob.type === "wireguard") {
          const peer = {
            publicKey: ob.peer_public_key,
            endpoint: formatHost(ob.server) + ":" + ob.server_port,
          };
          if (ob.pre_shared_key) peer.preSharedKey = ob.pre_shared_key;
          const wgSettings = {
            secretKey: ob.private_key,
            address: ob.local_address || ["172.16.0.2/32"],
            peers: [peer],
            mtu: ob.mtu || 1420,
          };
          if (Array.isArray(ob.reserved)) wgSettings.reserved = ob.reserved;
          xrayOutbounds.push({
            tag: ob.tag || "wireguard",
            protocol: "wireguard",
            settings: wgSettings,
            streamSettings: { sockopt: { mark: 666 } },
          });
        } else if (ob.type === "socks") {
          const srv = { address: ob.server, port: ob.server_port };
          if (ob.username) {
            srv.users = [{ user: ob.username, pass: ob.password || "" }];
          }
          xrayOutbounds.push({
            tag: ob.tag || "socks",
            protocol: "socks",
            settings: { servers: [srv] },
            streamSettings: { sockopt: { mark: 666 } },
          });
        }
      });

      if (xrayOutbounds.length === 0) {
        throw new Error(
          "Xray-core mendukung VLESS, VMess, Trojan, Shadowsocks, WireGuard, dan SOCKS5.",
        );
      }
      if (this.outputMode === "outbound") {
        return { outbounds: xrayOutbounds };
      }

      const net = this.networkMode || "tproxy";
      const mainInbound = {
        tag: net === "redirect" ? "redirect-in" : "tproxy-in",
        port: net === "redirect" ? 9797 : 9898,
        protocol: "dokodemo-door",
        settings: { network: "tcp,udp", followRedirect: true },
        sniffing: { enabled: true, destOverride: ["http", "tls", "quic"] },
        streamSettings: {
          sockopt: { tproxy: net === "redirect" ? "redirect" : "tproxy" },
        },
      };

      const proxyTags = xrayOutbounds.map((o) => o.tag);
      const useBalancer = proxyTags.length > 1;
      const isRulesOrMulti =
        this.outputMode === "rules" || this.outputMode === "multidns";
      const googleTag = proxyTags[1] || proxyTags[0];
      const regionTag = proxyTags[proxyTags.length - 1] || proxyTags[0];

      const rules = [
        { type: "field", inboundTag: ["dns-in"], outboundTag: "dns-out" },
        {
          type: "field",
          inboundTag: ["dns-internal"],
          ip: ["223.5.5.5"],
          outboundTag: "direct",
        },
        useBalancer
          ? {
              type: "field",
              inboundTag: ["dns-internal"],
              balancerTag: "proxy-balancer",
            }
          : {
              type: "field",
              inboundTag: ["dns-internal"],
              outboundTag: proxyTags[0],
            },
        { type: "field", network: "udp", port: "443", outboundTag: "block" },
        {
          type: "field",
          domain: [
            "geosite:category-ads-all",
            "domain:byteoversea.com",
            "domain:yahoo.com",
            "domain:getsentry.com",
            "domain:sentry.io",
            "domain:yandex.ru",
            "domain:yandex.net",
            "domain:miui.com",
            "domain:doubleclick.net",
            "domain:googlesyndication.com",
            "domain:googleadservices.com",
            "domain:hotjar.com",
            "domain:clarity.ms",
            "domain:taboola.com",
            "domain:outbrain.com",
            "domain:scorecardresearch.com",
            "domain:criteo.com",
          ],
          outboundTag: "block",
        },
        { type: "field", ip: ["geoip:private"], outboundTag: "direct" },
      ];
      if (isRulesOrMulti) {
        if (this.outputMode === "multidns") {
          rules.push({
            type: "field",
            domain: ["geosite:category-games"],
            outboundTag: "direct",
          });
        }
        if (useBalancer) {
          rules.push({
            type: "field",
            domain: ["geosite:google", "geosite:youtube", "geosite:openai"],
            outboundTag: googleTag,
          });
        }
        rules.push({
          type: "field",
          domain: [
            "domain:id",
            "domain:co.id",
            "domain:go.id",
            "domain:ac.id",
            "domain:web.id",
            "domain:my.id",
          ],
          outboundTag: useBalancer ? regionTag : "direct",
        });
        rules.push({
          type: "field",
          ip: ["geoip:id"],
          outboundTag: useBalancer ? regionTag : "direct",
        });
      }
      rules.push(
        useBalancer
          ? { type: "field", network: "tcp,udp", balancerTag: "proxy-balancer" }
          : { type: "field", network: "tcp,udp", outboundTag: proxyTags[0] },
      );

      const routing = {
        domainStrategy: "IPIfNonMatch",
        rules: rules,
      };
      if (useBalancer) {
        routing.balancers = [
          {
            tag: "proxy-balancer",
            selector: proxyTags,
            fallbackTag: proxyTags[0],
            strategy: { type: "leastPing" },
          },
        ];
      }

      const fullCfg = {
        log: { loglevel: "none" },
        dns: {
          tag: "dns-internal",
          queryStrategy: "UseIPv4",
          servers: [
            {
              address: "223.5.5.5",
              domains: Array.from(
                new Set(
                  proxyOutbounds
                    .map((p) => p.server)
                    .filter((s) => s && !/^[0-9.:]+$/.test(s)),
                ),
              ),
              skipFallback: true,
            },
            "1.1.1.1",
            "8.8.8.8",
          ],
        },
        inbounds: [
          mainInbound,
          {
            tag: "dns-in",
            port: 1053,
            protocol: "dokodemo-door",
            settings: { address: "1.1.1.1", port: 53, network: "tcp,udp" },
          },
        ],
        outbounds: xrayOutbounds.concat([
          {
            tag: "direct",
            protocol: "freedom",
            streamSettings: { sockopt: { mark: 666 } },
          },
          { tag: "block", protocol: "blackhole" },
          { tag: "dns-out", protocol: "dns" },
        ]),
        routing: routing,
      };
      if (useBalancer) {
        fullCfg.observatory = {
          subjectSelector: proxyTags,
          probeUrl: "http://gstatic.com",
          probeInterval: "30s",
        };
      }
      return fullCfg;
    },
    buildMihomoConfig(proxyOutbounds) {
      const yamlProxies = ["proxies:"];

      proxyOutbounds.forEach((ob) => {
        yamlProxies.push("  - name: " + JSON.stringify(ob.tag));
        const mhType =
          ob.type === "shadowsocks"
            ? "ss"
            : ob.type === "socks"
              ? "socks5"
              : ob.type;
        yamlProxies.push("    type: " + mhType);
        yamlProxies.push("    server: " + JSON.stringify(ob.server));
        yamlProxies.push("    port: " + ob.server_port);

        if (ob.type === "vmess") {
          yamlProxies.push("    uuid: " + ob.uuid);
          yamlProxies.push("    alterId: " + (ob.alter_id || 0));
          yamlProxies.push("    cipher: " + (ob.security || "auto"));
        } else if (ob.type === "vless") {
          yamlProxies.push("    uuid: " + ob.uuid);
          if (ob.flow) yamlProxies.push("    flow: " + ob.flow);
        } else if (ob.type === "trojan") {
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
        } else if (ob.type === "hysteria2") {
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
          if (ob.obfs && ob.obfs.type) {
            yamlProxies.push("    obfs: " + ob.obfs.type);
            if (ob.obfs.password) {
              yamlProxies.push(
                "    obfs-password: " + JSON.stringify(ob.obfs.password),
              );
            }
          }
        } else if (ob.type === "hysteria") {
          if (ob.auth_str) {
            yamlProxies.push("    auth-str: " + JSON.stringify(ob.auth_str));
          }
          if (ob.obfs) {
            yamlProxies.push("    obfs: " + JSON.stringify(ob.obfs));
          }
          yamlProxies.push("    up: " + (ob.up_mbps || 50));
          yamlProxies.push("    down: " + (ob.down_mbps || 100));
        } else if (ob.type === "shadowsocks") {
          yamlProxies.push("    cipher: " + ob.method);
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
        } else if (ob.type === "ssr") {
          yamlProxies.push("    cipher: " + ob.method);
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
          yamlProxies.push("    protocol: " + ob.protocol);
          yamlProxies.push("    obfs: " + ob.obfs);
          if (ob.protocol_param) {
            yamlProxies.push(
              "    protocol-param: " + JSON.stringify(ob.protocol_param),
            );
          }
          if (ob.obfs_param) {
            yamlProxies.push(
              "    obfs-param: " + JSON.stringify(ob.obfs_param),
            );
          }
        } else if (ob.type === "tuic") {
          yamlProxies.push("    uuid: " + ob.uuid);
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
          yamlProxies.push(
            "    congestion-controller: " + (ob.congestion_control || "bbr"),
          );
          if (ob.udp_relay_mode) {
            yamlProxies.push("    udp-relay-mode: " + ob.udp_relay_mode);
          }
        } else if (ob.type === "anytls") {
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
        } else if (ob.type === "wireguard") {
          const ipOnly = (
            (ob.local_address && ob.local_address[0]) ||
            "172.16.0.2/32"
          ).split("/")[0];
          yamlProxies.push("    ip: " + ipOnly);
          yamlProxies.push(
            "    private-key: " + JSON.stringify(ob.private_key),
          );
          yamlProxies.push(
            "    public-key: " + JSON.stringify(ob.peer_public_key),
          );
          if (ob.pre_shared_key) {
            yamlProxies.push(
              "    pre-shared-key: " + JSON.stringify(ob.pre_shared_key),
            );
          }
          if (Array.isArray(ob.reserved)) {
            yamlProxies.push("    reserved: " + JSON.stringify(ob.reserved));
          }
          yamlProxies.push("    mtu: " + (ob.mtu || 1420));
          yamlProxies.push("    remote-dns-resolve: true");
        } else if (ob.type === "socks") {
          if (ob.username) {
            yamlProxies.push("    username: " + JSON.stringify(ob.username));
            yamlProxies.push(
              "    password: " + JSON.stringify(ob.password || ""),
            );
          }
        }

        yamlProxies.push("    udp: true");

        if (ob.tls && ob.tls.enabled) {
          yamlProxies.push("    tls: true");
          yamlProxies.push(
            (ob.type === "hysteria2" ||
            ob.type === "hysteria" ||
            ob.type === "tuic" ||
            ob.type === "anytls"
              ? "    sni: "
              : "    servername: ") +
              JSON.stringify(ob.tls.server_name || ob.server),
          );
          yamlProxies.push("    skip-cert-verify: true");
          if (Array.isArray(ob.tls.alpn) && ob.tls.alpn.length > 0) {
            yamlProxies.push("    alpn: " + JSON.stringify(ob.tls.alpn));
          }
          if (ob.tls.utls && ob.tls.utls.fingerprint) {
            yamlProxies.push(
              "    client-fingerprint: " + ob.tls.utls.fingerprint,
            );
          }
          if (ob.tls.reality && ob.tls.reality.enabled) {
            yamlProxies.push("    reality-opts:");
            yamlProxies.push(
              "      public-key: " + (ob.tls.reality.public_key || ""),
            );
            if (ob.tls.reality.short_id) {
              yamlProxies.push("      short-id: " + ob.tls.reality.short_id);
            }
          }
        }

        if (
          ob.transport &&
          (ob.transport.type === "ws" || ob.transport.type === "httpupgrade")
        ) {
          yamlProxies.push("    network: ws");
          yamlProxies.push("    ws-opts:");
          yamlProxies.push(
            "      path: " + JSON.stringify(ob.transport.path || "/"),
          );
          if (ob.transport.headers && ob.transport.headers.Host) {
            yamlProxies.push("      headers:");
            yamlProxies.push(
              "        Host: " + JSON.stringify(ob.transport.headers.Host),
            );
          }
          if (ob.transport.type === "httpupgrade") {
            yamlProxies.push("      v2ray-http-upgrade: true");
            yamlProxies.push("      v2ray-http-upgrade-fast-open: false");
          }
        } else if (ob.transport && ob.transport.type === "xhttp") {
          yamlProxies.push("    network: xhttp");
          yamlProxies.push("    xhttp-opts:");
          yamlProxies.push(
            "      path: " + JSON.stringify(ob.transport.path || "/"),
          );
          if (ob.transport.headers && ob.transport.headers.Host) {
            yamlProxies.push(
              "      host: " + JSON.stringify(ob.transport.headers.Host),
            );
          }
          if (ob.transport.mode) {
            yamlProxies.push(
              "      mode: " + JSON.stringify(ob.transport.mode),
            );
          }
        } else if (ob.transport && ob.transport.type === "grpc") {
          yamlProxies.push("    network: grpc");
          yamlProxies.push("    grpc-opts:");
          yamlProxies.push(
            "      grpc-service-name: " +
              JSON.stringify(ob.transport.service_name || ""),
          );
        }
      });

      const proxiesBlock = yamlProxies.join("\n");
      if (this.outputMode === "outbound") {
        return proxiesBlock + "\n";
      }

      const tags = proxyOutbounds.map((o) => o.tag || "proxy");
      const mhTags = proxyOutbounds
        .map((o) => "      - " + JSON.stringify(o.tag || "proxy"))
        .join("\n");
      const isFakeIp = this.singboxDnsMode === "fakeip";
      const dnsModeStr = isFakeIp ? "fake-ip" : "redir-host";
      const isTun =
        this.networkMode === "tun" ||
        this.networkMode === "tun-auto" ||
        this.networkMode === "mixed";
      const isAutoRoute = this.networkMode === "tun-auto";
      const ipv6Str = this.ipv6 ? "true" : "false";
      const tunInet6 = this.ipv6
        ? "\n  inet6-address:\n    - fdfe:dcba:9876::1/126"
        : "";
      const tunOnlyBlock = `\n\ntun:\n  enable: ${isTun ? "true" : "false"}\n  device: tun0\n  stack: gvisor\n  inet4-address:\n    - 172.19.0.1/30${tunInet6}\n  mtu: 1420\n  auto-route: ${isAutoRoute ? "true" : "false"}\n  auto-detect-interface: ${isAutoRoute ? "true" : "false"}\n  dns-hijack:\n    - any:53\n    - tcp://any:53`;
      const tunAndSnifferBlock = `${tunOnlyBlock}\n\nsniffer:\n  enable: true\n  force-dns-mapping: true\n  parse-pure-ip: true\n  override-destination: false\n  sniff:\n    HTTP:\n      ports: [80]\n      override-destination: true\n    TLS:\n      ports: [443, 8443]\n    QUIC:\n      ports: [443, 8443]`;
      const fakeIpCfg = isFakeIp
        ? '\n  fake-ip-range: 198.18.0.1/16\n  fake-ip6-range: fc00::/18\n  fake-ip-filter:\n    - "*.lan"\n    - "+.pool.ntp.org"'
        : "";
      const pingUrl = "http://gstatic.com";

      const ebpfBlock = (this.networkMode === "ebpf" || this.targetCore.endsWith("-ebpf")) ? "\nlisteners:\n  - name: ebpf-in\n    type: ebpf\n    local:\n      enable: true\n      data-plane: cgroup\n      dns-mode: hijack\n      ipv6: false\n      bypass-private-address: true\n    shared:\n      enable: true\n      interface:\n        - br-lan\n      bypass-private-address: true" : "";
      const baseHeader = `bind-address: "*"\nmixed-port: 7890\ntproxy-port: 9898\nredir-port: 9797\nallow-lan: true\nmode: rule\nlog-level: error\nipv6: ${ipv6Str}\nunified-delay: true\ntcp-concurrent: true\ngeodata-loader: memconservative\nauto-detect-interface: true\nrouting-mark: 666\nexternal-controller: 0.0.0.0:9090\nexternal-ui: ui${ebpfBlock}`;

      if (this.outputMode === "multidns") {
        return [
          baseHeader,
          "",
          "hosts:",
          "  cloudflare-dns.com:",
          "    - 1.1.1.1",
          "    - 1.0.0.1",
          "  dns.google:",
          "    - 8.8.8.8",
          "    - 8.8.4.4",
          "  adguard-dns.com:",
          "    - 94.140.14.14",
          "    - 94.140.15.15",
          "  dns11.quad9.net:",
          "    - 9.9.9.11",
          "    - 149.112.112.11",
          "",
          "sniffer:",
          "  enable: true",
          "  force-dns-mapping: true",
          "  parse-pure-ip: true",
          "  override-destination: false",
          "  sniff:",
          "    HTTP:",
          "      ports: [80]",
          "    TLS:",
          "      ports: [443, 5228, 8443]",
          "",
          "dns:",
          "  enable: true",
          "  listen: 0.0.0.0:1053",
          "  ipv6: " + ipv6Str,
          "  enhanced-mode: " + dnsModeStr + fakeIpCfg,
          "  respect-rules: true",
          "  default-nameserver:",
          "    - 1.1.1.1",
          "    - 8.8.8.8",
          "  proxy-server-nameserver:",
          "    - tls://1.1.1.1",
          "    - tls://8.8.8.8",
          "  direct-nameserver:",
          '    - "https://1.1.1.1/dns-query"',
          '    - "https://8.8.8.8/dns-query"',
          "  nameserver-policy:",
          '    "+.lan": "127.0.0.1"',
          '    "rule-set:ads": rcode://success',
          '    "rule-set:google,youtube,openai":',
          '      - "https://dns.google"',
          '    "rule-set:games":',
          '      - "https://quad9.net"',
          '    "+.id,+.co.id,+.go.id,+.ac.id":',
          '      - "https://1.1.1.1/dns-query"',
          '      - "https://8.8.8.8/dns-query"',
          "  nameserver:",
          '    - "https://cloudflare-dns.com"',
          '    - "https://adguard-dns.com"' + tunOnlyBlock,
          "",
          proxiesBlock,
          "",
          "proxy-groups:",
          '  - name: "Proxy"',
          "    type: select",
          "    proxies:",
          '      - "AUTO"',
          mhTags,
          "      - DIRECT",
          '  - name: "Region"',
          "    type: select",
          "    proxies:",
          ...(tags.length > 1
            ? ['      - "' + tags[tags.length - 1] + '"', '      - "Proxy"', ...tags.slice(0, -1).map((t) => '      - "' + t + '"')]
            : ['      - "Proxy"', mhTags]),
          "      - DIRECT",
          '  - name: "Google"',
          "    type: select",
          "    proxies:",
          ...(tags.length > 1
            ? ['      - "' + tags[1] + '"', '      - "Proxy"', ...tags.filter((_, idx) => idx !== 1).map((t) => '      - "' + t + '"')]
            : ['      - "Proxy"', mhTags]),
          "      - DIRECT",
          '  - name: "Games"',
          "    type: select",
          "    proxies:",
          "      - DIRECT",
          '      - "Proxy"',
          mhTags,
          '  - name: "AUTO"',
          "    type: url-test",
          "    url: " + pingUrl,
          "    interval: 300",
          "    tolerance: 50",
          "    lazy: false",
          "    proxies:",
          mhTags,
          "",
          "rule-providers:",
          "  ads:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geosite-category-ads-all.mrs",
          "  ads-regex:",
          "    type: file",
          "    behavior: classical",
          "    format: yaml",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geosite-ads-regex.yaml",
          "  google:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geosite-google.mrs",
          "  youtube:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geosite-youtube.mrs",
          "  openai:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geosite-openai.mrs",
          "  games:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geosite-category-games.mrs",
          "  indo:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geosite-rule-indo.mrs",
          "  geoip-id:",
          "    type: file",
          "    behavior: ipcidr",
          "    format: mrs",
          "    path: " +
            (this.targetCore === "meow"
              ? "./rule_providers/"
              : "/etc/xbox/mihomo/rule_providers/") +
            "geoip-id.mrs",
          "",
          "rules:",
          "  - AND,((NETWORK,udp),(DST-PORT,443)),REJECT",
          "  - RULE-SET,ads,REJECT",
          "  - RULE-SET,ads-regex,REJECT",
          "  - RULE-SET,google,Google",
          "  - RULE-SET,youtube,Google",
          "  - RULE-SET,openai,Google",
          "  - RULE-SET,games,Games",
          "  - RULE-SET,indo,Region",
          "  - DOMAIN-SUFFIX,id,Region",
          "  - RULE-SET,geoip-id,Region,no-resolve",
          "  - MATCH,Proxy",
          "",
        ].join("\n");
      }
      const isMhMulti = this.outputMode === "rules" && tags.length > 1;
      const indoTarget = isMhMulti ? "Region" : "DIRECT";
      const rulesProv =
        this.outputMode === "rules"
          ? [
              "",
              "rule-providers:",
              "  ads:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " +
                (this.targetCore === "meow"
                  ? "./rule_providers/"
                  : "/etc/xbox/mihomo/rule_providers/") +
                "geosite-category-ads-all.mrs",
              "  ads-regex:",
              "    type: file",
              "    behavior: classical",
              "    format: yaml",
              "    path: " +
                (this.targetCore === "meow"
                  ? "./rule_providers/"
                  : "/etc/xbox/mihomo/rule_providers/") +
                "geosite-ads-regex.yaml",
              "  google:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " +
                (this.targetCore === "meow"
                  ? "./rule_providers/"
                  : "/etc/xbox/mihomo/rule_providers/") +
                "geosite-google.mrs",
              "  youtube:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " +
                (this.targetCore === "meow"
                  ? "./rule_providers/"
                  : "/etc/xbox/mihomo/rule_providers/") +
                "geosite-youtube.mrs",
              "  openai:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " +
                (this.targetCore === "meow"
                  ? "./rule_providers/"
                  : "/etc/xbox/mihomo/rule_providers/") +
                "geosite-openai.mrs",
              "  indo:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " +
                (this.targetCore === "meow"
                  ? "./rule_providers/"
                  : "/etc/xbox/mihomo/rule_providers/") +
                "geosite-rule-indo.mrs",
              "  geoip-id:",
              "    type: file",
              "    behavior: ipcidr",
              "    format: mrs",
              "    path: " +
                (this.targetCore === "meow"
                  ? "./rule_providers/"
                  : "/etc/xbox/mihomo/rule_providers/") +
                "geoip-id.mrs",
              "",
            ].join("\n")
          : "";
      const dnsPolicy =
        this.outputMode === "rules"
          ? [
              "",
              "  nameserver-policy:",
              '    "+.lan": "127.0.0.1"',
              '    "rule-set:ads": rcode://success',
              '    "+.id,+.co.id,+.go.id,+.ac.id":',
              '      - "1.1.1.1"',
              '      - "8.8.8.8"',
            ].join("\n")
          : ["", "  nameserver-policy:", '    "+.lan": "127.0.0.1"'].join("\n");
      const rulesList =
        this.outputMode === "rules"
          ? [
              "rules:",
              "  - AND,((NETWORK,udp),(DST-PORT,443)),REJECT",
              "  - RULE-SET,ads,REJECT",
              "  - RULE-SET,ads-regex,REJECT",
              ...(isMhMulti
                ? [
                    "  - RULE-SET,google,Google",
                    "  - RULE-SET,youtube,Google",
                    "  - RULE-SET,openai,Google",
                  ]
                : []),
              "  - RULE-SET,indo," + indoTarget,
              "  - DOMAIN-SUFFIX,id," + indoTarget,
              "  - RULE-SET,geoip-id," + indoTarget + ",no-resolve",
              "  - MATCH," + (isMhMulti ? "Proxy" : "PROXY"),
              "",
            ].join("\n")
          : [
              "rules:",
              "  - AND,((NETWORK,udp),(DST-PORT,443)),REJECT",
              "  - MATCH,PROXY",
              "",
            ].join("\n");
      return [
        baseHeader,
        "",
        "dns:",
        "  enable: true",
        "  listen: 0.0.0.0:1053",
        "  ipv6: " + ipv6Str,
        "  enhanced-mode: " + dnsModeStr + fakeIpCfg,
        "  respect-rules: true",
        "  default-nameserver:",
        "    - 1.1.1.1",
        "    - 8.8.8.8",
        "  proxy-server-nameserver:",
        "    - tls://1.1.1.1",
        "    - tls://8.8.8.8",
        "  direct-nameserver:",
        '    - "1.1.1.1"',
        '    - "8.8.8.8"' + dnsPolicy,
        "  nameserver:",
        '    - "1.1.1.1"',
        '    - "8.8.8.8"' + tunAndSnifferBlock,
        "",
        proxiesBlock,
        "",
        "proxy-groups:",
        ...(isMhMulti
          ? [
              '  - name: "Proxy"',
              "    type: select",
              "    proxies:",
              '      - "AUTO"',
              mhTags,
              '      - "DIRECT"',
              '  - name: "Region"',
              "    type: select",
              "    proxies:",
              '      - "' + tags[tags.length - 1] + '"',
              '      - "Proxy"',
              ...tags.slice(0, -1).map((t) => '      - "' + t + '"'),
              '      - "DIRECT"',
              '  - name: "Google"',
              "    type: select",
              "    proxies:",
              '      - "' + tags[1] + '"',
              '      - "Proxy"',
              ...tags.filter((_, idx) => idx !== 1).map((t) => '      - "' + t + '"'),
              '      - "DIRECT"',
              '  - name: "Games"',
              "    type: select",
              "    proxies:",
              '      - "DIRECT"',
              '      - "Proxy"',
              mhTags,
            ]
          : [
              '  - name: "PROXY"',
              "    type: select",
              "    proxies:",
              '      - "AUTO"',
              mhTags,
              '      - "DIRECT"',
            ]),
        '  - name: "AUTO"',
        "    type: url-test",
        "    url: " + pingUrl,
        "    interval: 300",
        "    tolerance: 50",
        "    lazy: false",
        "    proxies:",
        mhTags,
        rulesProv,
        rulesList,
      ].join("\n");
    },
    splitSingboxOutboundsAndEndpoints(proxyOutbounds) {
      const regular = [];
      const endpoints = [];
      proxyOutbounds.forEach((p) => {
        if (p && p.type === "wireguard") {
          const peer = {
            address: p.server,
            port: p.server_port,
            public_key: p.peer_public_key,
          };
          if (p.pre_shared_key) peer.pre_shared_key = p.pre_shared_key;
          if (Array.isArray(p.reserved)) peer.reserved = p.reserved;
          endpoints.push({
            type: "wireguard",
            tag: p.tag,
            system: false,
            address: p.local_address || ["172.16.0.2/32"],
            mtu: p.mtu || 1420,
            private_key: p.private_key,
            peers: [peer],
            routing_mark: 666,
            domain_resolver: "dns-direct",
          });
        } else if (p && p.type !== "ssr") {
          const clone = JSON.parse(JSON.stringify(p));
          clone.routing_mark = 666;
          clone.domain_resolver = "dns-direct";
          regular.push(clone);
        }
      });
      return { regular, endpoints };
    },
    buildMultiDnsConfig(proxyOutbounds) {
      const split = this.splitSingboxOutboundsAndEndpoints(proxyOutbounds);
      const enhancedProxies = split.regular;
      const wgEndpoints = split.endpoints.map((ep) => {
        const c = Object.assign({}, ep);
        c.domain_resolver = "direct-dns";
        return c;
      });
      enhancedProxies.forEach((p) => {
        p.domain_resolver = "direct-dns";
      });
      const tags = enhancedProxies
        .map((o) => o.tag)
        .concat(wgEndpoints.map((e) => e.tag));
      if (tags.length === 0) {
        throw new Error(
          "Sing-box tidak mendukung protokol SSR. Gunakan Mihomo/Meow untuk SSR.",
        );
      }
      const pingUrl = "http://gstatic.com";
      const allChoices = ["AUTO"].concat(tags).concat(["direct"]);

      const outbounds = [
        {
          type: "selector",
          tag: "Proxy",
          outbounds: allChoices,
          default: "AUTO",
        },
        {
          type: "selector",
          tag: "Region",
          outbounds: ["Proxy"].concat(tags).concat(["direct"]),
          default: tags[tags.length - 1] || "Proxy",
        },
        {
          type: "selector",
          tag: "Google",
          outbounds: ["Proxy"].concat(tags).concat(["direct"]),
          default: tags[1] || "Proxy",
        },
        {
          type: "selector",
          tag: "Games",
          outbounds: ["direct", "Proxy"].concat(tags),
          default: "direct",
        },
        {
          type: "urltest",
          tag: "AUTO",
          outbounds: tags,
          url: pingUrl,
          interval: "3m",
        },
      ]
        .concat(enhancedProxies)
        .concat([{ type: "direct", tag: "direct", routing_mark: 666 }]);

      const inbounds = this.buildSingboxInbounds();
      const isFakeIp = this.singboxDnsMode === "fakeip";
      const dnsServers = [
        {
          type: "hosts",
          tag: "hosts",
          predefined: {
            "cloudflare-dns.com": [
              "1.1.1.1",
              "1.0.0.1",
              "2606:4700:4700::1111",
              "2606:4700:4700::1001",
            ],
            "dns.google": [
              "8.8.8.8",
              "8.8.4.4",
              "2001:4860:4860::8888",
              "2001:4860:4860::8844",
            ],
            "adguard-dns.com": [
              "94.140.14.14",
              "94.140.15.15",
              "2a10:50c0::ad1:ff",
              "2a10:50c0::ad2:ff",
            ],
            "dns11.quad9.net": ["9.9.9.11", "149.112.112.11"],
          },
        },
        {
          type: "https",
          tag: "CloudFlare-dns",
          detour: "Region",
          domain_resolver: "hosts",
          server: "cloudflare-dns.com",
        },
        {
          type: "https",
          tag: "Google-dns",
          detour: "Google",
          domain_resolver: "hosts",
          server: "dns.google",
        },
        {
          type: "https",
          tag: "Adguard-dns",
          detour: "Proxy",
          domain_resolver: "hosts",
          server: "adguard-dns.com",
        },
        {
          type: "https",
          tag: "Quad9-dns",
          detour: "Games",
          domain_resolver: "hosts",
          server: "dns11.quad9.net",
        },
        {
          type: "udp",
          tag: "direct-dns",
          server: "223.5.5.5",
          routing_mark: 666,
        },
      ];

      const dnsRules = [
        { domain_suffix: [".lan"], action: "route", server: "direct-dns" },
        {
          rule_set: ["geosite-google", "geosite-youtube", "geosite-openai"],
          action: "route",
          server: "Google-dns",
        },
        { rule_set: ["geosite-games"], action: "route", server: "Quad9-dns" },
        { rule_set: ["geosite-id"], action: "route", server: "direct-dns" },
        { clash_mode: "direct", action: "route", server: "direct-dns" },
        { clash_mode: "global", action: "route", server: "CloudFlare-dns" },
      ];

      const routeObj = {
        final: "Proxy",
        auto_detect_interface: true,
        default_mark: 666,
        default_domain_resolver: "direct-dns",
        rule_set: [
          {
            tag: "geosite-ads",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-category-ads-all.srs",
          },
          {
            tag: "geosite-google",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-google.srs",
          },
          {
            tag: "geosite-youtube",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-youtube.srs",
          },
          {
            tag: "geosite-openai",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-openai.srs",
          },
          {
            tag: "geosite-games",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-category-games.srs",
          },
          {
            tag: "geosite-id",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-rule-indo.srs",
          },
          {
            tag: "geoip-id",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geoip-geoid.srs",
          },
        ],
        rules: [
          { action: "sniff" },
          {
            type: "logical",
            mode: "or",
            rules: [{ port: 53 }, { protocol: "dns" }],
            action: "hijack-dns",
          },
          { protocol: "quic", action: "reject" },
          { rule_set: ["geosite-ads"], action: "reject" },
          { ip_is_private: true, action: "route", outbound: "direct" },
          { clash_mode: "direct", action: "route", outbound: "direct" },
          {
            clash_mode: "global",
            action: "route",
            outbound: "Proxy",
          },
          {
            rule_set: ["geosite-google", "geosite-youtube", "geosite-openai"],
            action: "route",
            outbound: "Google",
          },
          {
            rule_set: ["geosite-games"],
            action: "route",
            outbound: "Games",
          },
          {
            rule_set: ["geosite-id", "geoip-id"],
            action: "route",
            outbound: "Region",
          },
        ],
      };

      if (isFakeIp) {
        dnsServers.push({
          type: "fakeip",
          tag: "dns-fakeip",
          inet4_range: "198.18.0.0/15",
          inet6_range: "fc00::/18",
        });
        dnsRules.push({
          query_type: ["A", "AAAA"],
          action: "route",
          server: "dns-fakeip",
        });
        routeObj.rules.splice(4, 0, {
          ip_cidr: ["198.18.0.0/15", "fc00::/18"],
          action: "route",
          outbound: "Proxy",
        });
      }

      const resCfg = {
        log: { level: "panic", timestamp: true },
        dns: {
          servers: dnsServers,
          rules: dnsRules,
          final: "CloudFlare-dns",
          strategy: this.ipv6 ? "prefer_ipv4" : "ipv4_only",
        },
        inbounds: inbounds,
        outbounds: outbounds,
        route: routeObj,
        experimental: {
          clash_api: {
            external_controller: "0.0.0.0:9090",
            external_ui: "ui",
            default_mode: "rule",
          },
          cache_file: { enabled: true, store_fakeip: isFakeIp },
        },
      };
      if (wgEndpoints.length > 0) resCfg.endpoints = wgEndpoints;
      return resCfg;
    },
    buildFullConfig(proxyOutbounds) {
      const split = this.splitSingboxOutboundsAndEndpoints(proxyOutbounds);
      const enhancedProxies = split.regular;
      const wgEndpoints = split.endpoints;
      const tags = enhancedProxies
        .map((o) => o.tag)
        .concat(wgEndpoints.map((e) => e.tag));
      if (tags.length === 0) {
        throw new Error(
          "Sing-box tidak mendukung protokol SSR. Gunakan Mihomo/Meow untuk SSR.",
        );
      }
      const pingUrl = "http://gstatic.com";
      const isMultiAcc = this.outputMode === "rules" && tags.length > 1;
      const mainProxyTag = isMultiAcc ? "Proxy" : "PROXY";
      const outbounds = (
        isMultiAcc
          ? [
              {
                type: "selector",
                tag: "Proxy",
                outbounds: ["AUTO"].concat(tags).concat(["direct"]),
                default: "AUTO",
              },
              {
                type: "selector",
                tag: "Region",
                outbounds: ["Proxy"].concat(tags).concat(["direct"]),
                default: tags[tags.length - 1] || "Proxy",
              },
              {
                type: "selector",
                tag: "Google",
                outbounds: ["Proxy"].concat(tags).concat(["direct"]),
                default: tags[1] || "Proxy",
              },
              {
                type: "selector",
                tag: "Games",
                outbounds: ["direct", "Proxy"].concat(tags),
                default: "direct",
              },
              {
                type: "urltest",
                tag: "AUTO",
                outbounds: tags,
                url: pingUrl,
                interval: "3m",
              },
            ]
          : [
              {
                type: "selector",
                tag: "PROXY",
                outbounds: ["AUTO"].concat(tags).concat(["direct"]),
                default: "AUTO",
              },
              {
                type: "urltest",
                tag: "AUTO",
                outbounds: tags,
                url: pingUrl,
                interval: "3m",
              },
            ]
      )
        .concat(enhancedProxies)
        .concat([{ type: "direct", tag: "direct", routing_mark: 666 }]);

      const inbounds = this.buildSingboxInbounds();
      const isFakeIp = this.singboxDnsMode === "fakeip";
      const dnsServers = [
        {
          type: "hosts",
          tag: "hosts",
          predefined: {
            "cloudflare-dns.com": [
              "1.1.1.1",
              "1.0.0.1",
              "2606:4700:4700::1111",
              "2606:4700:4700::1001",
            ],
          },
        },
        {
          type: "https",
          tag: "dns-remote",
          server: "cloudflare-dns.com",
          domain_resolver: "hosts",
          detour: mainProxyTag,
        },
        {
          type: "udp",
          tag: "dns-direct",
          server: "223.5.5.5",
          routing_mark: 666,
        },
      ];
      const dnsRules = [
        { domain_suffix: [".lan"], action: "route", server: "dns-direct" },
      ];
      const routeObj = {
        final: mainProxyTag,
        auto_detect_interface: true,
        default_mark: 666,
        default_domain_resolver: "dns-direct",
        rules: [
          { action: "sniff" },
          {
            type: "logical",
            mode: "or",
            rules: [{ port: 53 }, { protocol: "dns" }],
            action: "hijack-dns",
          },
          { protocol: "quic", action: "reject" },
          { action: "route", ip_is_private: true, outbound: "direct" },
        ],
      };
      if (this.outputMode === "rules") {
        routeObj.rule_set = [
          {
            tag: "geosite-ads",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-category-ads-all.srs",
          },
          {
            tag: "geosite-google",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-google.srs",
          },
          {
            tag: "geosite-youtube",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-youtube.srs",
          },
          {
            tag: "geosite-openai",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-openai.srs",
          },
          {
            tag: "geosite-id",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geosite-rule-indo.srs",
          },
          {
            tag: "geoip-id",
            type: "local",
            format: "binary",
            path: "/etc/xbox/sing-box/rules/geoip-geoid.srs",
          },
        ];
        dnsRules.push({
          rule_set: ["geosite-id"],
          action: "route",
          server: "dns-direct",
        });
        routeObj.rules.splice(3, 0, {
          rule_set: ["geosite-ads"],
          action: "reject",
        });
        if (isMultiAcc) {
          routeObj.rules.push({
            rule_set: ["geosite-google", "geosite-youtube", "geosite-openai"],
            action: "route",
            outbound: "Google",
          });
        }
        routeObj.rules.push({
          rule_set: ["geosite-id", "geoip-id"],
          action: "route",
          outbound: isMultiAcc ? "Region" : "direct",
        });
      }
      if (isFakeIp) {
        dnsServers.push({
          type: "fakeip",
          tag: "dns-fakeip",
          inet4_range: "198.18.0.0/15",
          inet6_range: "fc00::/18",
        });
        dnsRules.push({
          query_type: ["A", "AAAA"],
          action: "route",
          server: "dns-fakeip",
        });
        const privateIdx = routeObj.rules.findIndex((r) => r.ip_is_private);
        const insertIdx =
          privateIdx !== -1 ? privateIdx : routeObj.rules.length;
        routeObj.rules.splice(insertIdx, 0, {
          ip_cidr: ["198.18.0.0/15", "fc00::/18"],
          action: "route",
          outbound: mainProxyTag,
        });
      }
      const resCfg = {
        log: { level: "panic", timestamp: true },
        dns: {
          servers: dnsServers,
          rules: dnsRules,
          final: "dns-remote",
          strategy: this.ipv6 ? "prefer_ipv4" : "ipv4_only",
        },
        inbounds: inbounds,
        outbounds: outbounds,
        route: routeObj,
        experimental: {
          clash_api: {
            external_controller: "0.0.0.0:9090",
            external_ui: "ui",
            default_mode: "rule",
          },
          cache_file: { enabled: true, store_fakeip: isFakeIp },
        },
      };
      if (wgEndpoints.length > 0) resCfg.endpoints = wgEndpoints;
      return resCfg;
    },
    async convertConfig() {
      if (
        (this.targetCore.endsWith("-onering") || this.enableOnering) &&
        !this.customSniName.trim()
      ) {
        if (typeof Swal !== "undefined") {
          Swal.fire({
            icon: "warning",
            title: "Bug / SNI Kosong",
            text: "Isi domain bug CDN terlebih dahulu pada kolom Custom SNI / Bug!",
          });
        } else {
          alert("Isi domain bug CDN terlebih dahulu!");
        }
        return;
      }
      const trimmed = this.rawLinks.trim();
      if (!trimmed) {
        return Swal.fire({
          icon: "warning",
          title: "Input Kosong",
          text: "Masukkan link akun, Base64, URL subscription, atau JSON Sing-box.",
        });
      }
      this.isConverting = true;
      this.resetTagCounters();
      try {
        if (this.isSingboxJSON(trimmed)) {
          const links = this.singboxJsonToLinks(trimmed);
          if (links.length === 0) {
            return Swal.fire({
              icon: "warning",
              title: "Outbound Kosong",
              text: "Tidak ada akun proxy di dalam JSON tersebut.",
            });
          }
          this.isOutputYaml = false;
          this.isOutputJson = false;
this.jsonOutput = links.join("\n");
  return this.showToast(
    links.length + " link akun berhasil diekstrak!",
    "success",
  );
}
const lines = await this.extractStandardConfigs(trimmed);
if (lines.length === 0) {
  return Swal.fire({
    icon: "warning",
    title: "Akun Tidak Ditemukan",
    text: "Tidak ada link vmess, vless, trojan, ss, ssr, hysteria, tuic, anytls, wireguard, atau socks5 yang valid.",
  });
}
const outbounds = [];
lines.forEach((line) => {
  const ob = this.parseLink(line);
  if (ob) outbounds.push(ob);
});
if (outbounds.length === 0) {
  throw new Error("Gagal mem-parsing detail akun.");
}
let activeOutbounds = outbounds;
const isOneringMode = this.targetCore.endsWith("-onering") || this.enableOnering;
const orBugList = isOneringMode && this.customSniName ? this.customSniName.split(/[\s,;]+/).map(b => b.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "")).filter(Boolean) : [];
if (isOneringMode && orBugList.length > 0) {
  const expanded = [];
  outbounds.forEach((ob) => {
    if (!ob || (ob.tls && ob.tls.server_name && ob.tls.server_name.startsWith("onering:")) || ["shadowsocks", "ssr", "wireguard", "socks"].includes(ob.type)) { expanded.push(ob); return; }
    orBugList.forEach((bugUse) => {
      const copy = JSON.parse(JSON.stringify(ob));
      const origHost = (copy.transport && copy.transport.headers && copy.transport.headers.Host && copy.transport.headers.Host !== bugUse ? copy.transport.headers.Host : "") || (copy.tls && copy.tls.server_name && copy.tls.server_name !== bugUse && !copy.tls.server_name.startsWith("onering:") ? copy.tls.server_name : "") || copy.server;
      copy.server = bugUse;
      if (!copy.tls) copy.tls = { enabled: true };
      copy.tls.enabled = true;
      copy.tls.server_name = "onering:" + origHost + ":" + bugUse;
      if (orBugList.length > 1) { const sb = bugUse.split(".").slice(-2).join("."); copy.tag = copy.tag + " [" + sb + "]"; }
      expanded.push(copy);
    });
  });
  activeOutbounds = expanded;
}
if (this.targetCore.startsWith("mihomo") || this.targetCore === "meow") {
  this.isOutputJson = false;
  this.isOutputYaml = true;
  this.jsonOutput = this.buildMihomoConfig(activeOutbounds);
} else if (
  this.targetCore === "xray" ||
  this.targetCore === "xray-onering"
) {
  this.isOutputYaml = false;
  this.isOutputJson = true;
  this.jsonOutput = JSON.stringify(
    this.buildXrayConfig(activeOutbounds),
    null,
    2,
  );
} else {
  this.isOutputYaml = false;
  this.isOutputJson = true;
  if (this.outputMode === "multidns") {
    this.jsonOutput = JSON.stringify(
      this.buildMultiDnsConfig(activeOutbounds),
      null,
      2,
    );
  } else if (
    this.outputMode === "full" ||
    this.outputMode === "rules"
  ) {
    this.jsonOutput = JSON.stringify(
      this.buildFullConfig(activeOutbounds),
      null,
      2,
    );
  } else {
    const split = this.splitSingboxOutboundsAndEndpoints(outbounds);
    const resOut = { outbounds: split.regular };
    if (split.endpoints.length > 0) resOut.endpoints = split.endpoints;
    this.jsonOutput = JSON.stringify(resOut, null, 2);
  }
}
if (!this.profileName) {
  const first = outbounds.find(Boolean);
  if (first) {
    this.profileName = first.tag.replace(/[^a-zA-Z0-9_-]/g, "");
  }
}
this.syncProfileNameWithDnsMode(this.singboxDnsMode);
this.showToast(
  outbounds.length + " akun berhasil dikonversi!",
  "success",
);
} catch (err) {
Swal.fire({
icon: "error",
title: "Gagal Konversi",
text: err.message,
});
} finally {
this.isConverting = false;
}
},
syncProfileNameWithDnsMode(dnsMode) {
if (!this.profileName) return;
const baseName = this.profileName
.replace(
/^(sb-|mh-|mw-|sing-box-|mihomo-|meow-|multidns-|rules-|full-)/i,
"",
)
.replace(
/^(tproxy|enhance|enhanced|mixed|redirect|tun)?(standard|redir-host|redirhost|fakeip|fake-ip)[-]?/i,
"",
);
if (this.outputMode === "outbound") {
this.profileName = baseName;
return;
}
const modeMap = { multidns: "multidns-", rules: "rules-", full: "full-" };
const modePrefix = modeMap[this.outputMode] || "full-";
this.profileName = modePrefix + baseName;
},
formatJson() {
try {
this.jsonOutput = JSON.stringify(JSON.parse(this.jsonOutput), null, 2);
this.showToast("JSON dirapikan", "success");
} catch (e) {
Swal.fire({
icon: "error",
title: "JSON Tidak Valid",
text: e.message,
});
}
},
copyToClipboard() {
if (!this.jsonOutput) return;
if (navigator.clipboard && navigator.clipboard.writeText) {
navigator.clipboard.writeText(this.jsonOutput).then(() => {
this.showToast("Hasil disalin ke clipboard!", "info");
});
} else {
const ta = document.createElement("textarea");
ta.value = this.jsonOutput;
document.body.appendChild(ta);
ta.select();
document.execCommand("copy");
document.body.removeChild(ta);
this.showToast("Hasil disalin ke clipboard!", "info");
}
},
downloadFile() {
if (!this.jsonOutput) return;
const ext = this.isOutputYaml
? "yaml"
: this.isOutputJson
? "json"
: "txt";
const mime = this.isOutputJson ? "application/json" : "text/plain";
const blob = new Blob([this.jsonOutput], { type: mime });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = (this.profileName || "config") + "." + ext;
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
URL.revokeObjectURL(url);
},
async pasteFromClipboard() {
try {
if (
navigator.clipboard &&
typeof navigator.clipboard.readText === "function"
) {
const text = await navigator.clipboard.readText();
if (text) {
this.rawLinks = text;
this.showToast("Teks ditempel dari clipboard", "info");
return;
}
}
} catch (e) {}
if (this.$refs.rawLinksInput) {
this.$refs.rawLinksInput.focus();
try {
if (document.execCommand("paste") && this.rawLinks) {
this.showToast("Teks ditempel dari clipboard", "info");
return;
}
} catch (e) {}
}
if (typeof Swal !== "undefined") {
const res = await Swal.fire({
title: "Tempel Akun / Konfigurasi",
input: "textarea",
inputPlaceholder:
"Tekan Ctrl+V atau tahan lalu pilih Tempel (Paste) di sini...",
showCancelButton: true,
confirmButtonText: "Masukkan",
cancelButtonText: "Batal",
});
if (res.isConfirmed && res.value) {
this.rawLinks = res.value;
this.showToast("Teks berhasil dimasukkan", "success");
}
}
},
pasteFromURL() {
Swal.fire({
title: "Masukkan URL Subscription / JSON",
input: "url",
inputPlaceholder: "https://... atau ssconf://...",
showCancelButton: true,
confirmButtonText: "Ambil Isi URL",
cancelButtonText: "Batal",
}).then(async (result) => {
if (result.isConfirmed && result.value) {
this.isConverting = true;
try {
const content = await this.fetchContent(result.value.trim());
if (content) {
this.rawLinks = content;
this.showToast("Konten URL berhasil dimuat", "success");
} else {
Swal.fire({
icon: "error",
title: "Gagal Mengambil URL",
text: "Pastikan URL dapat diakses.",
});
}
} finally {
this.isConverting = false;
}
}
});
},
pasteFromFile() {
const inp = document.createElement("input");
inp.type = "file";
inp.accept =
".txt,.json,.yaml,.yml,.conf,.vless,.vmess,.trojan,.hysteria,.ss,.ssr,.wg,.ssconf";
inp.onchange = (e) => {
const file = e.target.files ? e.target.files.item(0) : null;
if (!file) return;
const reader = new FileReader();
reader.onload = (ev) => {
this.rawLinks = ev.target.result;
this.showToast("File '" + file.name + "' dimuat", "success");
};
reader.readAsText(file);
};
inp.click();
},
clearAll() {
this.rawLinks = "";
this.jsonOutput = "";
this.profileName = "";
this.resetTagCounters();
this.isOutputYaml =
this.targetCore.startsWith("mihomo") || this.targetCore === "meow";
this.isOutputJson =
!this.targetCore.startsWith("mihomo") && this.targetCore !== "meow";
},
    coreToModeNum(core) {
      const m = {
        "sing-box": 0,
        "sing-box-ebpf": 1,
        "sing-box-onering": 2,
        "mihomo": 3,
        "mihomo-ebpf": 4,
        "mihomo-onering": 5,
        "xray": 6,
        "xray-ebpf": 7,
        "xray-onering": 8,
        "meow": 9,
      };
      return m[core] !== undefined ? m[core] : 0;
    },
fetchExistingProfiles() {
const modeNum = this.coreToModeNum(this.targetCore);
axios
.post("api.php", { action: "get_profiles", mode: modeNum })
.then((res) => {
if (res.data && Array.isArray(res.data.data)) {
this.existingProfiles = res.data.data.filter(
(p) =>
p &&
p !== "--- Empty ---" &&
!/^default(.(json|yaml))?$/i.test(p.trim()),
);
this.existingProfiles.sort((a, b) =>
a.localeCompare(b, undefined, {
numeric: true,
sensitivity: "base",
}),
);
if (
this.existingProfiles.length > 0 &&
!this.existingProfiles.includes(this.selectedExistingProfile)
) {
this.selectedExistingProfile = this.existingProfiles[0];
this.loadProfileToEditor();
}
} else {
this.existingProfiles = [];
}
})
.catch(() => {});
},
loadProfileToEditor() {
if (!this.selectedExistingProfile) return;
const modeNum = this.coreToModeNum(this.targetCore);
axios
.post("api.php", {
action: "get_raw_config",
mode: modeNum,
profile: this.selectedExistingProfile,
})
.then((res) => {
if (res.data && res.data.status === "OK") {
let raw = String(res.data.data || "");
if (raw.trim().startsWith("{")) {
try {
raw = JSON.stringify(JSON.parse(raw), null, 2);
} catch (e) {}
}
this.jsonOutput = raw;
this.isOutputJson =
!this.targetCore.startsWith("mihomo") && this.targetCore !== "meow";
this.isOutputYaml =
this.targetCore.startsWith("mihomo") || this.targetCore === "meow";
this.profileName = this.selectedExistingProfile;
if (typeof Swal !== "undefined") {
Swal.fire({
toast: true,
position: "top-end",
icon: "info",
title: "Profil " + this.selectedExistingProfile + " dimuat",
showConfirmButton: false,
timer: 1800,
});
}
}
});
},
deleteExistingProfile() {
if (
!this.selectedExistingProfile ||
this.selectedExistingProfile === "default"
)
return;
const target = this.selectedExistingProfile;
const modeNum = this.coreToModeNum(this.targetCore);
const doDelete = () => {
axios
.post("api.php", {
action: "delete_raw_config",
mode: modeNum,
profile: target,
})
.then((res) => {
if (res.data && res.data.status === "OK") {
this.selectedExistingProfile = "";
if (this.profileName === target) {
this.profileName = "";
this.jsonOutput = "";
}
this.fetchExistingProfiles();
if (typeof Swal !== "undefined") {
Swal.fire({
toast: true,
position: "top-end",
icon: "success",
title: "Profil " + target + " dihapus",
showConfirmButton: false,
timer: 1800,
});
}
}
});
};
if (typeof Swal !== "undefined") {
Swal.fire({
title: "Hapus profil " + target + "?",
icon: "warning",
showCancelButton: true,
confirmButtonText: "Hapus",
cancelButtonText: "Batal",
}).then((r) => {
if (r.isConfirmed) doDelete();
});
} else if (confirm("Hapus profil " + target + "?")) {
doDelete();
}
},
saveToProfile() {
if (!this.profileName.trim()) {
return Swal.fire({
icon: "warning",
title: "Nama Profil Kosong",
text: "Isi nama profil terlebih dahulu.",
});
}
if (this.profileName.trim().toLowerCase() === "default") {
return Swal.fire({
icon: "warning",
title: "Nama Tidak Diizinkan",
text: "Gunakan nama selain 'default'.",
});
}
axios
.post("api.php", {
action: "save_raw_config",
mode: this.coreToModeNum(this.targetCore),
profile: this.profileName.trim(),
content: this.jsonOutput,
})
.then((res) => {
if (res.data && res.data.status === "OK") {
this.fetchExistingProfiles();
Swal.fire({
icon: "success",
title: "Tersimpan!",
text:
"Profil '" +
res.data.data +
(this.targetCore.startsWith("mihomo") || this.targetCore === "meow"
? ".yaml"
: ".json") +
"' disimpan.",
timer: 2200,
showConfirmButton: false,
});
} else {
Swal.fire({
icon: "error",
title: "Gagal Menyimpan",
text: (res.data && res.data.data) || "Format JSON tidak valid.",
});
}
});
},
},
created() {
this.fetchExistingProfiles();
axios.post("api.php", { action: "get_system_config" }).then((res) => {
if (res.data && res.data.data) {
if (res.data.data.network_mode) {
this.networkMode = res.data.data.network_mode;
}
if (res.data.data.dns_mode) {
this.singboxDnsMode =
res.data.data.dns_mode === "fake-ip" ? "fakeip" : "standard";
}
if (typeof res.data.data.ipv6 !== "undefined") {
this.ipv6 = !!res.data.data.ipv6;
} else if (
res.data.data.tunnel &&
typeof res.data.data.tunnel.ipv6 !== "undefined"
) {
this.ipv6 = !!res.data.data.tunnel.ipv6;
}
}
});
},
}).mount("#app");
