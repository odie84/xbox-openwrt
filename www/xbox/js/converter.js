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
  "ss://",
  "tuic://",
  "anytls://",
]);
const TLS_PORTS = new Set([443, 2053, 2083, 2087, 2096, 8443]);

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
  const type = params.get("type");
  if (type && type !== "tcp") {
    transport.type = type;
    if (type === "grpc") {
      const svc = params.get("serviceName") || params.get("path");
      if (svc) transport.service_name = svc;
    } else {
      if (params.get("path")) transport.path = params.get("path");
      if (params.get("host")) transport.headers = { Host: params.get("host") };
      if (params.get("mode")) transport.mode = params.get("mode");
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
  if (transport && transport.type) {
    params.set("type", transport.type);
    if (transport.type === "grpc" && transport.service_name) {
      params.set("serviceName", transport.service_name);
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
  if (transport && transport.type) {
    params.set("type", transport.type);
    if (transport.type === "grpc" && transport.service_name) {
      params.set("serviceName", transport.service_name);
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
    (query ? "/?" + query : "/") +
    "#" +
    encodeURIComponent(tag || "hysteria2")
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

const { createApp } = Vue;

createApp({
  data() {
    return {
      rawLinks: "",
      targetCore: "sing-box",
      outputMode: "full",
      singboxDnsMode: "standard",
      networkMode: "tproxy",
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
      if (this.targetCore === "mihomo") return "Convert to Mihomo";
      if (this.targetCore === "meow") return "Convert to Meow (YAML)";
      if ((this.targetCore === "xray" || this.targetCore === "xray-onering")) return "Convert to Xray-core";
      return "Convert to Sing-box";
    },
    downloadBtnLabel() {
      if (this.isOutputYaml) return "Download YAML";
      return this.isOutputJson ? "Download JSON" : "Download TXT";
    },
    resultTitle() {
      if (
        !this.isOutputJson &&
        !this.isOutputYaml &&
        this.targetCore !== "mihomo" && this.targetCore !== "meow"
      ) {
        return "Proxy Links Result";
      }
      if (this.targetCore === "meow") {
        return "Meow YAML Result";
      }
      if (this.isOutputYaml || this.targetCore === "mihomo") {
        return "Mihomo YAML Result";
      }
      return (this.targetCore === "xray" || this.targetCore === "xray-onering") ? "Xray-core JSON Result" : "Sing-box JSON Result";
    },
  },
  watch: {
    targetCore(val) {
      this.selectedExistingProfile = "";
      this.fetchExistingProfiles();
      this.isOutputYaml = (val === "mihomo" || val === "meow");
      this.isOutputJson = (val !== "mihomo" && val !== "meow");
      this.templateName = "default";
      if (val === "xray-onering") {
        this.enableCustomSni = true;
        this.enableOnering = true;
        this.syncSniToHost = false;
      }
    },
  },
  methods: {
    onTargetCoreChange() {
      if (this.targetCore === "xray-onering") {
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
      ["VMess", "VLESS", "Trojan", "Hysteria2", "SS", "TUIC", "AnyTLS"].forEach(
        (p) => {
          window[p + "Count"] = 0;
        },
      );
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
            const sub = await this.processContent(decLine, depth + 1);
            found.push(...sub);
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
            record_fragment: false,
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
            record_fragment: false,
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
          const alpnList = rawAlpn
            ? rawAlpn.split(",").filter(Boolean)
            : transport.type === "grpc"
              ? ["h2"]
              : ["http/1.1"];
          tls = {
            enabled: true,
            server_name: params.get("sni") || params.get("peer") || address,
            insecure: isInsecure,
            alpn: alpnList,
            record_fragment: false,
            utls: { enabled: true, fingerprint: params.get("fp") || "chrome" },
          };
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
      else if (lower.startsWith("ss://"))
        ob = this.convertShadowsocks(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      else if (lower.startsWith("tuic://"))
        ob = this.convertTuic(raw, this.enableCustomTag, this.customTagName);
      else if (lower.startsWith("anytls://"))
        ob = this.convertAnytls(raw, this.enableCustomTag, this.customTagName);
      if (
        ob &&
        ob.type !== "shadowsocks" &&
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
            !sniVal.endsWith("." + origHost) &&
            sniVal !== origHost
          ) {
            finalSni = sniVal + "." + origHost;
            ob.server = sniVal;
          }
          if (!ob.tls) ob.tls = { enabled: true };
          if (ob.tls.enabled) {
            ob.tls.server_name = finalSni;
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
    singboxJsonToLinks(jsonStr) {
      const parsed = JSON.parse(jsonStr);
      const list = Array.isArray(parsed) ? parsed : parsed.outbounds || [];
      const links = [];
      list.forEach((ob) => {
        if (!ob || !ob.type) return;
        let link = null;
        if (ob.type === "vmess") link = convertToVmess(ob);
        else if (ob.type === "vless") link = convertToVless(ob);
        else if (ob.type === "trojan") link = convertToTrojan(ob);
        else if (ob.type === "hysteria2") link = convertToHysteria2(ob);
        else if (ob.type === "shadowsocks") link = convertToShadowsocks(ob);
        else if (ob.type === "tuic") link = convertToTuic(ob);
        else if (ob.type === "anytls") link = convertToAnytls(ob);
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
      const orBugs = (this.targetCore === "xray-onering" || this.enableOnering)
        ? this.customSniName.split(/[\s,;]+/).map(b => b.trim()).filter(Boolean)
        : [];
      if ((this.targetCore === "xray-onering" || this.enableOnering) && orBugs.length > 0 && Array.isArray(proxyOutbounds)) {
        proxyOutbounds = proxyOutbounds.map((ob, idx) => {
          if (!ob || !["vless", "vmess", "trojan", "shadowsocks"].includes(ob.type)) return ob;
          const copy = JSON.parse(JSON.stringify(ob));
          const bugUse = orBugs.length > 1 ? orBugs[idx % orBugs.length] : orBugs[0];
          const origHost = (copy.transport && copy.transport.headers && copy.transport.headers.Host)
            || (copy.tls && copy.tls.server_name && copy.tls.server_name !== bugUse ? copy.tls.server_name : "")
            || copy.server;
          copy.server = bugUse;
          if (!copy.tls) copy.tls = { enabled: true };
          copy.tls.server_name = "onering:" + origHost + ":" + bugUse;
          return copy;
        });
      }
      const xrayOutbounds = [];
      proxyOutbounds.forEach((ob) => {
        if (!ob || !["vless", "vmess", "trojan", "shadowsocks"].includes(ob.type)) return;
        const streamSettings = {
          sockopt: { mark: 666 }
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
              mode: ob.transport.mode || "auto"
            };
            if (ob.transport.headers && ob.transport.headers.Host) {
              streamSettings.xhttpSettings.host = ob.transport.headers.Host;
            }
          } else if (t === "grpc") {
            streamSettings.network = "grpc";
            streamSettings.grpcSettings = { serviceName: ob.transport.service_name || "" };
          } else if (t === "httpupgrade") {
            streamSettings.network = "httpupgrade";
            streamSettings.httpupgradeSettings = { path: ob.transport.path || "/" };
            if (ob.transport.headers && ob.transport.headers.Host) {
              streamSettings.httpupgradeSettings.host = ob.transport.headers.Host;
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
              spiderX: "/"
            };
          } else {
            streamSettings.security = "tls";
            streamSettings.tlsSettings = {
              serverName: ob.tls.server_name || ob.server,
              allowInsecure: !!ob.tls.insecure,
              fingerprint: (ob.tls.utls && ob.tls.utls.fingerprint) || "chrome"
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
            settings: { vnext: [{ address: ob.server, port: ob.server_port, users: [user] }] },
            streamSettings: streamSettings
          });
        } else if (ob.type === "vmess") {
          xrayOutbounds.push({
            tag: ob.tag || "proxy",
            protocol: "vmess",
            settings: {
              vnext: [{
                address: ob.server,
                port: ob.server_port,
                users: [{ id: ob.uuid, alterId: ob.alter_id || 0, security: ob.security || "auto" }]
              }]
            },
            streamSettings: streamSettings
          });
        } else if (ob.type === "trojan") {
          xrayOutbounds.push({
            tag: ob.tag || "proxy",
            protocol: "trojan",
            settings: {
              servers: [{ address: ob.server, port: ob.server_port, password: ob.password || "" }]
            },
            streamSettings: streamSettings
          });
        } else if (ob.type === "shadowsocks") {
          xrayOutbounds.push({
            tag: ob.tag || "proxy",
            protocol: "shadowsocks",
            settings: {
              servers: [{ address: ob.server, port: ob.server_port, method: ob.method, password: ob.password || "" }]
            },
            streamSettings: streamSettings
          });
        }
      });

      if (xrayOutbounds.length === 0) {
        throw new Error("Xray-core mendukung protokol VLESS, VMess, Trojan, dan Shadowsocks.");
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
        streamSettings: { sockopt: { tproxy: net === "redirect" ? "redirect" : "tproxy" } }
      };

      const proxyTags = xrayOutbounds.map((o) => o.tag);
      const useBalancer = proxyTags.length > 1;
      const isRulesOrMulti = (this.outputMode === "rules" || this.outputMode === "multidns");
      const googleTag = proxyTags[1] || proxyTags[0];
      const regionTag = proxyTags[proxyTags.length - 1] || proxyTags[0];

      const rules = [
        { type: "field", inboundTag: ["dns-in"], outboundTag: "dns-out" },
        { type: "field", inboundTag: ["dns-internal"], ip: ["223.5.5.5"], outboundTag: "direct" },
        useBalancer
          ? { type: "field", inboundTag: ["dns-internal"], balancerTag: "proxy-balancer" }
          : { type: "field", inboundTag: ["dns-internal"], outboundTag: proxyTags[0] },
        { type: "field", network: "udp", port: "443", outboundTag: "block" },
        { type: "field", domain: ["geosite:category-ads-all", "domain:byteoversea.com", "domain:yahoo.com", "domain:getsentry.com", "domain:sentry.io", "domain:yandex.ru", "domain:yandex.net", "domain:miui.com", "domain:doubleclick.net", "domain:googlesyndication.com", "domain:googleadservices.com", "domain:https://google.com", "domain:hotjar.com", "domain:clarity.ms", "domain:taboola.com", "domain:outbrain.com", "domain:scorecardresearch.com", "domain:criteo.com"], outboundTag: "block" },
        { type: "field", ip: ["geoip:private"], outboundTag: "direct" }
      ];
      if (isRulesOrMulti) {
        if (this.outputMode === "multidns") {
          rules.push({ type: "field", domain: ["geosite:category-games"], outboundTag: "direct" });
        }
        if (useBalancer) {
          rules.push({
            type: "field",
            domain: ["geosite:google", "geosite:youtube", "geosite:openai"],
            outboundTag: googleTag
          });
        }
        rules.push({
          type: "field",
          domain: ["domain:id", "domain:co.id", "domain:go.id", "domain:ac.id", "domain:web.id", "domain:my.id"],
          outboundTag: useBalancer ? regionTag : "direct"
        });
        rules.push({
          type: "field",
          ip: ["geoip:id"],
          outboundTag: useBalancer ? regionTag : "direct"
        });
      }
      rules.push(
        useBalancer
          ? { type: "field", network: "tcp,udp", balancerTag: "proxy-balancer" }
          : { type: "field", network: "tcp,udp", outboundTag: proxyTags[0] }
      );

      const routing = {
        domainStrategy: "IPIfNonMatch",
        rules: rules
      };
      if (useBalancer) {
        routing.balancers = [{ tag: "proxy-balancer", selector: proxyTags, fallbackTag: proxyTags[0], strategy: { type: "leastPing" } }];
      }

      const fullCfg = {
        log: { loglevel: "none" },
        dns: {
          tag: "dns-internal",
          queryStrategy: "UseIPv4",
          servers: [
            {
              address: "223.5.5.5",
              domains: Array.from(new Set(proxyOutbounds.map((p) => p.server).filter((s) => s && !/^[0-9.:]+$/.test(s)))),
              skipFallback: true
            },
            "1.1.1.1",
            "8.8.8.8"
          ]
        },
        inbounds: [
          mainInbound,
          {
            tag: "dns-in",
            port: 1053,
            protocol: "dokodemo-door",
            settings: { address: "1.1.1.1", port: 53, network: "tcp,udp" }
          }
        ],
        outbounds: xrayOutbounds.concat([
          { tag: "direct", protocol: "freedom", streamSettings: { sockopt: { mark: 666 } } },
          { tag: "block", protocol: "blackhole" },
          { tag: "dns-out", protocol: "dns" }
        ]),
        routing: routing
      };
      if (useBalancer) {
        fullCfg.observatory = {
          subjectSelector: proxyTags,
          probeUrl: "http://gstatic.com",
          probeInterval: "30s"
        };
      }
      return fullCfg;
    },
    buildMihomoConfig(proxyOutbounds) {
      const yamlProxies = ["proxies:"];

      proxyOutbounds.forEach((ob) => {
        yamlProxies.push("  - name: " + JSON.stringify(ob.tag));
        yamlProxies.push(
          "    type: " + (ob.type === "shadowsocks" ? "ss" : ob.type),
        );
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
        } else if (ob.type === "shadowsocks") {
          yamlProxies.push("    cipher: " + ob.method);
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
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
        }

        yamlProxies.push("    udp: true");

        if (ob.tls && ob.tls.enabled) {
          yamlProxies.push("    tls: true");
          yamlProxies.push(
            (ob.type === "hysteria2" ||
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
      const tunAndSnifferBlock = `${tunOnlyBlock}\n\nsniffer:\n  enable: true\n  force-dns-mapping: true\n  parse-pure-ip: true
  override-destination: false\n  sniff:\n    HTTP:\n      ports: [80]\n      override-destination: true\n    TLS:\n      ports: [443, 8443]\n    QUIC:\n      ports: [443, 8443]`;
      const fakeIpCfg = isFakeIp
        ? '\n  fake-ip-range: 198.18.0.1/16\n  fake-ip6-range: fc00::/18\n  fake-ip-filter:\n    - "*.lan"\n    - "+.pool.ntp.org"'
        : "";
      const pingUrl = ["http", "://www.gstatic", ".com/generate_204"].join("");

      const baseHeader = `bind-address: "*"\nmixed-port: 7890\ntproxy-port: 9898\nredir-port: 9797\nallow-lan: true\nmode: rule\nlog-level: error\nipv6: ${ipv6Str}\nunified-delay: true\ntcp-concurrent: true\ngeodata-loader: memconservative\nauto-detect-interface: true\nrouting-mark: 666\nexternal-controller: 0.0.0.0:9090\nexternal-ui: ui`;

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
          "  https://adguard-dns.com:",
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
          '      - "https://dns.google/dns-query"',
          '    "rule-set:games":',
          '      - "https://dns11.quad9.net/dns-query"',
          '    "+.id,+.co.id,+.go.id,+.ac.id":',
          '      - "https://1.1.1.1/dns-query"',
          '      - "https://8.8.8.8/dns-query"',
          "  nameserver:",
          '    - "https://https://cloudflare-dns.com"',
          '    - "https://https://adguard-dns.com"' + tunOnlyBlock,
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
          '      - "Proxy"',
          mhTags,
          "      - DIRECT",
          '  - name: "Google"',
          "    type: select",
          "    proxies:",
          '      - "Proxy"',
          mhTags,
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
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-category-ads-all.mrs",
          "  ads-regex:",
          "    type: file",
          "    behavior: classical",
          "    format: yaml",
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-ads-regex.yaml",
          "  google:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-google.mrs",
          "  youtube:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-youtube.mrs",
          "  openai:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-openai.mrs",
          "  games:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-category-games.mrs",
          "  indo:",
          "    type: file",
          "    behavior: domain",
          "    format: mrs",
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-rule-indo.mrs",
          "  geoip-id:",
          "    type: file",
          "    behavior: ipcidr",
          "    format: mrs",
          "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geoip-id.mrs",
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
              "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-category-ads-all.mrs",
              "  ads-regex:",
              "    type: file",
              "    behavior: classical",
              "    format: yaml",
              "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-ads-regex.yaml",
              "  google:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-google.mrs",
              "  youtube:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-youtube.mrs",
              "  openai:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-openai.mrs",
              "  indo:",
              "    type: file",
              "    behavior: domain",
              "    format: mrs",
              "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geosite-rule-indo.mrs",
              "  geoip-id:",
              "    type: file",
              "    behavior: ipcidr",
              "    format: mrs",
              "    path: " + (this.targetCore === "meow" ? "./rule_providers/" : "/etc/xbox/mihomo/rule_providers/") + "geoip-id.mrs",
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
              '      - "Proxy"',
              mhTags,
              '      - "DIRECT"',
              '  - name: "Google"',
              "    type: select",
              "    proxies:",
              '      - "Proxy"',
              mhTags,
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
    buildMultiDnsConfig(proxyOutbounds) {
      const enhancedProxies = proxyOutbounds.map((p) => {
        const clone = Object.assign({}, p);
        clone.routing_mark = 666;
        clone.domain_resolver = "direct-dns";
        return clone;
      });
      const tags = enhancedProxies.map((o) => o.tag);
      const pingUrl = ["http", "://www.gstatic", ".com/generate_204"].join("");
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
            "dns.adguard-dns.com": [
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
          server: "dns.adguard-dns.com",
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

      return {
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
    },
    buildFullConfig(proxyOutbounds) {
      const enhancedProxies = proxyOutbounds.map((p) => {
        const clone = Object.assign({}, p);
        clone.routing_mark = 666;
        clone.domain_resolver = "dns-direct";
        return clone;
      });
      const tags = enhancedProxies.map((o) => o.tag);
      const pingUrl = ["http", "://www.gstatic", ".com/generate_204"].join("");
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
          type: "https",
          tag: "dns-remote",
          server: "cloudflare-dns.com",
          path: "/dns-query",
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
      return {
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
    },
    async     convertConfig() {
      if ((this.targetCore === "xray-onering" || this.enableOnering) && !this.customSniName.trim()) {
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
            text: "Tidak ada link vmess://, vless://, trojan://, ss://, atau hysteria2:// yang valid.",
          });
        }
        const outbounds = [];
        const rawBugs = (this.targetCore === "xray-onering" || this.enableOnering)
          ? this.customSniName.split(/[\s,;]+/).map(b => b.trim()).filter(Boolean)
          : [];

        if (rawBugs.length > 1) {
          const origSni = this.customSniName;
          lines.forEach((line) => {
            rawBugs.forEach((bugDomain) => {
              this.customSniName = bugDomain;
              const ob = this.parseLink(line);
              if (ob) {
                if (ob.settings && ob.settings.vnext && ob.settings.vnext[0]) {
                  ob.settings.vnext[0].address = bugDomain;
                } else if (ob.settings && ob.settings.servers && ob.settings.servers[0]) {
                  ob.settings.servers[0].address = bugDomain;
                }
                const origHost = (ob.streamSettings && ob.streamSettings.wsSettings && ob.streamSettings.wsSettings.host)
                  || (ob.streamSettings && ob.streamSettings.xhttpSettings && ob.streamSettings.xhttpSettings.host)
                  || "";
                if (this.enableOnering && origHost && ob.streamSettings && ob.streamSettings.tlsSettings) {
                  ob.streamSettings.tlsSettings.serverName = "onering:" + origHost + ":" + bugDomain;
                }
                const shortBug = bugDomain.split('.').slice(-2).join('.');
                ob.tag = ob.tag + " [" + shortBug + "]";
                outbounds.push(ob);
              }
            });
          });
          this.customSniName = origSni;
        } else {
          const singleBug = rawBugs.length === 1 ? rawBugs[0] : "";
          lines.forEach((line) => {
            const ob = this.parseLink(line);
            if (ob) {
              if ((this.targetCore === "xray-onering" || this.enableOnering) && singleBug) {
                if (ob.settings && ob.settings.vnext && ob.settings.vnext[0]) {
                  ob.settings.vnext[0].address = singleBug;
                } else if (ob.settings && ob.settings.servers && ob.settings.servers[0]) {
                  ob.settings.servers[0].address = singleBug;
                }
                const origHost = (ob.streamSettings && ob.streamSettings.wsSettings && ob.streamSettings.wsSettings.host)
                  || (ob.streamSettings && ob.streamSettings.httpupgradeSettings && ob.streamSettings.httpupgradeSettings.host)
                  || (ob.streamSettings && ob.streamSettings.xhttpSettings && ob.streamSettings.xhttpSettings.host)
                  || (ob.streamSettings && ob.streamSettings.grpcSettings && ob.streamSettings.grpcSettings.authority)
                  || (ob.streamSettings && ob.streamSettings.tlsSettings && ob.streamSettings.tlsSettings.serverName !== singleBug ? ob.streamSettings.tlsSettings.serverName : "")
                  || "lwb1.xmd.my.id";
                if (ob.streamSettings && ob.streamSettings.tlsSettings) {
                  ob.streamSettings.tlsSettings.serverName = "onering:" + origHost + ":" + singleBug;
                }
              }
              outbounds.push(ob);
            }
          });
        }
        if (outbounds.length === 0) {
          throw new Error("Gagal mem-parsing detail akun.");
        }
        if (this.targetCore === "mihomo" || this.targetCore === "meow") {
          this.isOutputJson = false;
          this.isOutputYaml = true;
          this.jsonOutput = this.buildMihomoConfig(outbounds);
        } else if ((this.targetCore === "xray" || this.targetCore === "xray-onering")) {
          this.isOutputYaml = false;
          this.isOutputJson = true;
          this.jsonOutput = JSON.stringify(this.buildXrayConfig(outbounds), null, 2);
        } else {
          this.isOutputYaml = false;
          this.isOutputJson = true;
          if (this.outputMode === "multidns") {
            this.jsonOutput = JSON.stringify(
              this.buildMultiDnsConfig(outbounds),
              null,
              2,
            );
          } else if (
            this.outputMode === "full" ||
            this.outputMode === "rules"
          ) {
            this.jsonOutput = JSON.stringify(
              this.buildFullConfig(outbounds),
              null,
              2,
            );
          } else {
            this.jsonOutput = JSON.stringify({ outbounds: outbounds }, null, 2);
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
        .replace(/^(sb-|mh-|mw-|sing-box-|mihomo-|meow-|multidns-|rules-|full-)/i, "")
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
    applyMihomoDnsMode(yamlStr, dnsMode) {
      if (!yamlStr || typeof yamlStr !== "string") return yamlStr;
      const targetMode = dnsMode === "fakeip" ? "fake-ip" : "redir-host";
      if (/^(\s+enhanced-mode:\s*).+$/m.test(yamlStr)) {
        yamlStr = yamlStr.replace(
          /^(\s+enhanced-mode:\s*).+$/m,
          "$1" + targetMode,
        );
      } else if (/^dns:\s*$/m.test(yamlStr)) {
        yamlStr = yamlStr.replace(
          /^dns:\s*$/m,
          "dns:\n  enhanced-mode: " +
            targetMode +
            "\n  fake-ip-range: 198.18.0.1/16\n  fake-ip6-range: fc00::/18",
        );
      }
      return yamlStr;
    },
    applySingboxDnsMode(sb, dnsMode) {
      if (!sb || typeof sb !== "object") return sb;
      if (!sb.dns || typeof sb.dns !== "object") sb.dns = {};
      if (!Array.isArray(sb.dns.servers)) sb.dns.servers = [];
      if (!Array.isArray(sb.dns.rules)) sb.dns.rules = [];
      sb.dns.servers = sb.dns.servers.filter(
        (s) =>
          s &&
          s.type !== "fakeip" &&
          s.tag !== "dns-fakeip" &&
          s.tag !== "remote-dns" &&
          s.tag !== "fakeip",
      );
      sb.dns.rules = sb.dns.rules.filter(
        (r) =>
          r &&
          r.server !== "dns-fakeip" &&
          r.server !== "remote-dns" &&
          r.server !== "fakeip",
      );
      if (sb.route && Array.isArray(sb.route.rules)) {
        sb.route.rules = sb.route.rules.filter(
          (r) =>
            !(
              r &&
              Array.isArray(r.ip_cidr) &&
              r.ip_cidr.includes("198.18.0.0/15")
            ),
        );
      }
      const hasLanRule = sb.dns.rules.some(
        (r) =>
          r &&
          (r.domain_suffix === ".lan" ||
            (Array.isArray(r.domain_suffix) &&
              r.domain_suffix.includes(".lan"))),
      );
      if (!hasLanRule) {
        const directSrv = sb.dns.servers.find(
          (s) => s && (s.tag === "dns-direct" || s.tag === "direct-dns"),
        );
        sb.dns.rules.unshift({
          domain_suffix: [".lan"],
          action: "route",
          server: directSrv ? directSrv.tag : "dns-direct",
        });
      }
      if (dnsMode === "fakeip") {
        sb.dns.servers.push({
          type: "fakeip",
          tag: "dns-fakeip",
          inet4_range: "198.18.0.0/15",
          inet6_range: "fc00::/18",
        });
        sb.dns.rules.push({
          query_type: ["A", "AAAA"],
          action: "route",
          server: "dns-fakeip",
        });
        if (sb.route && Array.isArray(sb.route.rules)) {
          const privateIdx = sb.route.rules.findIndex((r) => r.ip_is_private);
          const insertIdx =
            privateIdx !== -1 ? privateIdx : sb.route.rules.length;
          const proxyOb = Array.isArray(sb.outbounds)
            ? sb.outbounds.find(
                (o) => o && (o.type === "selector" || o.type === "urltest"),
              )
            : null;
          sb.route.rules.splice(insertIdx, 0, {
            ip_cidr: ["198.18.0.0/15", "fc00::/18"],
            action: "route",
            outbound: proxyOb ? proxyOb.tag : "PROXY",
          });
        }
        if (!sb.experimental) sb.experimental = {};
        if (!sb.experimental.cache_file) {
          sb.experimental.cache_file = {
            enabled: true,
            path: "/etc/xbox/sing-box/cache.db",
          };
        }
        sb.experimental.cache_file.enabled = true;
        sb.experimental.cache_file.store_fakeip = true;
      } else {
        const hasRemote = sb.dns.servers.some(
          (s) => s && s.tag === "dns-remote",
        );
        if (!hasRemote) {
          const proxyOb = Array.isArray(sb.outbounds)
            ? sb.outbounds.find(
                (o) => o && (o.type === "selector" || o.type === "urltest"),
              )
            : null;
          const detourTag = proxyOb ? proxyOb.tag : "PROXY";
          sb.dns.servers.push({
            type: "https",
            tag: "dns-remote",
            server: "1.1.1.1",
            detour: detourTag,
          });
        }
        if (
          !sb.dns.final ||
          sb.dns.final === "remote-dns" ||
          sb.dns.final === "dns-fakeip"
        ) {
          sb.dns.final = "dns-remote";
        }
        if (sb.experimental && sb.experimental.cache_file) {
          delete sb.experimental.cache_file.store_fakeip;
        }
      }
      return sb;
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
        ".txt,.json,.yaml,.yml,.conf,.vless,.vmess,.trojan,.hysteria,.ss,.ssconf";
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
      this.isOutputYaml = (this.targetCore === "mihomo" || this.targetCore === "meow");
      this.isOutputJson = this.targetCore !== "mihomo" && this.targetCore !== "meow";
    },
    fetchExistingProfiles() {
      const modeNum = this.targetCore === "mihomo" ? 2 : (this.targetCore === "xray" ? 3 : (this.targetCore === "xray-onering" ? 4 : (this.targetCore === "meow" ? 5 : 0)));
      axios
        .post("api.php", { action: "get_profiles", mode: modeNum })
        .then((res) => {
          if (res.data && Array.isArray(res.data.data)) {
            this.existingProfiles = res.data.data.filter(
              (p) =>
                p &&
                p !== "--- Empty ---" &&
                !/^default(\.(json|yaml))?$/i.test(p.trim()),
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
      const modeNum = this.targetCore === "mihomo" ? 2 : (this.targetCore === "xray" ? 3 : (this.targetCore === "xray-onering" ? 4 : (this.targetCore === "meow" ? 5 : 0)));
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
            this.isOutputJson = this.targetCore !== "mihomo" && this.targetCore !== "meow";
            this.isOutputYaml = (this.targetCore === "mihomo" || this.targetCore === "meow");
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
      const modeNum = this.targetCore === "mihomo" ? 2 : (this.targetCore === "xray" ? 3 : (this.targetCore === "xray-onering" ? 4 : (this.targetCore === "meow" ? 5 : 0)));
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
          mode: this.targetCore === "mihomo" ? 2 : (this.targetCore === "xray" ? 3 : (this.targetCore === "xray-onering" ? 4 : (this.targetCore === "meow" ? 5 : 0))),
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
                ((this.targetCore === "mihomo" || this.targetCore === "meow") ? ".yaml" : ".json") +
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
