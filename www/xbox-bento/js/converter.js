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

const SUPPORTED_PROTOCOLS = new Set([
  "vmess://",
  "vless://",
  "trojan://",
  "hysteria2://",
  "hy2://",
  "ss://",
]);
const TLS_PORTS = new Set([443, 2053, 2083, 2087, 2096, 8443]);

function createTransport(data) {
  const transport = {};
  if (data.net && data.net !== "tcp") {
    transport.type = data.net;
    if (data.path) transport.path = data.path;
    if (data.host) transport.headers = { Host: data.host };
  }
  return transport;
}
function createTransportFromParams(params) {
  const transport = {};
  const type = params.get("type");
  if (type && type !== "tcp") {
    transport.type = type;
    if (params.get("path")) transport.path = params.get("path");
    if (params.get("host")) transport.headers = { Host: params.get("host") };
    if (type === "grpc" && params.get("serviceName"))
      transport.service_name = params.get("serviceName");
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
  const data = {
    v: "2",
    ps: tag || "vmess",
    add: server,
    port: server_port,
    id: uuid,
    aid: alter_id || 0,
    scy: security || "auto",
    net: (transport && transport.type) || "tcp",
    type: "none",
    host: (transport && transport.headers && transport.headers.Host) || "",
    path: (transport && transport.path) || "",
    tls: tls && tls.enabled ? "tls" : "",
    sni: (tls && tls.server_name) || "",
  };
  return "vmess://" + safeBtoa(JSON.stringify(data));
}
function convertToVless(outbound) {
  const { server, server_port, uuid, flow, transport, tls, tag } = outbound;
  if (!server || !server_port || !uuid) return null;
  const params = new URLSearchParams();
  if (flow) params.set("flow", flow);
  if (transport && transport.type) params.set("type", transport.type);
  if (transport && transport.path) params.set("path", transport.path);
  if (transport && transport.headers && transport.headers.Host)
    params.set("host", transport.headers.Host);
  if (tls && tls.enabled) {
    params.set(
      "security",
      tls.reality && tls.reality.enabled ? "reality" : "tls",
    );
    if (tls.server_name) params.set("sni", tls.server_name);
    if (tls.utls && tls.utls.fingerprint)
      params.set("fp", tls.utls.fingerprint);
    if (tls.reality && tls.reality.enabled) {
      if (tls.reality.public_key) params.set("pbk", tls.reality.public_key);
      if (tls.reality.short_id) params.set("sid", tls.reality.short_id);
    }
  }
  return (
    "vless://" +
    uuid +
    "@" +
    server +
    ":" +
    server_port +
    "?" +
    params.toString() +
    "#" +
    encodeURIComponent(tag || "vless")
  );
}
function convertToTrojan(outbound) {
  const { server, server_port, password, transport, tls, tag } = outbound;
  if (!server || !server_port || !password) return null;
  const params = new URLSearchParams();
  if (transport && transport.type) params.set("type", transport.type);
  if (transport && transport.path) params.set("path", transport.path);
  if (transport && transport.headers && transport.headers.Host)
    params.set("host", transport.headers.Host);
  if (tls && tls.server_name) params.set("sni", tls.server_name);
  if (tls && Array.isArray(tls.alpn) && tls.alpn.length)
    params.set("alpn", tls.alpn.join(","));
  return (
    "trojan://" +
    encodeURIComponent(password) +
    "@" +
    server +
    ":" +
    server_port +
    "?" +
    params.toString() +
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
  return (
    "hysteria2://" +
    encodeURIComponent(password || "") +
    "@" +
    server +
    ":" +
    server_port +
    "/?" +
    params.toString() +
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
    server +
    ":" +
    server_port +
    "#" +
    encodeURIComponent(tag || "ss")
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
      isOutputYaml: false,
      templateName: "default",
      templateList: new Array("default"),
      rawTemplateJson: "",
      inboundType: "tproxy",
      dnsMode: "remote",
      enableCustomTag: false,
      customTagName: "",
      jsonOutput: "",
      isOutputJson: true,
      profileName: "",
      isConverting: false,
    };
  },
  computed: {
    isInputJson() {
      return this.isSingboxJSON(this.rawLinks.trim());
    },
    convertBtnLabel() {
      if (this.isInputJson) return "Convert to Proxy Configs";
      return this.targetCore === "mihomo"
        ? "Convert to Mihomo"
        : "Convert to Sing-box";
    },
    downloadBtnLabel() {
      if (this.isOutputYaml) return "Download YAML";
      return this.isOutputJson ? "Download JSON" : "Download TXT";
    },
    resultTitle() {
      if (
        !this.isOutputJson &&
        !this.isOutputYaml &&
        this.targetCore !== "mihomo"
      )
        return "Proxy Links Result";
      if (this.isOutputYaml || this.targetCore === "mihomo")
        return "Mihomo YAML Result";
      return "Sing-box JSON Result";
    },
  },
  watch: {
    targetCore(val) {
      this.isOutputYaml = val === "mihomo";
      this.isOutputJson = val !== "mihomo";
      this.templateName = "default";
    },
  },
  methods: {
    onNetworkModeChange() {
      // Perubahan mode diterapkan saat tombol Convert atau Save & Apply diklik
    },
    loadTemplate() {
      axios
        .post("api.php", {
          action: "get_sb_template",
          core: this.targetCore,
          template: this.templateName,
        })
        .then((res) => {
          if (res.data && res.data.status === "OK" && res.data.data) {
            this.rawTemplateJson = res.data.data.content || "";
            if (
              Array.isArray(res.data.data.templates) &&
              res.data.data.templates.length
            ) {
              this.templateList = res.data.data.templates;
            }
          }
        });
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
      ["VMess", "VLESS", "Trojan", "Hysteria2", "SS"].forEach((p) => {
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
      return /^[A-Za-z0-9+/=]+$/.test(clean) && !hasProto;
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

      const found = this.extractConfigsFromText(trimmed);
      const lines = trimmed
        .split(/[\r\n]+/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        if (this.isBase64(line)) {
          try {
            const decLine = safeAtob(line);
            found.push(...this.extractConfigsFromText(decLine));
          } catch (e) {}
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
      const directFromAll = this.extractConfigsFromText(input);
      configs.push(...directFromAll);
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
            server_name: data.sni || data.add,
            insecure: false,
            record_fragment: false,
            utls: { enabled: true, fingerprint: "chrome" },
          };
        }
        const out = {
          type: "vmess",
          tag: generateTag("VMess", enableCustomTag, customTagName),
          server: data.add,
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
        const address = url.hostname;
        const port = parseInt(url.port || 443, 10);
        const params = new URLSearchParams(url.search);
        const transport = createTransportFromParams(params);
        let tls = { enabled: false };
        const sec = params.get("security") || "";
        const tls_enabled =
          sec === "tls" || sec === "reality" || TLS_PORTS.has(port);
        if (tls_enabled) {
          tls = {
            enabled: true,
            server_name: params.get("sni") || address,
            insecure: false,
            record_fragment: false,
            utls: { enabled: true, fingerprint: params.get("fp") || "chrome" },
          };
          const rawAlpn = params.get("alpn");
          if (rawAlpn) tls.alpn = rawAlpn.split(",");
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
        const params = new URLSearchParams(url.search);
        const transport = createTransportFromParams(params);
        const tls = {
          enabled: true,
          server_name: params.get("sni") || url.hostname,
          insecure: false,
          alpn: ["http/1.1"],
          record_fragment: false,
          utls: { enabled: true, fingerprint: "chrome" },
        };
        const out = {
          type: "trojan",
          tag: generateTag("Trojan", enableCustomTag, customTagName),
          server: url.hostname,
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
          !url.hostname ||
          !url.port
        )
          return null;
        const params = new URLSearchParams(url.search);
        const out = {
          type: "hysteria2",
          tag: generateTag("Hysteria2", enableCustomTag, customTagName),
          server: url.hostname,
          server_port: parseInt(url.port, 10),
          password:
            decodeURIComponent(url.username) || params.get("password") || "",
          tls: {
            enabled: true,
            server_name: params.get("sni") || url.hostname,
            insecure: true,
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
        const url = new URL(input);
        if (url.protocol.toLowerCase() !== "ss:") return null;
        const server = url.hostname;
        const port = parseInt(url.port, 10);
        if (!server || !port || isNaN(port)) return null;
        let method = "",
          password = "";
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
    parseLink(raw) {
      const lower = raw.toLowerCase();
      if (lower.startsWith("vmess://"))
        return this.convertVmess(raw, this.enableCustomTag, this.customTagName);
      if (lower.startsWith("vless://"))
        return this.convertVless(raw, this.enableCustomTag, this.customTagName);
      if (lower.startsWith("trojan://"))
        return this.convertTrojan(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      if (lower.startsWith("hysteria2://") || lower.startsWith("hy2://"))
        return this.convertHysteria2(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      if (lower.startsWith("ss://"))
        return this.convertShadowsocks(
          raw,
          this.enableCustomTag,
          this.customTagName,
        );
      return null;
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
        if (link) links.push(link);
      });
      return links;
    },
    buildMihomoConfig(proxyOutbounds) {
      const yamlProxies = new Array("proxies:");
      const tags = new Array();

      proxyOutbounds.forEach((ob) => {
        tags.push(ob.tag);
        yamlProxies.push("  - name: " + JSON.stringify(ob.tag));
        yamlProxies.push(
          "    type: " + (ob.type === "shadowsocks" ? "ss" : ob.type),
        );
        yamlProxies.push("    server: " + ob.server);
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
            if (ob.obfs.password)
              yamlProxies.push(
                "    obfs-password: " + JSON.stringify(ob.obfs.password),
              );
          }
        } else if (ob.type === "shadowsocks") {
          yamlProxies.push("    cipher: " + ob.method);
          yamlProxies.push(
            "    password: " + JSON.stringify(ob.password || ""),
          );
        }

        yamlProxies.push("    udp: true");

        if (ob.tls && ob.tls.enabled) {
          yamlProxies.push("    tls: true");
          yamlProxies.push(
            "    servername: " + (ob.tls.server_name || ob.server),
          );
          yamlProxies.push("    skip-cert-verify: true");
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
            if (ob.tls.reality.short_id)
              yamlProxies.push("      short-id: " + ob.tls.reality.short_id);
          }
        }

        if (ob.transport && ob.transport.type === "ws") {
          yamlProxies.push("    network: ws");
          yamlProxies.push("    ws-opts:");
          yamlProxies.push(
            "      path: " + JSON.stringify(ob.transport.path || "/"),
          );
          if (ob.transport.headers && ob.transport.headers.Host) {
            yamlProxies.push("      headers:");
            yamlProxies.push("        Host: " + ob.transport.headers.Host);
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

      const mhTags = proxyOutbounds
        .map((o) => "      - " + JSON.stringify(o.tag || "proxy"))
        .join("\n");
      const isFakeIp = this.singboxDnsMode === "fakeip";
      const dnsModeStr = isFakeIp ? "fake-ip" : "redir-host";
      const isTun = this.networkMode === "tun" || this.networkMode === "mixed";
      const tunBlock = `\n\ntun:\n  enable: ${isTun ? "true" : "false"}\n  device: tun0\n  stack: gvisor\n  mtu: 1420\n  auto-route: false\n  auto-detect-interface: false\n  dns-hijack:\n    - any:53\n    - tcp://any:53`;
      const fakeIpCfg = isFakeIp
        ? '\n  fake-ip-range: 198.18.0.1/16\n  fake-ip-filter:\n    - "*.lan"\n    - "+.pool.ntp.org"'
        : "";
      const pingUrl = ["http", "://www.gstatic", ".com/generate_204"].join("");

      const baseHeader = `bind-address: "*"\nmixed-port: 7890\ntproxy-port: 9898\nredir-port: 9797\nallow-lan: true\nmode: rule\nlog-level: warning\nipv6: false\nunified-delay: true\ntcp-concurrent: true\ngeodata-loader: memconservative\nauto-detect-interface: true\nrouting-mark: 666\nexternal-controller: 0.0.0.0:9090\nexternal-ui: ui`;

      if (this.outputMode === "multidns") {
        return `${baseHeader}\n\nhosts:\n  cloudflare-dns.com:\n    - 1.1.1.1\n    - 1.0.0.1\n  dns.google:\n    - 8.8.8.8\n    - 8.8.4.4\n  dns.adguard-dns.com:\n    - 94.140.14.14\n    - 94.140.15.15\n  dns11.quad9.net:\n    - 9.9.9.11\n    - 149.112.112.11\n\nsniffer:\n  enable: true\n  force-dns-mapping: true\n  parse-pure-ip: true\n  override-destination: false\n  sniff:\n    HTTP:\n      ports: [80, 8080-8880]\n    TLS:\n      ports: [443, 5228, 8443]\n\ndns:\n  enable: true\n  listen: 0.0.0.0:1053\n  ipv6: false\n  enhanced-mode: ${dnsModeStr}${fakeIpCfg}\n  respect-rules: true\n  default-nameserver:\n    - 1.1.1.1\n    - 8.8.8.8\n  proxy-server-nameserver:\n    - tls://1.1.1.1\n    - tls://8.8.8.8\n  direct-nameserver:\n    - "https://1.1.1.1/dns-query"\n    - "https://8.8.8.8/dns-query"\n  nameserver-policy:\n    "rule-set:ads": rcode://success\n    "rule-set:google":\n      - "https://dns.google/dns-query#Google"\n    "rule-set:games":\n      - "https://dns11.quad9.net/dns-query#Games"\n    "+.id,+.co.id,+.go.id,+.ac.id":\n      - "https://1.1.1.1/dns-query"\n      - "https://8.8.8.8/dns-query"\n  nameserver:\n    - "https://cloudflare-dns.com/dns-query#Proxy"\n    - "https://dns.adguard-dns.com/dns-query#Proxy"${tunBlock}\n\n${proxiesBlock}\n\nproxy-groups:\n  - name: "Proxy"\n    type: select\n    proxies:\n      - "AUTO"\n${mhTags}\n      - DIRECT\n  - name: "Region"\n    type: select\n    proxies:\n      - "Proxy"\n${mhTags}\n      - DIRECT\n  - name: "Google"\n    type: select\n    proxies:\n      - "Proxy"\n${mhTags}\n      - DIRECT\n  - name: "Games"\n    type: select\n    proxies:\n      - DIRECT\n      - "Proxy"\n${mhTags}\n  - name: "AUTO"\n    type: url-test\n    url: ${pingUrl}\n    interval: 300\n    tolerance: 50\n    lazy: false\n    proxies:\n${mhTags}\n\nrule-providers:\n  ads:\n    type: file\n    behavior: domain\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geosite-category-ads-all.mrs
  ads-regex:
    type: file
    behavior: classical
    format: yaml
    path: /etc/xbox/mihomo/rule_providers/geosite-ads-regex.yaml\n  google:\n    type: file\n    behavior: domain\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geosite-google.mrs\n  games:\n    type: file\n    behavior: domain\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geosite-category-games.mrs\n  indo:\n    type: file\n    behavior: domain\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geosite-rule-indo.mrs\n  geoip-id:\n    type: file\n    behavior: ipcidr\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geoip-id.mrs\n\nrules:\n  - AND,((NETWORK,udp),(DST-PORT,443)),REJECT\n  - RULE-SET,ads,REJECT
  - RULE-SET,ads-regex,REJECT\n  - RULE-SET,google,Google\n  - RULE-SET,games,Games\n  - RULE-SET,indo,DIRECT\n  - DOMAIN-SUFFIX,id,Region\n  - RULE-SET,geoip-id,Region,no-resolve\n  - MATCH,Proxy\n`;
      }

      const rulesProv =
        this.outputMode === "rules"
          ? `\nrule-providers:\n  ads:\n    type: file\n    behavior: domain\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geosite-category-ads-all.mrs
  ads-regex:
    type: file
    behavior: classical
    format: yaml
    path: /etc/xbox/mihomo/rule_providers/geosite-ads-regex.yaml\n  geoip-id:\n    type: file\n    behavior: ipcidr\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geoip-id.mrs\n`
          : "";
      const dnsPolicy =
        this.outputMode === "rules"
          ? `\n  nameserver-policy:\n    "rule-set:ads": rcode://success\n    "+.id,+.co.id,+.go.id,+.ac.id":\n      - "https://1.1.1.1/dns-query"\n      - "https://8.8.8.8/dns-query"`
          : "";
      const rulesList =
        this.outputMode === "rules"
          ? `rules:\n  - AND,((NETWORK,udp),(DST-PORT,443)),REJECT\n  - RULE-SET,ads,REJECT
  - RULE-SET,ads-regex,REJECT\n  - DOMAIN-SUFFIX,id,Region\n  - RULE-SET,geoip-id,Region,no-resolve\n  - MATCH,PROXY\n`
          : `rules:\n  - AND,((NETWORK,udp),(DST-PORT,443)),REJECT\n  - MATCH,PROXY\n`;

      return `${baseHeader}\n\ndns:\n  enable: true\n  listen: 0.0.0.0:1053\n  ipv6: false\n  enhanced-mode: ${dnsModeStr}${fakeIpCfg}\n  respect-rules: true\n  default-nameserver:\n    - 1.1.1.1\n    - 8.8.8.8\n  proxy-server-nameserver:\n    - tls://1.1.1.1\n    - tls://8.8.8.8\n  direct-nameserver:\n    - "https://1.1.1.1/dns-query"\n    - "https://8.8.8.8/dns-query"${dnsPolicy}\n  nameserver:\n    - "https://1.1.1.1/dns-query#PROXY"\n    - "https://8.8.8.8/dns-query#PROXY"${tunBlock}\n\n${proxiesBlock}\n\nproxy-groups:\n  - name: "PROXY"\n    type: select\n    proxies:\n      - "AUTO"\n${mhTags}\n  - name: "AUTO"\n    type: url-test\n    url: ${pingUrl}\n    interval: 300\n    tolerance: 50\n    lazy: false\n    proxies:\n${mhTags}\n${rulesProv}\n${rulesList}`;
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
          default: "Proxy",
        },
        {
          type: "selector",
          tag: "Google",
          outbounds: ["Proxy"].concat(tags).concat(["direct"]),
          default: "Proxy",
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

      const net = this.networkMode || "tproxy";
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
      let inbounds = [];
      if (net === "tun") {
        inbounds = [
          {
            type: "tun",
            tag: "tun-in",
            interface_name: "tun0",
            address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"],
            mtu: 1420,
            auto_route: false,
            strict_route: false,
            stack: "gvisor",
          },
          mixedIn,
          dnsIn,
        ];
      } else if (net === "mixed") {
        inbounds = [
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
            address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"],
            mtu: 1420,
            auto_route: false,
            strict_route: false,
            stack: "gvisor",
          },
          mixedIn,
          dnsIn,
        ];
      } else if (net === "redirect") {
        inbounds = [
          {
            type: "redirect",
            tag: "redirect-in",
            listen: "::",
            listen_port: 9797,
          },
          mixedIn,
          dnsIn,
        ];
      } else if (net === "enhance") {
        inbounds = [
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
      } else {
        inbounds = [
          { type: "tproxy", tag: "tproxy-in", listen: "::", listen_port: 9898 },
          mixedIn,
          dnsIn,
        ];
      }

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
          type: "https",
          tag: "direct-dns",
          domain_resolver: "hosts",
          server: "cloudflare-dns.com",
        },
      ];

      if (isFakeIp) {
        dnsServers.push({
          type: "fakeip",
          tag: "dns-fakeip",
          inet4_range: "198.18.0.0/15",
          inet6_range: "fc00::/18",
        });
        dnsRules.unshift({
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

      const dnsRules = [
        { domain_suffix: ".lan", action: "route", server: "direct-dns" },
        { rule_set: ["geosite-google"], action: "route", server: "Google-dns" },
        { rule_set: ["geosite-games"], action: "route", server: "Quad9-dns" },
        { rule_set: ["geosite-id"], action: "route", server: "direct-dns" },
        { clash_mode: "direct", action: "route", server: "direct-dns" },
        { clash_mode: "global", action: "route", server: "CloudFlare-dns" },
      ];

      const routeObj = {
        default_mark: 666,
        auto_detect_interface: true,
        default_domain_resolver: "direct-dns",
        final: "Proxy",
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
          { protocol: "dns", action: "hijack-dns" },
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
            rule_set: ["geosite-google"],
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
            outbound: "direct",
          },
        ],
      };

      return {
        log: { level: "warn", timestamp: true },
        dns: {
          servers: dnsServers,
          rules: dnsRules,
          final: "CloudFlare-dns",
          strategy: "prefer_ipv4",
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
          cache_file: { enabled: true, store_fakeip: true },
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
      const outbounds = [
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
        .concat(enhancedProxies)
        .concat([{ type: "direct", tag: "direct", routing_mark: 666 }]);

      const net = this.networkMode || "tproxy";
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
      let inbounds = [];
      if (net === "tun") {
        inbounds = [
          {
            type: "tun",
            tag: "tun-in",
            interface_name: "tun0",
            mtu: 1420,
            stack: "gvisor",
            address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"],
            auto_route: false,
            strict_route: false,
          },
          mixedIn,
          dnsIn,
        ];
      } else if (net === "mixed") {
        inbounds = [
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
            mtu: 1420,
            stack: "gvisor",
            address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"],
            auto_route: false,
            strict_route: false,
          },
          mixedIn,
          dnsIn,
        ];
      } else if (net === "redirect") {
        inbounds = [
          {
            type: "redirect",
            tag: "redirect-in",
            listen: "::",
            listen_port: 9797,
          },
          mixedIn,
          dnsIn,
        ];
      } else if (net === "enhance") {
        inbounds = [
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
      } else {
        inbounds = [
          { type: "tproxy", tag: "tproxy-in", listen: "::", listen_port: 9898 },
          mixedIn,
          dnsIn,
        ];
      }
      const isFakeIp = this.singboxDnsMode === "fakeip";
      const dnsServers = [
        {
          type: "https",
          tag: "dns-remote",
          server: "1.1.1.1",
          detour: "PROXY",
        },
        { type: "https", tag: "dns-direct", server: "1.1.1.1" },
      ];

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
        routeObj.rules.push({
          ip_cidr: ["198.18.0.0/15", "fc00::/18"],
          action: "route",
          outbound: "PROXY",
        });
      }

      const dnsRules = [];
      const routeObj = {
        default_mark: 666,
        auto_detect_interface: true,
        default_domain_resolver: "dns-direct",
        final: "PROXY",
        rules: [
          { action: "sniff" },
          { protocol: "dns", action: "hijack-dns" },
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
        routeObj.rules.push(
          { rule_set: ["geosite-ads"], action: "reject" },
          {
            rule_set: ["geosite-id", "geoip-id"],
            action: "route",
            outbound: "Region",
          },
        );
      }
      return {
        log: { level: "warn", timestamp: true },
        dns: {
          servers: dnsServers,
          rules: dnsRules,
          final: "dns-remote",
          strategy: "prefer_ipv4",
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
          cache_file: { enabled: true, store_fakeip: true },
        },
      };
    },
    async convertConfig() {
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
          this.isConverting = false;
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
          this.isConverting = false;
          return Swal.fire({
            icon: "warning",
            title: "Akun Tidak Ditemukan",
            text: "Tidak ada link vmess://, vless://, trojan://, ss://, atau hysteria2:// yang valid.",
          });
        }
        const outbounds = [];
        lines.forEach((line) => {
          const ob = this.parseLink(line);
          if (ob) outbounds.push(ob);
        });
        this.isConverting = false;
        if (outbounds.length === 0)
          throw new Error("Gagal mem-parsing detail akun.");
        if (this.targetCore === "mihomo") {
          this.isOutputJson = false;
          this.isOutputYaml = true;
          this.jsonOutput =
            this.outputMode === "multidns"
              ? this.buildMihomoConfig(outbounds)
              : this.applyMihomoDnsMode(
                  this.buildMihomoConfig(outbounds),
                  this.singboxDnsMode,
                );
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
        if (
          this.targetCore === "sing-box" &&
          this.outputMode !== "outbound" &&
          this.outputMode !== "multidns" &&
          this.jsonOutput
        ) {
          try {
            const parsedSb = JSON.parse(this.jsonOutput);
            this.applySingboxDnsMode(parsedSb, this.singboxDnsMode);
            this.jsonOutput = JSON.stringify(parsedSb, null, 2);
          } catch (e) {}
        }
        if (!this.profileName) {
          const first = outbounds.find(Boolean);
          if (first) {
            this.profileName = first.tag.replace(/[^a-zA-Z0-9_-]/g, "_");
            this.syncProfileNameWithDnsMode(this.singboxDnsMode);
          }
        } else {
          this.syncProfileNameWithDnsMode(this.singboxDnsMode);
        }
        this.showToast(
          outbounds.length + " akun berhasil dikonversi!",
          "success",
        );
      } catch (err) {
        this.isConverting = false;
        Swal.fire({
          icon: "error",
          title: "Gagal Konversi",
          text: err.message,
        });
      }
    },
    syncProfileNameWithDnsMode(dnsMode) {
      if (!this.profileName || this.outputMode === "outbound") return;
      const netPrefix = (this.networkMode || "tproxy").toLowerCase();
      const dnsPrefix =
        (dnsMode || this.singboxDnsMode) === "fakeip"
          ? "fake-ip"
          : "redir-host";
      const baseName = this.profileName.replace(
        /^(tproxy|enhance|enhanced|mixed|redirect|tun)?_?(standard|redir-host|redirhost|fakeip|fake-ip)_/i,
        "",
      );
      this.profileName = `${netPrefix}_${dnsPrefix}_${baseName}`;
    },
    applyMihomoDnsMode(yamlStr, dnsMode) {
      if (!yamlStr || typeof yamlStr !== "string") return yamlStr;
      const targetMode = dnsMode === "fakeip" ? "fake-ip" : "redir-host";
      if (/^\s*enhanced-mode:/m.test(yamlStr)) {
        yamlStr = yamlStr.replace(
          /^(\s*enhanced-mode:\s*).*$/m,
          "$1" + targetMode,
        );
      } else if (/^dns:\s*$/m.test(yamlStr)) {
        yamlStr = yamlStr.replace(
          /^dns:\s*$/m,
          "dns:\n  enhanced-mode: " +
            targetMode +
            "\n  fake-ip-range: 198.18.0.1/16",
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

      if (dnsMode === "fakeip") {
        sb.dns.servers.push({
          type: "fakeip",
          tag: "dns-fakeip",
          inet4_range: "198.18.0.0/15",
          inet6_range: "fc00::/18",
        });
        sb.dns.rules.unshift({
          query_type: ["A", "AAAA"],
          server: "dns-fakeip",
        });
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
      const blob = new Blob([this.jsonOutput], { type: "text/" + ext });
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
          const content = await this.fetchContent(result.value.trim());
          this.isConverting = false;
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
      this.isOutputJson = true;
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
          mode: this.targetCore === "mihomo" ? 1 : 0,
          profile: this.profileName.trim(),
          content: this.jsonOutput,
        })
        .then((res) => {
          if (res.data && res.data.status === "OK") {
            Swal.fire({
              icon: "success",
              title: "Tersimpan!",
              text:
                "Profil '" +
                res.data.data +
                (this.targetCore === "mihomo" ? ".yaml" : ".json") +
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
    axios.post("api.php", { action: "get_system_config" }).then((res) => {
      if (res.data && res.data.data) {
        if (res.data.data.network_mode) {
          this.networkMode = res.data.data.network_mode;
        }
        if (res.data.data.dns_mode) {
          this.singboxDnsMode =
            res.data.data.dns_mode === "fake-ip" ? "fakeip" : "standard";
        }
      }
    });
  },
}).mount("#app");

// Auto-sync inbounds & port hasil Converter dengan network_mode aktif di setting.ini
(function () {
  async function applyModeToConverted(rawText, coreType) {
    try {
      const res = await fetch("api.php?action=get_system_config");
      const payload = await res.json();
      const data = (payload && payload.data) || {};
      const nm = (data.network_mode || "tproxy").toLowerCase();
      const rport = parseInt(data.redir_port || 9797, 10);
      const tport = parseInt(data.tproxy_port || 9898, 10);
      const dport = parseInt(data.mihomo_dns_port || 1053, 10);

      if (coreType === "sing-box") {
        const obj = JSON.parse(rawText);
        if (Array.isArray(obj.outbounds)) {
          obj.outbounds.forEach((o) => {
            if (
              [
                "direct",
                "vless",
                "vmess",
                "trojan",
                "shadowsocks",
                "hysteria2",
              ].includes(o.type)
            ) {
              o.routing_mark = 666;
            }
          });
        }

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
          listen_port: dport,
        };

        if (nm === "tun") {
          obj.inbounds = [
            {
              type: "tun",
              tag: "tun-in",
              interface_name: "tun0",
              mtu: 1420,
              stack: "gvisor",
              address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"],
              mtu: 1420,
              auto_route: false,
              strict_route: false,
            },
            mixedIn,
            dnsIn,
          ];
        } else if (nm === "mixed") {
          obj.inbounds = [
            {
              type: "redirect",
              tag: "redirect-in",
              listen: "::",
              listen_port: rport,
            },
            {
              type: "tun",
              tag: "tun-in",
              interface_name: "tun0",
              mtu: 1420,
              stack: "gvisor",
              address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"],
              auto_route: false,
              strict_route: false,
            },
            mixedIn,
            dnsIn,
          ];
        } else if (nm === "enhance") {
          obj.inbounds = [
            {
              type: "redirect",
              tag: "redirect-in",
              listen: "::",
              listen_port: rport,
            },
            {
              type: "tproxy",
              tag: "tproxy-in",
              listen: "::",
              listen_port: tport,
              network: "udp",
            },
            mixedIn,
            dnsIn,
          ];
        } else if (nm === "redirect") {
          obj.inbounds = [
            {
              type: "redirect",
              tag: "redirect-in",
              listen: "::",
              listen_port: rport,
            },
            mixedIn,
            dnsIn,
          ];
        } else {
          obj.inbounds = [
            {
              type: "tproxy",
              tag: "tproxy-in",
              listen: "::",
              listen_port: tport,
            },
            mixedIn,
            dnsIn,
          ];
        }
        return JSON.stringify(obj, null, 2);
      } else if (coreType === "mihomo") {
        const tunEn = nm === "tun" || nm === "mixed" ? "true" : "false";
        let yaml = rawText;
        yaml = yaml.replace(
          /(^tun:\s*\n(?:\s+.*\n)*?\s+enable:\s*)(?:true|false)/m,
          "" + tunEn,
        );
        return yaml;
      }
    } catch (e) {}
    return rawText;
  }
  window.applyModeToConverted = applyModeToConverted;
})();
