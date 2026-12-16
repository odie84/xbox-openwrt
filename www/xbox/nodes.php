<?php
include("auth.php");
check_session();

$curBin = 'sing-box';
$curProf = 'default';
$iniFile = '/etc/xbox/setting.ini';
if (file_exists($iniFile)) {
  $ini = file_get_contents($iniFile);
  if (preg_match('/^\s*bin_name\s*=\s*["\']?([^"\'\r\n#]+)["\']?/m', $ini, $m)) {
    $curBin = trim($m[1]);
  }
  $profKey = 'profile_' . $curBin;
  foreach (explode("\n", $ini) as $line) {
    $line = trim($line);
    if (strpos($line, $profKey . '=') === 0) {
      $val = trim(substr($line, strlen($profKey) + 1), " \t\r\n\"'");
      if ($val !== '') $curProf = $val;
    }
  }
}
$isXray = in_array($curBin, ['xray', 'xray-onering'], true);

if (isset($_GET['ajax'])) {
  header('Content-Type: application/json; charset=utf-8');
  if (!$isXray) {
    echo json_encode(['status' => 'ERROR', 'data' => 'Halaman ini khusus untuk Xray-core dan Xray Onering.']);
    exit;
  }

  $act = $_GET['ajax'];
  $cfgActive = '/etc/xbox/xray/config.json';
  $cfgProf   = "/etc/xbox/profiles/{$curBin}/{$curProf}.json";
  $targetCfg = file_exists($cfgActive) ? $cfgActive : $cfgProf;

  if (!file_exists($targetCfg)) {
    echo json_encode(['status' => 'ERROR', 'data' => 'File konfigurasi Xray tidak ditemukan.']);
    exit;
  }

  $json = json_decode(file_get_contents($targetCfg), true);
  if (!is_array($json)) {
    echo json_encode(['status' => 'ERROR', 'data' => 'Format JSON Xray tidak valid.']);
    exit;
  }

  $skipTags = ['direct', 'block', 'dns-out'];

  if ($act === 'list') {
    $nodes = [];
    $detectedBug = '';
    foreach (($json['outbounds'] ?? []) as $idx => $ob) {
      $tag = $ob['tag'] ?? '';
      $proto = strtolower($ob['protocol'] ?? '');
      if ($tag === '' || in_array($tag, $skipTags, true) || in_array($proto, ['freedom', 'blackhole', 'dns'], true)) {
        continue;
      }
      $addr = '-';
      $port = '-';
      if (!empty($ob['settings']['vnext'][0])) {
        $addr = $ob['settings']['vnext'][0]['address'] ?? '-';
        $port = $ob['settings']['vnext'][0]['port'] ?? '-';
      } elseif (!empty($ob['settings']['servers'][0])) {
        $addr = $ob['settings']['servers'][0]['address'] ?? '-';
        $port = $ob['settings']['servers'][0]['port'] ?? '-';
      }
      $sni = $ob['streamSettings']['tlsSettings']['serverName']
          ?? $ob['streamSettings']['realitySettings']['serverName']
          ?? '-';
      $net = $ob['streamSettings']['network'] ?? 'tcp';

      if ($detectedBug === '' && strpos($sni, 'onering:') === 0) {
        $parts = explode(':', $sni);
        if (!empty($parts[2])) $detectedBug = $parts[2];
      }

      $nodes[] = [
        'index'    => $idx,
        'tag'      => $tag,
        'protocol' => strtoupper($proto),
        'address'  => $addr,
        'port'     => $port,
        'network'  => strtoupper($net),
        'sni'      => $sni,
      ];
    }

    $policyGroups = array();
    $foundKeys = array();
    $rulesList = isset($json['routing']['rules']) && is_array($json['routing']['rules']) ? $json['routing']['rules'] : array();

    foreach ($rulesList as $rule) {
      $rNet = isset($rule['network']) ? $rule['network'] : '';
      $rOut = isset($rule['outboundTag']) ? $rule['outboundTag'] : '';
      $rBal = isset($rule['balancerTag']) ? $rule['balancerTag'] : '';
      $rDom = isset($rule['domain']) && is_array($rule['domain']) ? $rule['domain'] : array();
      $rIp  = isset($rule['ip']) && is_array($rule['ip']) ? $rule['ip'] : array();
      $rInb = isset($rule['inboundTag']) && is_array($rule['inboundTag']) ? $rule['inboundTag'] : array();

      if (in_array($rOut, array('block', 'dns-out'), true)) continue;
      if (in_array('geoip:private', $rIp, true) || in_array('223.5.5.5', $rIp, true)) continue;
      if (in_array('dns-internal', $rInb, true)) continue;

      $val = ($rOut !== '') ? $rOut : (($rBal !== '') ? 'balancer' : 'balancer');

      if (in_array('geosite:google', $rDom, true) || in_array('geosite:youtube', $rDom, true) || in_array('geosite:openai', $rDom, true)) {
        if (!isset($foundKeys['google'])) {
          $foundKeys['google'] = true;
          $policyGroups[] = array('key' => 'google', 'label' => 'Google / AI', 'icon' => 'fa-youtube-play', 'value' => $val, 'allowDirect' => false);
        }
      } elseif (in_array('geosite:category-games', $rDom, true)) {
        if (!isset($foundKeys['games'])) {
          $foundKeys['games'] = true;
          $policyGroups[] = array('key' => 'games', 'label' => 'Games', 'icon' => 'fa-gamepad', 'value' => $val, 'allowDirect' => true);
        }
      } elseif (in_array('geoip:id', $rIp, true) || in_array('domain:id', $rDom, true)) {
        if (!isset($foundKeys['region'])) {
          $foundKeys['region'] = true;
          $policyGroups[] = array('key' => 'region', 'label' => 'Region (ID)', 'icon' => 'fa-flag', 'value' => $val, 'allowDirect' => true);
        }
      } elseif (in_array('geosite:geolocation-cn', $rDom, true)) {
        if (!isset($foundKeys['direct'])) {
          $foundKeys['direct'] = true;
          $policyGroups[] = array('key' => 'direct', 'label' => 'Direct / CN', 'icon' => 'fa-share', 'value' => $val, 'allowDirect' => true);
        }
      } elseif (empty($rDom) && empty($rIp) && empty($rInb) && ($rNet === '' || $rNet === 'tcp,udp')) {
        if (!isset($foundKeys['main'])) {
          $foundKeys['main'] = true;
          array_unshift($policyGroups, array('key' => 'main', 'label' => 'Proxy (Utama)', 'icon' => 'fa-globe', 'value' => $val, 'allowDirect' => false));
        }
      }
    }

    if (!isset($foundKeys['main'])) {
      array_unshift($policyGroups, array('key' => 'main', 'label' => 'Proxy (Utama)', 'icon' => 'fa-globe', 'value' => 'balancer', 'allowDirect' => false));
    }

    $groupsMap = array();
    foreach ($policyGroups as $pg) {
      $groupsMap[$pg['key']] = $pg['value'];
    }

    echo json_encode(array(
      'status'       => 'OK',
      'core'         => $curBin,
      'profile'      => $curProf,
      'groups'       => $groupsMap,
      'policyGroups' => $policyGroups,
      'detectedBug'  => $detectedBug,
      'nodes'        => $nodes,
    ));
    exit;
  }

  if ($act === 'select' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode(file_get_contents('php://input'), true);
    if (!is_array($in)) $in = array();
    $selTag = trim(isset($in['tag']) ? $in['tag'] : '');
    $group  = isset($in['group']) ? $in['group'] : 'all';

    if (isset($json['routing']['rules']) && is_array($json['routing']['rules'])) {
      $hasGoogle = false;
      $hasRegion = false;

      foreach ($json['routing']['rules'] as &$rule) {
        $curOut = isset($rule['outboundTag']) ? $rule['outboundTag'] : '';
        $rDom   = isset($rule['domain']) && is_array($rule['domain']) ? $rule['domain'] : array();
        $rIp    = isset($rule['ip']) && is_array($rule['ip']) ? $rule['ip'] : array();
        $rInb   = isset($rule['inboundTag']) && is_array($rule['inboundTag']) ? $rule['inboundTag'] : array();
        $rNet   = isset($rule['network']) ? $rule['network'] : '';

        $isGoogleRule = in_array('geosite:google', $rDom, true) || in_array('geosite:youtube', $rDom, true);
        $isRegionRule = in_array('geoip:id', $rIp, true) || in_array('domain:id', $rDom, true);
        $isGamesRule  = in_array('geosite:category-games', $rDom, true);
        $isDirectRule = in_array('geosite:geolocation-cn', $rDom, true);
        $isMainRule   = ($rNet === 'tcp,udp') || (in_array('dns-internal', $rInb, true) && empty($rIp)) || (empty($rDom) && empty($rIp) && empty($rInb) && !in_array($curOut, array('direct', 'block', 'dns-out'), true));

        if ($isGoogleRule) $hasGoogle = true;
        if ($isRegionRule) $hasRegion = true;

        if (in_array($curOut, array('direct', 'block', 'dns-out'), true) && !$isRegionRule && !$isGamesRule && !$isDirectRule) {
          continue;
        }

        $applyHere = false;
        if ($group === 'all' || $group === 'balancer') {
          $applyHere = true;
        } elseif ($group === 'main' && $isMainRule) {
          $applyHere = true;
        } elseif ($group === 'google' && $isGoogleRule) {
          $applyHere = true;
        } elseif ($group === 'region' && $isRegionRule) {
          $applyHere = true;
        } elseif ($group === 'games' && $isGamesRule) {
          $applyHere = true;
        } elseif ($group === 'direct' && $isDirectRule) {
          $applyHere = true;
        }

        if ($applyHere) {
          if ($group === 'balancer' || $selTag === 'balancer') {
            unset($rule['outboundTag']);
            $rule['balancerTag'] = 'proxy-balancer';
          } elseif ($selTag === 'direct' && in_array($group, array('region', 'games', 'direct'), true)) {
            unset($rule['balancerTag']);
            $rule['outboundTag'] = 'direct';
          } else {
            unset($rule['balancerTag']);
            $rule['outboundTag'] = $selTag;
          }
        }
      }
      unset($rule);

      // Sisipkan rule Google atau Region tepat sebelum rule terakhir jika profil memakai mode 'full' (belum punya rule grup)
      if ($group === 'google' && !$hasGoogle && $selTag !== '' && $selTag !== 'balancer') {
        $lastRule = array_pop($json['routing']['rules']);
        $json['routing']['rules'][] = array(
          'type' => 'field',
          'domain' => array('geosite:google', 'geosite:youtube', 'geosite:openai'),
          'outboundTag' => $selTag
        );
        if ($lastRule) $json['routing']['rules'][] = $lastRule;
      }
      if ($group === 'region' && !$hasRegion && $selTag !== '' && $selTag !== 'balancer') {
        $lastRule = array_pop($json['routing']['rules']);
        $json['routing']['rules'][] = array(
          'type' => 'field',
          'domain' => array('domain:id', 'domain:co.id', 'domain:go.id', 'domain:ac.id', 'domain:web.id', 'domain:my.id'),
          'outboundTag' => $selTag
        );
        $json['routing']['rules'][] = array(
          'type' => 'field',
          'ip' => array('geoip:id'),
          'outboundTag' => $selTag
        );
        if ($lastRule) $json['routing']['rules'][] = $lastRule;
      }
    }

    if (($group === 'all' || $group === 'main') && $selTag !== '' && $selTag !== 'balancer' && !empty($json['outbounds'])) {
      $picked = array();
      $others = array();
      foreach ($json['outbounds'] as $ob) {
        if ((isset($ob['tag']) ? $ob['tag'] : '') === $selTag) {
          $picked[] = $ob;
        } else {
          $others[] = $ob;
        }
      }
      if (!empty($picked)) {
        $json['outbounds'] = array_merge($picked, $others);
      }
    }

    $encoded = json_encode($json, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
    file_put_contents($cfgActive, $encoded, LOCK_EX);
    if (file_exists($cfgProf)) {
      file_put_contents($cfgProf, $encoded, LOCK_EX);
    }
    $altProf = "/etc/xbox/profiles/xray/{$curProf}.json";
    if ($altProf !== $cfgProf && file_exists($altProf)) {
      file_put_contents($altProf, $encoded, LOCK_EX);
    }

    if (trim(shell_exec('pidof ' . escapeshellarg($curBin) . ' 2>/dev/null') ?? '') !== '') {
      shell_exec('PATH=/etc/xbox/bin:/usr/sbin:/sbin:/usr/bin:/bin /etc/xbox/scripts/service renew </dev/null >/dev/null 2>&1 &');
    }

    echo json_encode(array('status' => 'OK', 'data' => 'Node ' . $selTag . ' disimpan!'));
    exit;
  }

  if ($act === 'update_bug' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode(file_get_contents('php://input'), true) ?: [];
    $newBug = preg_replace('/^https?:\/\//i', '', trim($in['bug'] ?? ''));
    $newBug = preg_replace('/\/.*$/', '', $newBug);
    if ($newBug === '') {
      echo json_encode(['status' => 'ERROR', 'data' => 'Domain bug tidak boleh kosong.']);
      exit;
    }

    $updatedCount = 0;
    if (!empty($json['outbounds'])) {
      foreach ($json['outbounds'] as &$ob) {
        $proto = strtolower($ob['protocol'] ?? '');
        if (!in_array($proto, ['vless', 'vmess', 'trojan', 'shadowsocks'], true)) continue;

        if (!empty($ob['settings']['vnext'][0]['address'])) {
          $ob['settings']['vnext'][0]['address'] = $newBug;
        } elseif (!empty($ob['settings']['servers'][0]['address'])) {
          $ob['settings']['servers'][0]['address'] = $newBug;
        }

        if (!empty($ob['streamSettings']['tlsSettings']['serverName'])) {
          $curSni = $ob['streamSettings']['tlsSettings']['serverName'];
          if (strpos($curSni, 'onering:') === 0) {
            $parts = explode(':', $curSni);
            $origHost = $parts[1] ?? ($ob['streamSettings']['wsSettings']['host'] ?? '');
            if ($origHost !== '') {
              $ob['streamSettings']['tlsSettings']['serverName'] = "onering:{$origHost}:{$newBug}";
            }
          } else {
            $ob['streamSettings']['tlsSettings']['serverName'] = $newBug;
          }
        }
        $updatedCount++;
      }
      unset($ob);
    }

    $encoded = json_encode($json, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n";
    file_put_contents($cfgActive, $encoded, LOCK_EX);
    if (file_exists($cfgProf)) {
      file_put_contents($cfgProf, $encoded, LOCK_EX);
    }
    $altProf = "/etc/xbox/profiles/xray/{$curProf}.json";
    if ($altProf !== $cfgProf && file_exists($altProf)) {
      file_put_contents($altProf, $encoded, LOCK_EX);
    }

    if (trim(shell_exec('pidof ' . escapeshellarg($curBin) . ' 2>/dev/null') ?? '') !== '') {
      shell_exec('PATH=/etc/xbox/bin:/usr/sbin:/sbin:/usr/bin:/bin /etc/xbox/scripts/service renew </dev/null >/dev/null 2>&1 &');
    }

    echo json_encode(['status' => 'OK', 'data' => "Bug diperbarui ke $newBug ($updatedCount node)"]);
    exit;
  }

  if ($act === 'ping' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = json_decode(file_get_contents('php://input'), true) ?: [];
    $tag = trim($in['tag'] ?? '');
    $targetOb = null;
    foreach (($json['outbounds'] ?? []) as $ob) {
      if (($ob['tag'] ?? '') === $tag) {
        $targetOb = $ob;
        break;
      }
    }
    if (!$targetOb) {
      echo json_encode(['status' => 'ERROR', 'ms' => 0]);
      exit;
    }

    if (!isset($targetOb['streamSettings']) || !is_array($targetOb['streamSettings'])) {
      $targetOb['streamSettings'] = [];
    }
    $targetOb['streamSettings']['sockopt'] = ['mark' => 666];

    $tmpPort = rand(38000, 48000);
    $uid = uniqid('xr_ping_');
    $tmpCfg = "/tmp/{$uid}.json";
    $miniCfg = [
      'log' => ['loglevel' => 'none'],
      'inbounds' => [[
        'port' => $tmpPort,
        'listen' => '127.0.0.1',
        'protocol' => 'socks',
        'settings' => ['auth' => 'noauth'],
      ]],
      'outbounds' => [$targetOb],
    ];
    file_put_contents($tmpCfg, json_encode($miniCfg));

    $binPath = "/etc/xbox/bin/{$curBin}";
$cmd = "XRAY_LOCATION_ASSET=/etc/xbox/xray {$binPath} run -c " . escapeshellarg($tmpCfg) . " >/dev/null 2>&1 & echo $!";
$pid = trim(shell_exec($cmd) ?? '');
usleep(850000);
$testUrl = 'http://' . 'gstatic.com';
$out = trim(shell_exec("/usr/bin/curl -4 -s -o /dev/null --no-keepalive -w '%{http_code}:%{time_connect}:%{time_starttransfer}' --connect-timeout 3.0 --max-time 5.0 -x socks5h://127.0.0.1:{$tmpPort} " . escapeshellarg($testUrl) . " 2>/dev/null") ?? '');
exec("pkill -9 -f " . escapeshellarg($tmpCfg) . " >/dev/null 2>&1");
if ($pid !== '') {
exec("kill -9 " . intval($pid) . " >/dev/null 2>&1");
}
@unlink($tmpCfg);
$parts = explode(':', $out);
$code = intval($parts[0] ?? 0);
$tConn = floatval($parts[1] ?? 0);
$tTtfb = floatval($parts[2] ?? 0);
$rawMs = ($tTtfb > $tConn && $tConn > 0) ? ($tTtfb - $tConn) : $tTtfb;
$ms = max(1, round($rawMs * 1000));
$ok = in_array($code, [200, 204, 301, 302], true);
echo json_encode([
'status' => $ok ? 'OK' : 'TIMEOUT',
'ms'     => $ok ? $ms : 0,
]);
exit;
}
}
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "Xray Nodes";
  include("head.php");
  ?>
</head>

<body>
  <div id="nodesApp">
    <?php include('navbar.php'); ?>
    <div class="container py-3">
      <div class="row">
        <div class="col-lg-10 col-md-12 mx-auto mt-2">
          <?php if (!$isXray): ?>
            <div class="card text-center">
              <div class="card-body p-4 p-md-5">
                <i class="fa fa-info-circle text-info mb-3" style="font-size: 2.5rem;"></i>
                <h5 class="fw-bold">Halaman Khusus Xray-core &amp; Xray Onering</h5>
                <p class="text-muted small mb-3">
                  Saat ini Anda sedang menggunakan inti <strong><?php echo htmlspecialchars($curBin); ?></strong>. Silakan gunakan menu <strong>Yacd</strong> atau beralih ke inti <strong>Xray</strong> / <strong>Xray Onering</strong> di halaman Home.
                </p>
                <a href="index.php" class="btn btn-primary btn-sm px-3">Kembali ke Home</a>
              </div>
            </div>
          <?php else: ?>
            <!-- Card Kontrol Grup Routing & Quick Bug Switcher -->
            <div class="card mb-3">
              <div class="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div>
                  <h5 class="mb-0 fw-bold">
                    <i class="fa fa-sitemap text-primary me-1"></i>
                    <?php echo ($curBin === 'xray-onering') ? 'Xray Onering' : 'Xray-core'; ?> Policy &amp; Bug Control
                  </h5>
                  <small class="text-muted">Profil aktif: <strong>{{ profile }}.json</strong></small>
                </div>
                <div class="d-flex gap-1 align-items-center flex-nowrap ms-auto">
                  <button type="button" class="btn btn-sm btn-outline-info fw-semibold" @click="pingAllNodes" :disabled="isPingingAll || nodes.length === 0">
                    <i class="fa fa-bolt me-1"></i>{{ isPingingAll ? 'Testing...' : 'Ping' }}
                  </button>
                  <button type="button" class="btn btn-sm btn-success fw-semibold" v-if="fastestNodeTag" @click="selectNode(fastestNodeTag, 'all')" :disabled="isSwitching">
                    <i class="fa fa-trophy me-1"></i>Tercepat ({{ pings[fastestNodeTag] }}ms)
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-primary fw-semibold" v-if="nodes.length > 1" @click="selectNode('balancer', 'balancer')" :disabled="isSwitching">
                    <i class="fa fa-random me-1"></i>Auto-Balance
                  </button>
                </div>
              </div>
              <div class="card-body">
                <div class="row g-2 align-items-end">
                  <div v-for="pg in policyGroups" :key="pg.key" :class="policyGroups.length <= 2 ? 'col-md-6 col-sm-6' : (policyGroups.length === 3 ? 'col-md-4 col-sm-6' : 'col-lg-3 col-md-4 col-sm-6')">
                    <label class="form-label small text-muted mb-1"><i class="fa me-1" :class="pg.icon"></i>{{ pg.label }}</label>
                    <select class="form-select form-select-sm" v-model="groups[pg.key]" @change="selectNode(groups[pg.key], pg.key)" :disabled="isSwitching">
                      <option value="balancer" v-if="nodes.length > 1">Auto (Balance)</option>
                      <option value="direct" v-if="pg.allowDirect">Direct</option>
                      <option v-for="n in nodes" :key="pg.key + '-' + n.tag" :value="n.tag">{{ n.tag }}</option>
                    </select>
                  </div>
                </div>
                <?php if ($curBin === 'xray-onering'): ?>
                <hr class="my-3">
                <div class="row g-2 align-items-end">
                  <div class="col-md-8 col-sm-8">
                    <label class="form-label small text-muted mb-1"><i class="fa fa-bug text-warning me-1"></i>Quick Bug / Onering Switcher (Terapkan ke Semua Node)</label>
                    <input type="text" class="form-control form-control-sm" v-model="bugInput" placeholder="Contoh: support.zoom.us">
                  </div>
                  <div class="col-md-4 col-sm-4">
                    <button type="button" class="btn btn-sm btn-warning w-100 fw-semibold" @click="applyQuickBug" :disabled="isUpdatingBug || !bugInput.trim()">
                      <i class="fa fa-refresh me-1"></i>{{ isUpdatingBug ? 'Menyimpan...' : 'Ganti Bug CDN' }}
                    </button>
                  </div>
                </div>
                <?php endif; ?>
              </div>
            </div>

            <!-- Card Tabel Daftar Node -->
            <div class="card">
              <div class="card-header d-flex justify-content-between align-items-center">
                <h6 class="mb-0 fw-bold"><i class="fa fa-server text-primary me-1"></i>Daftar Outbound Nodes ({{ nodes.length }})</h6>
                <a href="log.php" class="btn btn-sm btn-outline-secondary"><i class="fa fa-terminal me-1"></i>Buka Log</a>
              </div>
              <div class="card-body p-0">
                <div class="table-responsive">
                  <table class="table table-hover align-middle mb-0 small">
                    <thead>
                      <tr>
                        <th class="ps-3">Node Tag</th>
                        <th>Protokol</th>
                        <th>Server / Bug</th>
                        <th>SNI / Onering</th>
                        <th class="text-center">Latency</th>
                        <th class="text-end pe-3">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-if="loading">
                        <td colspan="6" class="text-center py-4 text-muted">Memuat daftar node...</td>
                      </tr>
                      <tr v-else-if="nodes.length === 0">
                        <td colspan="6" class="text-center py-4 text-muted">Tidak ditemukan outbound proxy pada profil ini.</td>
                      </tr>
                      <tr v-for="n in nodes" :key="n.tag" :class="{ 'table-active': groups.main === n.tag }">
                        <td class="ps-3 fw-semibold">
                          <i class="fa fa-check-circle text-success me-1" v-if="groups.main === n.tag"></i>
                          {{ n.tag }}
                        </td>
                        <td><span class="badge bg-secondary">{{ n.protocol }} ({{ n.network }})</span></td>
                        <td class="text-monospace">{{ n.address }}:{{ n.port }}</td>
                        <td class="text-monospace text-truncate" style="max-width: 220px;" :title="n.sni">{{ n.sni }}</td>
                        <td class="text-center">
                          <span v-if="pings[n.tag] === 'testing'" class="text-muted">...</span>
                          <span v-else-if="pings[n.tag] === 'timeout'" class="badge bg-danger">Timeout</span>
                          <span v-else-if="typeof pings[n.tag] === 'number'" class="badge" :class="pings[n.tag] < 180 ? 'bg-success' : (pings[n.tag] < 400 ? 'bg-warning text-dark' : 'bg-danger')">
                            {{ pings[n.tag] }} ms
                          </span>
                          <span v-else class="text-muted">-</span>
                        </td>
                        <td class="text-end pe-3"><div class="d-inline-flex align-items-center gap-1 flex-nowrap">
                          <button type="button" class="btn btn-sm btn-outline-secondary me-1" @click="pingSingle(n.tag)" :disabled="pings[n.tag] === 'testing'" title="Tes Latensi">
                            <i class="fa fa-tachometer"></i>
                          </button>
                          <button type="button" class="btn btn-sm fw-semibold" :class="groups.main === n.tag ? 'btn-success' : 'btn-outline-primary'" @click="selectNode(n.tag, 'all')" :disabled="isSwitching">
                            {{ groups.main === n.tag ? 'Aktif' : 'Pakai' }}
                          </button></div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          <?php endif; ?>
        </div>
      </div>
      <?php include('footer.php'); ?>
    </div>
  </div>
  <?php include("javascript.php"); ?>
  <script>
    const { createApp } = Vue;
    createApp({
      data() {
        return {
          loading: true,
          profile: 'default',
          groups: { main: 'balancer' },
          policyGroups: new Array(),
          bugInput: '',
          nodes: [],
          pings: {},
          isPingingAll: false,
isSwitching: false,
isUpdatingBug: false,
};
},
computed: {
fastestNodeTag() {
let bestTag = '';
let bestMs = Infinity;
for (const n of this.nodes) {
const p = this.pings[n.tag];
if (typeof p === 'number' && p > 0 && p < bestMs) {
bestMs = p;
bestTag = n.tag;
}
}
return bestTag;
}
},
methods: {
toast(msg, icon = 'success') {
if (typeof Swal !== 'undefined') {
Swal.fire({ toast: true, position: 'top-end', icon, title: msg, showConfirmButton: false, timer: 2000 });
}
},
async fetchNodes() {
this.loading = true;
try {
const res = await axios.get('nodes.php?ajax=list');
if (res.data && res.data.status === 'OK') {
this.profile = res.data.profile;
this.groups = res.data.groups || { main: 'balancer' };
              this.policyGroups = res.data.policyGroups || new Array();
if (res.data.detectedBug && !this.bugInput) {
this.bugInput = res.data.detectedBug;
}
this.nodes = res.data.nodes || [];
}
} catch (e) {}
this.loading = false;
},
async pingSingle(tag) {
this.pings[tag] = 'testing';
try {
const res = await axios.post('nodes.php?ajax=ping', { tag });
this.pings[tag] = (res.data && res.data.status === 'OK') ? res.data.ms : 'timeout';
} catch (e) {
this.pings[tag] = 'timeout';
}
},
async pingAllNodes() {
this.isPingingAll = true;
for (const n of this.nodes) {
await this.pingSingle(n.tag);
}
this.isPingingAll = false;
},
async selectNode(tag, group) {
this.isSwitching = true;
try {
const res = await axios.post('nodes.php?ajax=select', { tag, group });
if (res.data && res.data.status === 'OK') {
if (group === 'all') {
this.groups = { main: tag, google: tag, region: tag };
} else if (group === 'balancer') {
this.groups = { main: 'balancer', google: 'balancer', region: 'balancer' };
}
this.toast(res.data.data);
}
} catch (e) {}
this.isSwitching = false;
},
async applyQuickBug() {
if (!this.bugInput.trim()) return;
this.isUpdatingBug = true;
try {
const res = await axios.post('nodes.php?ajax=update_bug', { bug: this.bugInput.trim() });
if (res.data && res.data.status === 'OK') {
this.toast(res.data.data);
await this.fetchNodes();
} else {
this.toast((res.data && res.data.data) || 'Gagal mengganti bug', 'error');
}
} catch (e) {}
this.isUpdatingBug = false;
}
},
mounted() {
this.fetchNodes();
}
}).mount('#nodesApp');
  </script>
</body>

</html>
