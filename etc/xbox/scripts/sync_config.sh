#!/bin/sh
exec php-cli -r '
$iniFile = "/etc/xbox/setting.ini";
$ini = @file_get_contents($iniFile) ?: "";

$getVal = function($key, $def) use ($ini) {
  if (preg_match_all("/^\s*" . preg_quote($key, "/") . "\s*=\s*[\"\x27]?([^\"\x27\r\n#]+)[\"\x27]?/m", $ini, $m) && !empty($m[1])) {
    return trim(end($m[1]));
  }
  return $def;
};

$net = strtolower($getVal("network_mode", "tproxy"));
if (substr($getVal("bin_name", ""), -5) === "-ebpf") { $net = "ebpf"; }
$redirPort = (int)$getVal("redir_port", 9797);
$tproxyPort = (int)$getVal("tproxy_port", 9898);
$dnsPort = (int)$getVal("mihomo_dns_port", 1053);
$dnsMode = strtolower($getVal("mihomo_enhanced_mode", "redir-host"));
$ipv6En = ($getVal("ipv6", "false") === "true");
$listenAddr = $ipv6En ? "::" : "0.0.0.0";
$lanIf = $getVal("lan_bridge", "br-lan");
$nameSingCfg   = $getVal("name_sing_config", "config.json");
$nameMihomoCfg = $getVal("name_mihomo_config", "config.yaml");
$nameMeowCfg   = $getVal("name_meow_config", "config.yaml");
$nameXrayCfg   = $getVal("name_xray_config", "config.json");

// 1. SINKRONISASI SING-BOX (/etc/xbox/sing-box/config.json)
$wanIf = trim(shell_exec("ip -4 route show default 2>/dev/null | awk \"{print \\$5; exit}\"") ?: "");
if ($wanIf === "" || $wanIf === "lo" || $wanIf === "tun0") {
  $wanIf = "";
}
$sbFile = "/etc/xbox/sing-box/" . $nameSingCfg;
if (file_exists($sbFile)) {
  $sb = json_decode(file_get_contents($sbFile), true);
  if (is_array($sb)) {
    $tunAddrs = $ipv6En ? ["172.19.0.1/30", "fdfe:dcba:9876::1/126"] : ["172.19.0.1/30"];
    $tunIn = [
      "type" => "tun",
      "tag" => "tun-in",
      "interface_name" => "tun0",
      "address" => $tunAddrs,
      "mtu" => 1420,
      "auto_route" => ($net === "tun-auto"),
      "strict_route" => ($net === "tun-auto")
    ];
    $dnsIn = [
      "type" => "direct",
      "tag" => "dns-in",
      "listen" => $listenAddr,
      "listen_port" => $dnsPort
    ];

    switch ($net) {
      case "ebpf":
        $sb["inbounds"] = [
          [
            "type" => "ebpf",
            "tag" => "ebpf-in",
            "network" => ["tcp", "udp"],
            "local" => [
              "enabled" => true,
              "data_plane" => "cgroup",
              "dns_mode" => "respect_policy",
              "ipv6" => $ipv6En,
              "bypass_private_address" => true
            ],
            "shared" => [
              "enabled" => true,
              "data_plane" => "packet_rewrite",
              "dns_mode" => "hijack",
              "interface" => [$lanIf],
              "ipv6" => $ipv6En,
              "bypass_private_address" => true
            ]
          ]
        ];
        break;
      case "tun":
      case "tun-auto":
        $sb["inbounds"] = [$tunIn, $dnsIn];
        break;
      case "mixed":
        $sb["inbounds"] = [
          ["type" => "redirect", "tag" => "redirect-in", "listen" => $listenAddr, "listen_port" => $redirPort],
          $tunIn,
          $dnsIn
        ];
        break;
      case "enhance":
        $sb["inbounds"] = [
          ["type" => "redirect", "tag" => "redirect-in", "listen" => $listenAddr, "listen_port" => $redirPort],
          ["type" => "tproxy", "tag" => "tproxy-in", "listen" => $listenAddr, "listen_port" => $tproxyPort, "network" => "udp"],
          $dnsIn
        ];
        break;
      case "redirect":
        $sb["inbounds"] = [
          ["type" => "redirect", "tag" => "redirect-in", "listen" => $listenAddr, "listen_port" => $redirPort],
          $dnsIn
        ];
        break;
      default:
        $sb["inbounds"] = [
          ["type" => "tproxy", "tag" => "tproxy-in", "listen" => $listenAddr, "listen_port" => $tproxyPort],
          $dnsIn
        ];
        break;
    }

    $sb["inbounds"][] = [
      "type" => "mixed",
      "tag" => "mixed-in",
      "listen" => "127.0.0.1",
      "listen_port" => 7890
    ];

    if (!isset($sb["experimental"]) || !is_array($sb["experimental"])) $sb["experimental"] = [];
    $sb["experimental"]["cache_file"] = ["enabled" => true, "store_fakeip" => true];

    if (!isset($sb["http_clients"]) || !is_array($sb["http_clients"]) || count($sb["http_clients"]) === 0) {
      $sb["http_clients"] = [["tag" => "default-http"]];
    }

    if (!isset($sb["route"]) || !is_array($sb["route"])) $sb["route"] = [];
    $sb["route"]["auto_detect_interface"] = true;
    $sb["route"]["default_mark"] = 666;
    $directDnsTag = "dns-direct";

    foreach ($sb["dns"]["servers"] ?? [] as $ds) {
      $t = $ds["tag"] ?? "";
      if (in_array($t, ["direct-dns", "dns-direct"], true)) {
        $directDnsTag = $t;
        break;
      }
    }
    $sb["route"]["default_domain_resolver"] = $directDnsTag;
    $sb["route"]["default_http_client"] = $sb["http_clients"][0]["tag"] ?? "default-http";

    $cleanRules = array_values(array_filter($sb["route"]["rules"] ?? [], function($r) {
      return ($r["action"] ?? "") !== "sniff" && ($r["action"] ?? "") !== "hijack-dns";
    }));
    $sb["route"]["rules"] = array_merge(
      [["action" => "sniff"], ["type" => "logical", "mode" => "or", "rules" => [["port" => 53], ["protocol" => "dns"]], "action" => "hijack-dns"]],
      $cleanRules
    );

    if (isset($sb["outbounds"]) && is_array($sb["outbounds"])) {
      foreach ($sb["outbounds"] as &$ob) {
        $t = $ob["type"] ?? "";
        if (!in_array($t, ["selector", "urltest", "block", "dns"], true)) {
          $ob["routing_mark"] = 666;
          if ($t !== "direct") {
            $ob["domain_resolver"] = $directDnsTag;
          }
        }
      }
      unset($ob);
    }

    if (!isset($sb["dns"]) || !is_array($sb["dns"])) $sb["dns"] = ["servers" => [], "rules" => []];
    unset($sb["dns"]["fakeip"]);
    $servers = array_values(array_filter($sb["dns"]["servers"] ?? [], function($s) {
      return ($s["type"] ?? "") !== "fakeip" && !in_array($s["tag"] ?? "", ["dns-fakeip", "fakeip"], true);
    }));
    $dnsRules = array_values(array_filter($sb["dns"]["rules"] ?? [], function($r) {
      return !in_array($r["server"] ?? "", ["dns-fakeip", "fakeip"], true);
    }));

    if ($dnsMode === "fake-ip") {
      $servers[] = [
        "type" => "fakeip",
        "tag" => "dns-fakeip",
        "inet4_range" => "198.18.0.0/15",
        "inet6_range" => "fc00::/18"
      ];
      $dnsRules[] = ["query_type" => ["A", "AAAA"], "action" => "route", "server" => "dns-fakeip"];
    } else {
      $existingTags = array_values(array_filter(array_column($servers, "tag"), function($t) { return $t !== "hosts"; }));
      $remoteTag = "dns-remote";
      foreach ($servers as $s) {
        if (in_array($s["tag"] ?? "", ["CloudFlare-dns", "dns-proxy", "dns-remote", "remote-dns"], true)) {
          $remoteTag = $s["tag"];
          break;
        }
      }
      if (empty($sb["dns"]["final"]) || !in_array($sb["dns"]["final"], $existingTags, true)) {
        $sb["dns"]["final"] = in_array($remoteTag, $existingTags, true) ? $remoteTag : ($existingTags[0] ?? "direct-dns");
      }
    }
    $sb["dns"]["servers"] = $servers;
    $sb["dns"]["rules"] = $dnsRules;

    $sb["route"]["rules"] = array_values(array_filter($sb["route"]["rules"], function($r) {
      return !in_array("198.18.0.0/15", $r["ip_cidr"] ?? [], true);
    }));
    if ($dnsMode === "fake-ip") {
      $proxyTag = "PROXY";
      foreach ($sb["outbounds"] ?? [] as $ob) {
        if (($ob["type"] ?? "") === "selector") { $proxyTag = $ob["tag"]; break; }
      }
      array_splice($sb["route"]["rules"], 2, 0, [["action" => "route", "ip_cidr" => ["198.18.0.0/15", "fc00::/18"], "outbound" => $proxyTag]]);
    }

    if (isset($sb["experimental"])) {
      $_exp = $sb["experimental"];
      unset($sb["experimental"]);
      $sb["experimental"] = $_exp;
    }
    $quic = $getVal("quic", "disable");
    if (isset($sb["route"]["rules"]) && is_array($sb["route"]["rules"])) {
      $sb["route"]["rules"] = array_values(array_filter($sb["route"]["rules"], function ($r) {
        return !(isset($r["protocol"]) && ($r["protocol"] === "quic" || (is_array($r["protocol"]) && in_array("quic", $r["protocol"], true))));
      }));
      if ($quic === "disable") {
        $dnsIdx = -1;
        foreach ($sb["route"]["rules"] as $idx => $r) {
          if (isset($r["action"]) && $r["action"] === "hijack-dns") {
            $dnsIdx = $idx;
            break;
          }
        }
        array_splice($sb["route"]["rules"], $dnsIdx + 1, 0, [["protocol" => "quic", "action" => "reject"]]);
      }
    }
    $sb["log"]["level"] = "panic";
    if ($wanIf !== "") {
      $sb["route"]["auto_detect_interface"] = false;
      $sb["route"]["default_interface"] = $wanIf;
    } else {
      $sb["route"]["auto_detect_interface"] = true;
      unset($sb["route"]["default_interface"]);
    }
    $orderedRoute = [];
    foreach (["final", "auto_detect_interface", "default_interface", "default_mark", "default_domain_resolver"] as $rk) {
      if (array_key_exists($rk, $sb["route"])) {
        $orderedRoute[$rk] = $sb["route"][$rk];
      }
    }
    foreach ($sb["route"] as $rk => $rv) {
      if (!array_key_exists($rk, $orderedRoute)) {
        $orderedRoute[$rk] = $rv;
      }
    }
    $sb["route"] = $orderedRoute;
    file_put_contents($sbFile, json_encode($sb, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n", LOCK_EX);
  }
}

// 2. SINKRONISASI MIHOMO / MEOW-RS
$curBin = $getVal("bin_name", "");
$isMeow = ($curBin === "meow");
$mhFile = $isMeow ? "/etc/xbox/meow/" . $nameMeowCfg : "/etc/xbox/mihomo/" . $nameMihomoCfg;

if (file_exists($mhFile)) {
  $yaml = file_get_contents($mhFile);
  $tunEn = ($net === "tun" || $net === "tun-auto" || $net === "mixed") ? "true" : "false";
  $autoRouteStr = ($net === "tun-auto") ? "true" : "false";
  $ipv6Str = $ipv6En ? "true" : "false";

  $yaml = preg_replace("/^[ \t]*(bind-address|mixed-port|tproxy-port|redir-port|routing-mark|geodata-loader|auto-detect-interface|find-process-mode|keep-alive-idle|keep-alive-interval|allow-lan|mode|log-level|ipv6|external-controller|external-ui)\s*:.*\r?\n?/m", "", $yaml);
  $yaml = preg_replace("/^listeners:\s*\n(?:(?:[ \t]+.*|\s*)\n)*/m", "", $yaml);
  $yaml = preg_replace("/^tun:\s*\n(?:(?:[ \t]+.*|\s*)\n)*/m", "", $yaml);

  $ebpfHeader = ($net === "ebpf" && !$isMeow)
      ? "listeners:\n"
      . "  - name: ebpf-in\n"
      . "    type: ebpf\n"
      . "    network:\n"
      . "      - tcp\n"
      . "      - udp\n"
      . "    local:\n"
      . "      enable: true\n"
      . "      data-plane: cgroup\n"
      . "      dns-mode: respect-policy\n"
      . "      ipv6: " . $ipv6Str . "\n"
      . "      bypass-private-address: true\n"
      . "    shared:\n"
      . "      enable: true\n"
      . "      data-plane: packet-rewrite\n"
      . "      dns-mode: hijack\n"
      . "      interface:\n"
      . "        - " . $lanIf . "\n"
      . "      ipv6: " . $ipv6Str . "\n"
      . "      bypass-private-address: true\n"
      : "";

  $header = "bind-address: \"*\"\n"
          . "mixed-port: 7890\n"
          . "tproxy-port: " . $tproxyPort . "\n"
          . "redir-port: " . $redirPort . "\n"
          . "routing-mark: 666\n"
          . "geodata-loader: memconservative\n"
          . "auto-detect-interface: true\n"
          . "find-process-mode: off\n"
          . "keep-alive-idle: 15\n"
          . "keep-alive-interval: 15\n"
          . "allow-lan: true\n"
          . "mode: rule\n"
          . "log-level: silent\n"
          . "ipv6: " . $ipv6Str . "\n"
          . "external-controller: 0.0.0.0:9090\n"
          . "external-ui: ui\n"
          . $ebpfHeader;

  $yaml = preg_replace_callback("/(^dns:\s*\n(?:(?:[ \t]+.*|\s*)\n?)*)/m", function($m) use ($dnsPort, $dnsMode, $ipv6Str, $ipv6En) {
    $dnsBlock = reset($m);
    $dnsBlock = preg_replace("/^[ \t]+listen:\s*.*/m", "  listen: 0.0.0.0:" . $dnsPort, $dnsBlock);
    $dnsBlock = preg_replace("/^[ \t]+enhanced-mode:\s*.*/m", "  enhanced-mode: " . $dnsMode, $dnsBlock);
    $dnsBlock = preg_replace("/^[ \t]+(fake-ip-range|fake-ip6-range):\s*.*\r?\n?/m", "", $dnsBlock);
    $dnsBlock = preg_replace("/^[ \t]+fake-ip-filter:\s*\n(?:[ \t]+-[ \t]*.*\r?\n?)*/m", "", $dnsBlock);
    if ($dnsMode === "fake-ip") {
      $fip = "  enhanced-mode: fake-ip\n  fake-ip-range: 198.18.0.1/16\n"
           . ($ipv6En ? "  fake-ip6-range: fc00::/18\n" : "")
           . "  fake-ip-filter:\n    - \"*.lan\"\n    - \"+.pool.ntp.org\"\n    - \"+.msftconnecttest.com\"\n    - \"+.msftncsi.com\"";
      $dnsBlock = preg_replace("/^[ \t]+enhanced-mode:\s*fake-ip/m", $fip, $dnsBlock, 1);
    }
    if (preg_match("/^[ \t]+ipv6:/m", $dnsBlock)) {
      $dnsBlock = preg_replace("/^[ \t]+ipv6:\s*.*/m", "  ipv6: " . $ipv6Str, $dnsBlock);
    } else {
      $dnsBlock = preg_replace("/(^dns:\s*\n)/m", "$1  ipv6: " . $ipv6Str . "\n", $dnsBlock, 1);
    }
    return $dnsBlock;
  }, $yaml);

  $inet6Line = $ipv6En ? "  inet6-address:\n    - fdfe:dcba:9876::1/126\n" : "";
  $tunStack = $isMeow ? "lwip" : "gvisor";

  $tunBlock = "\ntun:\n"
            . "  enable: " . $tunEn . "\n"
            . "  device: tun0\n"
            . "  stack: " . $tunStack . "\n"
            . "  inet4-address:\n"
            . "    - 172.19.0.1/30\n"
            . $inet6Line
            . "  auto-route: " . $autoRouteStr . "\n"
            . "  strict-route: " . $autoRouteStr . "\n"
            . "  dns-hijack:\n"
            . "    - any:53\n"
            . "    - tcp://any:53\n";

  $yaml = preg_replace("/^\s*-\s*IP-CIDR,(?:10\.0\.0\.0\/8|172\.16\.0\.0\/12|192\.168\.0\.0\/16),DIRECT,no-resolve\r?\n/m", "", $yaml);
  $yaml = ltrim(rtrim($yaml));
  if (preg_match("/^dns:\s*\n(?:(?:[ \t]+.*|\s*)\n)*/m", $yaml)) {
    $yaml = preg_replace_callback("/(^dns:\s*\n(?:(?:[ \t]+.*|\s*)\n?)*)/m", function($m) use ($tunBlock) { return rtrim($m[1]) . "\n" . ltrim($tunBlock) . "\n"; }, $yaml, 1);
    $yaml = $header . "\n" . $yaml . "\n";
  } else {
    $yaml = $header . ltrim($tunBlock) . "\n\n" . $yaml . "\n";
  }

  $quic = $getVal("quic", "disable");
  $yaml = preg_replace("/^[ \t]*-[ \t]*AND,\(\(NETWORK,udp\),\(DST-PORT,443\)\),REJECT[ \t]*\r?\n/mi", "", $yaml);
  if ($quic === "disable") {
    $yaml = preg_replace("/^(rules:[ \t]*\r?\n)/m", "\${1}  - AND,((NETWORK,udp),(DST-PORT,443)),REJECT\n", $yaml, 1);
  }

  if (strpos($yaml, "adguard-dns.com") === false) {
    $yaml = preg_replace("/(^[ \t]*nameserver:\s*\n)(?:[ \t]*-[ \t]*[^\n]+\n)+/m", "\${1}    - \"https://1.1.1.1/dns-query"\n    - \"https://8.8.8.8/dns-query"\n", $yaml, 1);
  }
  $yaml = str_replace("ports: [80, 8080-8880]", "ports: [80]", $yaml);
  $yaml = str_replace("override-destination: true", "override-destination: false", $yaml);

  if (file_exists("/etc/xbox/mihomo/rule_providers/geosite-category-ads-all.mrs") && strpos($yaml, "rule-providers:") === false) {
    $adsProv = "\nrule-providers:\n  ads:\n    type: file\n    behavior: domain\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geosite-category-ads-all.mrs\n\nrules:";
    $yaml = preg_replace("/^rules:/m", $adsProv, $yaml, 1);
  } elseif (!preg_match("/^\s{2}ads:/m", $yaml)) {
    $adsEntry = "rule-providers:\n  ads:\n    type: file\n    behavior: domain\n    format: mrs\n    path: /etc/xbox/mihomo/rule_providers/geosite-category-ads-all.mrs\n";
    $yaml = preg_replace("/^rule-providers:\s*\n/m", $adsEntry, $yaml, 1);
  }

  if ($isMeow) {
    $srcDir = "/etc/xbox/mihomo/rule_providers";
    $dstDir = "/etc/xbox/meow/rule_providers";
    if (is_dir($srcDir)) {
      if (!is_dir($dstDir)) @mkdir($dstDir, 0755, true);
      foreach (glob($srcDir . "/*") as $f) {
        if (is_file($f)) {
          $t = $dstDir . "/" . basename($f);
          if (!file_exists($t) || filemtime($f) > filemtime($t)) @copy($f, $t);
        }
      }
    }
    $yaml = str_replace(["/etc/xbox/mihomo/rule_providers/", "/etc/xbox/meow/rule_providers/"], "./rule_providers/", $yaml);
    $yaml = str_replace(["#Proxy", "#PROXY", "stack: gvisor"], ["", "", "stack: lwip"], $yaml);
    $yaml = preg_replace("/^[ \t]*secret:.*\r?\n/m", "", $yaml);
    $yaml = preg_replace("/^external-controller-cors:\s*\n(?:(?:[ \t]+.*|\s*)\n)*/m", "", $yaml);
    $yaml = str_replace("external-ui: ui\n", "external-ui: ui\nsecret: \"123456\"\nexternal-controller-cors:\n  allow-origins:\n    - \"*\"\n  allow-private-network: true\n", $yaml);
    $yaml = preg_replace("/^[ \t]*(?:auto-detect-interface|geodata-loader|strict-route|force-dns-mapping|ipv6|fake-ip6-range|override-destination):.*\r?\n/m", "", $yaml);
  }

  $yaml = preg_replace("/^[ \t]*[a-zA-Z0-9_-]+:[ \t]*null[ \t]*\r?\n/m", "", $yaml);
  file_put_contents($mhFile, $yaml, LOCK_EX);
}

// 3. SINKRONISASI XRAY-CORE (/etc/xbox/xray/config.json)
$xrFile = "/etc/xbox/xray/" . $nameXrayCfg;
if (file_exists($xrFile)) {
  $xr = json_decode(file_get_contents($xrFile), true);
  if (is_array($xr)) {
    if (isset($xr["inbounds"]) && is_array($xr["inbounds"])) {
      foreach ($xr["inbounds"] as &$inb) {
        if (($inb["protocol"] ?? "") === "dokodemo-door") {
          $tag = $inb["tag"] ?? "";
          if ($tag === "dns-in" || (int)($inb["port"] ?? 0) === 1053) {
            $inb["port"] = $dnsPort;
          } else {
            $inb["port"] = ($net === "redirect") ? $redirPort : $tproxyPort;
            if (!isset($inb["streamSettings"]) || !is_array($inb["streamSettings"])) $inb["streamSettings"] = [];
            if (!isset($inb["streamSettings"]["sockopt"]) || !is_array($inb["streamSettings"]["sockopt"])) $inb["streamSettings"]["sockopt"] = [];
            $inb["streamSettings"]["sockopt"]["tproxy"] = ($net === "redirect") ? "redirect" : "tproxy";
          }
        }
      }
      unset($inb);
      $hasSocks = false;
      foreach ($xr["inbounds"] as $inbCheck) {
        if (($inbCheck["protocol"] ?? "") === "socks" && (int)($inbCheck["port"] ?? 0) === 7890) {
          $hasSocks = true;
          break;
        }
      }
      if (!$hasSocks) {
        $xr["inbounds"][] = [
          "tag" => "socks-in",
          "port" => 7890,
          "listen" => "127.0.0.1",
          "protocol" => "socks",
          "settings" => ["auth" => "noauth", "udp" => true]
        ];
      }
    }
    if (isset($xr["outbounds"]) && is_array($xr["outbounds"])) {
      foreach ($xr["outbounds"] as &$ob) {
        $proto = $ob["protocol"] ?? "";
        if (!in_array($proto, ["blackhole", "dns"], true)) {
          if (!isset($ob["streamSettings"]) || !is_array($ob["streamSettings"])) $ob["streamSettings"] = [];
          if (!isset($ob["streamSettings"]["sockopt"]) || !is_array($ob["streamSettings"]["sockopt"])) $ob["streamSettings"]["sockopt"] = [];
          $ob["streamSettings"]["sockopt"]["mark"] = 666;
        }
      }
      unset($ob);
    }
    file_put_contents($xrFile, json_encode($xr, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", LOCK_EX);
  }
}
'
