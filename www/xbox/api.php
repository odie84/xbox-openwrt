<?php
date_default_timezone_set('Asia/Jakarta');
if (file_exists("/tmp/xbox.log") && @filesize("/tmp/xbox.log") > 153600) {
  $_xl = @file("/tmp/xbox.log", FILE_IGNORE_NEW_LINES);
  if (is_array($_xl) && count($_xl) > 250) {
    @file_put_contents("/tmp/xbox.log", implode("\n", array_slice($_xl, -250)) . "\n", LOCK_EX);
  }
}
error_reporting(0);
header('Content-Type: application/json; charset=utf-8');

function json_out($data, $status = 'OK')
{
  echo json_encode(['status' => $status, 'data' => $data], JSON_INVALID_UTF8_IGNORE);
  exit;
}

include_once('auth.php');
if (empty($_SESSION['xbox_logged_in']) && ($_SERVER['REMOTE_ADDR'] ?? '') !== '127.0.0.1' && ($_SERVER['REMOTE_ADDR'] ?? '') !== '::1') {
  http_response_code(401);
  json_out('Unauthorized', 'ERROR');
}

$raw_body = file_get_contents('php://input');
$json_in  = json_decode($raw_body, true);
$input    = array_merge($_GET, $_POST, is_array($json_in) ? $json_in : []);
if (isset($input['data']) && is_string($input['data'])) {
  $dec = json_decode($input['data'], true);
  if (is_array($dec)) $input['data'] = $dec;
}
$action = $input['action'] ?? '';

$box_dir      = '/etc/xbox';
$settings     = "$box_dir/setting.ini";
$log_file     = "$box_dir/run/runs.log";
$profiles_dir = "$box_dir/profiles";
@mkdir("$box_dir/run/state", 0755, true);
$time_file    = "$box_dir/run/state/connected.time";
$offset_file  = "$box_dir/run/state/traffic.offset";
$sys_path     = '/etc/xbox/bin:/usr/sbin:/sbin:/usr/bin:/bin';

function get_setting($key, $file)
{
  if (!file_exists($file)) return '';
  $lines = file($file, FILE_IGNORE_NEW_LINES);
  $res = '';
  foreach ($lines as $line) {
    if (preg_match('/^\s*' . preg_quote($key, '/') . '\s*=\s*(.*)$/', $line, $m)) {
      $val = preg_replace('/\s+#.*$/', '', $m[1]);
      $res = trim($val, " \t\n\r\0\x0B\"'");
    }
  }
  return $res;
}

function set_setting($key, $val, $file)
{
  if (!file_exists($file)) return;
  $clean_val = str_replace(["\r", "\n", '"', '$', '`'], '', (string)$val);
  $lines = file($file, FILE_IGNORE_NEW_LINES);
  $found = false;
  foreach ($lines as &$line) {
    if (preg_match('/^\s*' . preg_quote($key, '/') . '\s*=/', $line)) {
      $line = $key . '="' . $clean_val . '"';
      $found = true;
      break;
    }
  }
  unset($line);
  if (!$found) {
    array_splice($lines, 4, 0, $key . '="' . $clean_val . '"');
  }
  file_put_contents($file, implode("\n", $lines) . "\n", LOCK_EX);
}

function get_raw_traffic()
{
  $wan_if = trim(shell_exec("ip -4 route show default | awk '{print $5; exit}'") ?? '');
  if (empty($wan_if) || !is_dir("/sys/class/net/$wan_if")) $wan_if = 'br-lan';
  if ($wan_if === 'br-lan') {
    $rx = floatval(trim(@file_get_contents('/sys/class/net/br-lan/statistics/tx_bytes') ?: 0));
    $tx = floatval(trim(@file_get_contents('/sys/class/net/br-lan/statistics/rx_bytes') ?: 0));
  } else {
    $rx = floatval(trim(@file_get_contents("/sys/class/net/$wan_if/statistics/rx_bytes") ?: 0));
    $tx = floatval(trim(@file_get_contents("/sys/class/net/$wan_if/statistics/tx_bytes") ?: 0));
  }
  return ['tx' => $tx, 'rx' => $rx];
}

function read_last_lines($file, $count = 60)
{
  if (!file_exists($file) || !is_readable($file)) return '';
  $lines = @file($file, FILE_IGNORE_NEW_LINES);
  if (!is_array($lines)) return '';
  $slice = array_slice($lines, -$count);
  return preg_replace('/\x1b\[[0-9;]*m/', '', implode("\n", $slice));
}

function is_socks_ready()
{
  $fp = @fsockopen('127.0.0.1', 7890, $errno, $errstr, 0.1);
  if ($fp) {
    fclose($fp);
    return true;
  }
  return false;
}

$modes_map = [
  0 => ['bin' => 'sing-box',         'ext' => 'json', 'dir' => 'sing-box', 'file' => 'config.json'],
  1 => ['bin' => 'sing-box-ebpf',    'ext' => 'json', 'dir' => 'sing-box', 'file' => 'config.json'],
  2 => ['bin' => 'sing-box-onering', 'ext' => 'json', 'dir' => 'sing-box', 'file' => 'config.json'],
  3 => ['bin' => 'mihomo',           'ext' => 'yaml', 'dir' => 'mihomo',   'file' => 'config.yaml'],
  4 => ['bin' => 'mihomo-ebpf',      'ext' => 'yaml', 'dir' => 'mihomo',   'file' => 'config.yaml'],
  5 => ['bin' => 'mihomo-onering',   'ext' => 'yaml', 'dir' => 'mihomo',   'file' => 'config.yaml'],
  6 => ['bin' => 'xray',             'ext' => 'json', 'dir' => 'xray',     'file' => 'config.json'],
  7 => ['bin' => 'xray-ebpf',        'ext' => 'json', 'dir' => 'xray',     'file' => 'config.json'],
  8 => ['bin' => 'xray-onering',     'ext' => 'json', 'dir' => 'xray',     'file' => 'config.json'],
  9 => ['bin' => 'meow',             'ext' => 'yaml', 'dir' => 'meow',     'file' => 'config.yaml'],
];

$cur_bin = get_setting('bin_name', $settings) ?: 'sing-box';
$cur_mode_idx = 0;
foreach ($modes_map as $idx => $info) {
  if ($info['bin'] === $cur_bin) {
    $cur_mode_idx = $idx;
    break;
  }
}

$ghCurlOpt = is_socks_ready() ? ' -x http://127.0.0.1:7890 ' : ' ';

switch ($action) {
  case 'get_system_config':
    $autostart = !empty(glob('/etc/rc.d/S*xbox'));
    $quic_dis  = (get_setting('quic', $settings) === 'disable');
    $ipv6_en   = (get_setting('ipv6', $settings) === 'true');
    $mdns_en   = (get_setting('mihomo_dns_forward', $settings) !== 'disable');
    $doh_blk   = (get_setting('block_doh', $settings) === 'true');
    $net_mode  = get_setting('network_mode', $settings) ?: 'tproxy';
    $dns_mode  = (get_setting('mihomo_enhanced_mode', $settings) === 'fake-ip') ? 'fake-ip' : 'redir-host';
    $prof_data = [];
    foreach ($modes_map as $m) {
      $p_name = get_setting('profile_' . $m['bin'], $settings);
      $dir = "$profiles_dir/{$m['bin']}";
      $act_f = "$box_dir/{$m['dir']}/{$m['file']}";
      if (empty($p_name) && file_exists($act_f) && filesize($act_f) > 10) {
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        if (!file_exists("$dir/default.{$m['ext']}")) copy($act_f, "$dir/default.{$m['ext']}");
        $p_name = 'default';
        set_setting('profile_' . $m['bin'], 'default', $settings);
      }
      $prof_data[$m['bin']] = $p_name;
    }
    json_out([
      'network_mode' => $net_mode,
      'dns_mode' => $dns_mode,
      'ipv6' => $ipv6_en,
      'tunnel' => [
        'mode' => $cur_mode_idx,
        'network_mode' => $net_mode,
        'dns_mode' => $dns_mode,
        'autostart' => $autostart,
        'disable_quic' => $quic_dis,
        'ipv6' => $ipv6_en,
        'mihomo_dns_forward' => $mdns_en,
        'block_doh' => $doh_blk,
        'dns_resolver' => false,
        'profile' => $prof_data
      ],
      'system' => ['memory_cleaner' => false]
    ]);
    break;

  case 'save_system_settings':
    $d = is_array($input['data'] ?? null) ? $input['data'] : [];
    $info = $modes_map[intval($d['mode'] ?? 0)] ?? $modes_map[0];
    $allowed_nm = ['tproxy', 'tun', 'tun-auto', 'enhance', 'mixed', 'redirect', 'ebpf'];
    $nm = in_array($d['network_mode'] ?? '', $allowed_nm, true) ? $d['network_mode'] : 'tproxy';

    set_setting('bin_name', $info['bin'], $settings);
    set_setting('network_mode', $nm, $settings);
    set_setting('quic', !empty($d['disable_quic']) ? 'disable' : 'enable', $settings);
    set_setting('ipv6', !empty($d['ipv6']) ? 'true' : 'false', $settings);
    set_setting('mihomo_dns_forward', !empty($d['mihomo_dns_forward']) ? 'enable' : 'disable', $settings);
    set_setting('block_doh', !empty($d['block_doh']) ? 'true' : 'false', $settings);
    if (!empty($d['dns_mode']) && in_array($d['dns_mode'], ['redir-host', 'fake-ip'], true)) {
      set_setting('mihomo_enhanced_mode', $d['dns_mode'], $settings);
    }

    $syncScript = '/etc/xbox/scripts/sync_config.sh';
    if (file_exists($syncScript)) {
      @exec("PATH={$sys_path} " . escapeshellcmd($syncScript) . ' </dev/null >/dev/null 2>&1');
    }

    if (trim(shell_exec("nft list tables 2>/dev/null | grep 'x-box'") ?? '') !== '') {
      shell_exec("PATH={$sys_path} /etc/xbox/scripts/service renew </dev/null >/dev/null 2>&1 &");
    }
    json_out('Saved');
    break;
  case 'get_profiles':
    $info = $modes_map[intval($input['mode'] ?? $cur_mode_idx)] ?? $modes_map[0];
    $dir = "$profiles_dir/{$info['bin']}";
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $files = glob("$dir/*.{$info['ext']}");
    $act_f = "$box_dir/{$info['dir']}/{$info['file']}";
    if (empty($files) && file_exists($act_f) && filesize($act_f) > 10) {
      copy($act_f, "$dir/default.{$info['ext']}");
      set_setting('profile_' . $info['bin'], 'default', $settings);
      $files = glob("$dir/*.{$info['ext']}");
    }
    json_out(array_values(array_map(function ($f) use ($info) {
      return basename($f, ".{$info['ext']}");
    }, $files ?: [])));
    break;

  case 'get_raw_config':
    $info = $modes_map[intval($input['mode'] ?? $cur_mode_idx)] ?? $modes_map[0];
    $prof = basename($input['profile'] ?? '');
    $target = (!empty($prof) && file_exists("$profiles_dir/{$info['bin']}/$prof.{$info['ext']}"))
      ? "$profiles_dir/{$info['bin']}/$prof.{$info['ext']}" : "$box_dir/{$info['dir']}/{$info['file']}";
    json_out(file_exists($target) ? file_get_contents($target) : '');
    break;

  case 'save_raw_config':
    $pName = trim($input['profile'] ?? '');
    if ($pName === '__setting_ini__' || $pName === 'setting.ini') {
      file_put_contents($settings, $input['content'] ?? '', LOCK_EX);
      json_out('setting.ini');
    }
    if ($pName === '__active_default__') {
      $mIdx = intval($input['mode'] ?? 0);
      $corePaths = [
        0 => "$box_dir/sing-box/config.json",
        1 => "$box_dir/sing-box/config.json",
        2 => "$box_dir/sing-box/config.json",
        3 => "$box_dir/mihomo/config.yaml",
        4 => "$box_dir/mihomo/config.yaml",
        5 => "$box_dir/mihomo/config.yaml",
        6 => "$box_dir/xray/config.json",
        7 => "$box_dir/xray/config.json",
        8 => "$box_dir/xray/config.json",
        9 => "$box_dir/meow/config.yaml",
      ];
      $dst = $corePaths[$mIdx] ?? "$box_dir/sing-box/config.json";
      @mkdir(dirname($dst), 0755, true);
      file_put_contents($dst, $input['content'] ?? '', LOCK_EX);
      if (file_exists('/etc/xbox/scripts/sync_config.sh')) {
        @exec("PATH={$sys_path} /etc/xbox/scripts/sync_config.sh </dev/null >/dev/null 2>&1");
      }
      json_out('Active Default Config');
    }
    $info = $modes_map[intval($input['mode'] ?? $cur_mode_idx)] ?? $modes_map[0];
    $prof = preg_replace('/[^a-zA-Z0-9._-]/', '', preg_replace('/\.(json|yaml|yml)$/i', '', basename($input['profile'] ?? '')));
    $content = $input['content'] ?? '';
    if (empty($prof)) json_out('Nama profil kosong atau tidak valid', 'ERROR');
    if ($info['ext'] === 'json') {
      $decodedJson = json_decode($content, true);
      if (json_last_error() !== JSON_ERROR_NONE || !is_array($decodedJson)) {
        json_out('Format JSON tidak valid!', 'ERROR');
      }
    }
    if ($info['ext'] === 'yaml') {
      if (trim($content) === '') json_out('Format YAML tidak valid: file kosong', 'ERROR');
      if (!preg_match('/^[a-zA-Z0-9_-]+\s*:/m', $content)) {
        json_out('Format YAML tidak valid!', 'ERROR');
      }
    }
    $dir = "$profiles_dir/{$info['bin']}";
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    file_put_contents("$dir/$prof.{$info['ext']}", $content, LOCK_EX);
    $dst = "$box_dir/{$info['dir']}/{$info['file']}";
    if (!is_dir(dirname($dst))) mkdir(dirname($dst), 0755, true);
    file_put_contents($dst, $content, LOCK_EX);
    set_setting('profile_' . $info['bin'], $prof, $settings);
    $syncScript = '/etc/xbox/scripts/sync_config.sh';
    if (file_exists($syncScript)) {
      @exec("PATH={$sys_path} " . escapeshellcmd($syncScript) . ' </dev/null >/dev/null 2>&1');
    }
    json_out($prof);
    break;

  case 'delete_raw_config':
    if (strtolower(basename($input['profile'] ?? '')) === 'default') json_out('Profil default tidak boleh dihapus!', 'ERROR');
    $info = $modes_map[intval($input['mode'] ?? $cur_mode_idx)] ?? $modes_map[0];
    $file = "$profiles_dir/{$info['bin']}/" . basename($input['profile'] ?? '') . ".{$info['ext']}";
    if (file_exists($file)) unlink($file);
    json_out('Deleted');
    break;

  case 'apply_config':
    $d = is_array($input['data'] ?? null) ? $input['data'] : [];
    $info = $modes_map[intval($d['mode'] ?? 0)] ?? $modes_map[0];
    $prof = basename($d['profile'] ?? '');

    set_setting('bin_name', $info['bin'], $settings);

    if (!empty($d['network_mode']) && in_array($d['network_mode'], ['tproxy', 'tun', 'tun-auto', 'enhance', 'mixed', 'redirect', 'ebpf'], true)) {
      set_setting('network_mode', $d['network_mode'], $settings);
    }

    if (!empty($d['dns_mode']) && in_array($d['dns_mode'], ['redir-host', 'fake-ip'], true)) {
      set_setting('mihomo_enhanced_mode', $d['dns_mode'], $settings);
    }

    if (!empty($prof) && $prof !== '--- Empty ---') {
      set_setting('profile_' . $info['bin'], $prof, $settings);
      $src = "$profiles_dir/{$info['bin']}/$prof.{$info['ext']}";
      $dst = "$box_dir/{$info['dir']}/{$info['file']}";
      if (file_exists($src)) {
        if (!is_dir(dirname($dst))) mkdir(dirname($dst), 0755, true);
        copy($src, $dst);
      }
    }

    $syncScript = '/etc/xbox/scripts/sync_config.sh';
    if (file_exists($syncScript)) {
      @exec("PATH={$sys_path} " . escapeshellcmd($syncScript) . ' </dev/null >/dev/null 2>&1');
    }
    json_out('Config applied');
    break;

  case 'set_auto_start':
    shell_exec(!empty($input['status']) ? '/etc/init.d/xbox enable </dev/null >/dev/null 2>&1' : '/etc/init.d/xbox disable </dev/null >/dev/null 2>&1');
    json_out('Autostart updated');
    break;

  case 'start_xbox':
    file_put_contents($time_file, time(), LOCK_EX);
    file_put_contents($offset_file, json_encode(get_raw_traffic()), LOCK_EX);
    shell_exec("PATH={$sys_path} /etc/init.d/xbox start </dev/null >/dev/null 2>&1 &");
    json_out('Starting');
    break;

  case 'restart_xbox':
    file_put_contents($time_file, time(), LOCK_EX);
    file_put_contents($offset_file, json_encode(get_raw_traffic()), LOCK_EX);
    shell_exec("PATH={$sys_path} /etc/init.d/xbox restart </dev/null >/dev/null 2>&1 &");
    json_out('Restarting');
    break;

  case 'stop_xbox':
    if (file_exists($time_file)) unlink($time_file);
    if (file_exists($offset_file)) unlink($offset_file);
    shell_exec("PATH={$sys_path} /etc/init.d/xbox stop </dev/null >/dev/null 2>&1");
    json_out('Stopped');
    break;

  case 'get_dashboard_info':
    if (session_status() === PHP_SESSION_ACTIVE) { @session_write_close(); }
    $pid = '';
    foreach ($modes_map as $m) {
      $pf = "$box_dir/run/{$m['bin']}.pid";
      if (file_exists($pf)) {
        $p = trim(@file_get_contents($pf));
        if (!empty($p) && ctype_digit($p) && file_exists("/proc/$p")) {
          $pid = $p;
          break;
        }
      }
      $p2 = trim(shell_exec('pidof ' . escapeshellarg($m['bin']) . ' 2>/dev/null') ?? '');
      if (!empty($p2)) {
        $pid = $p2;
        break;
      }
    }
    $status_code = !empty($pid) ? 2 : 0;
    $conn_ts = 0;
    if ($status_code === 2) {
      if (file_exists($time_file)) {
        $conn_ts = trim(@file_get_contents($time_file));
      }
      if (empty($conn_ts) || !is_numeric($conn_ts)) {
        $first_pid = explode(' ', trim($pid));
        $conn_ts = @filemtime('/proc/' . ($first_pid[0] ?? '')) ?: time();
        @file_put_contents($time_file, $conn_ts, LOCK_EX);
      }
    }
    $logs = read_last_lines($log_file, 60);
    $tx = 0;
    $rx = 0;
    if ($status_code === 2) {
      $cur = get_raw_traffic();
      if (!file_exists($offset_file)) {
        file_put_contents($offset_file, json_encode($cur), LOCK_EX);
        $off = $cur;
      } else {
        $off = json_decode(file_get_contents($offset_file), true) ?: ['tx' => 0, 'rx' => 0];
      }
      $tx = max(0, $cur['tx'] - ($off['tx'] ?? 0));
      $rx = max(0, $cur['rx'] - ($off['rx'] ?? 0));
    }
    $cur_bin  = get_setting('bin_name', $settings) ?: 'sing-box';
    $cur_quic = get_setting('quic', $settings) ?: 'enable';
    $cur_ipv6 = get_setting('ipv6', $settings) ?: 'false';

    $dns_mode = 'Standard';
    $sb_cfg_name = get_setting('name_sing_config', $settings) ?: 'config.json';
    $mh_cfg_name = get_setting('name_mihomo_config', $settings) ?: 'config.yaml';
    $mw_cfg_name = get_setting('name_meow_config', $settings) ?: 'config.yaml';

    if (in_array($cur_bin, ['xray', 'xray-ebpf', 'xray-onering'], true)) {
      $dns_mode = 'Redir-Host';
    } elseif (in_array($cur_bin, ['sing-box', 'sing-box-ebpf', 'sing-box-onering'], true) && file_exists("$box_dir/sing-box/$sb_cfg_name")) {
      $sb_raw = file_get_contents("$box_dir/sing-box/$sb_cfg_name");
      $dns_mode = preg_match('/"type"\s*:\s*"fakeip"|"fakeip"\s*:\s*\{/', $sb_raw) ? 'Fake-IP' : 'Redir-Host';
    } elseif (in_array($cur_bin, ['mihomo', 'mihomo-ebpf', 'mihomo-onering', 'meow'], true)) {
      $target_yaml = ($cur_bin === 'meow') ? "$box_dir/meow/$mw_cfg_name" : "$box_dir/mihomo/$mh_cfg_name";
      if (file_exists($target_yaml)) {
        $mh_raw = file_get_contents($target_yaml);
        if (preg_match('/^\s*enhanced-mode:\s*["\047]?fake-ip/im', $mh_raw)) {
          $dns_mode = 'Fake-IP';
        } elseif (preg_match('/^\s*enhanced-mode:\s*["\047]?redir-host/im', $mh_raw)) {
          $dns_mode = 'Redir-Host';
        } else {
          $dns_mode = preg_match('/^\s*fake-ip-range:/im', $mh_raw) ? 'Fake-IP' : 'Redir-Host';
        }
      }
    }

    $ram_mb = '0 MB';
    if (!empty($pid)) {
      $p0 = explode(' ', trim($pid))[0];
      $st = @file_get_contents("/proc/$p0/status");
      if ($st && preg_match("/VmRSS:\s+(\d+)\s+kB/", $st, $rm)) {
        $ram_mb = round($rm[1] / 1024, 1) . ' MB';
      }
    }
    $quic_label = ($cur_quic === 'disable') ? 'Disabled' : 'Enabled';
    $ip_stack   = ($cur_ipv6 === 'true') ? 'IPv4 + IPv6' : 'IPv4';

    json_out([
      'status' => $status_code,
      'connected' => $conn_ts,
      'log' => $logs,
      'total_data' => ['tx' => $tx, 'rx' => $rx],
      'dns_mode' => $dns_mode,
      'quic' => $quic_label,
      'ip_stack' => $ip_stack,
      'ram_usage' => $ram_mb
    ]);
    break;

  case 'check_ip':
    if (session_status() === PHP_SESSION_ACTIVE) {
      @session_write_close();
    }
    $socksUp   = is_socks_ready();
    $cacheFile = '/tmp/xbox_ip_cache_' . ($socksUp ? 'proxy' : 'direct') . '.json';
    $force     = !empty($input['force']);

    if (!$force && file_exists($cacheFile) && (time() - filemtime($cacheFile)) < 20) {
      $cached = json_decode(@file_get_contents($cacheFile) ?: '', true);
      if (!empty($cached['ip']) && $cached['ip'] !== '-') {
        json_out($cached);
      }
    }

    $has_curl  = is_executable('/usr/bin/curl');
    $proxy_opt = $socksUp ? ' -x socks5h://127.0.0.1:7890' : '';
    $get_url   = function ($url) use ($has_curl, $proxy_opt) {
      if ($has_curl) {
        return shell_exec('/usr/bin/curl -4 -s -L -k --no-keepalive -A "Mozilla/5.0" --connect-timeout 1.2 --max-time 2.2' . $proxy_opt . ' ' . escapeshellarg($url) . ' 2>/dev/null');
      }
      return shell_exec('uclient-fetch -4 -q --no-check-certificate -T 2 -O - ' . escapeshellarg($url) . ' 2>/dev/null');
    };

    $clean_isp = function ($isp) {
      return trim(preg_replace('/^AS\d+\s+/i', '', (string)$isp)) ?: '-';
    };

    $full_country = function ($c) {
      $c = trim((string)$c);
      $map = [
        'ID' => 'Indonesia', 'SG' => 'Singapore', 'US' => 'United States',
        'JP' => 'Japan', 'HK' => 'Hong Kong', 'MY' => 'Malaysia',
        'AU' => 'Australia', 'DE' => 'Germany', 'NL' => 'Netherlands',
        'GB' => 'United Kingdom', 'UK' => 'United Kingdom', 'KR' => 'South Korea',
        'TW' => 'Taiwan', 'TH' => 'Thailand', 'VN' => 'Vietnam',
        'PH' => 'Philippines', 'IN' => 'India', 'FR' => 'France', 'CA' => 'Canada'
      ];
      $up = strtoupper($c);
      return isset($map[$up]) ? $map[$up] : $c;
    };

    $saveAndOut = function ($res) use ($cacheFile) {
      @file_put_contents($cacheFile, json_encode($res), LOCK_EX);
      json_out($res);
    };

    // 1. ipinfo.io (Anycast cepat & mendukung HTTPS)
    $d1 = json_decode($get_url('https://ipinfo.io/json') ?? '', true);
    if (!empty($d1['ip'])) {
      $saveAndOut([
        'ip'      => $d1['ip'],
        'country' => $full_country($d1['country'] ?? ''),
        'isp'     => $clean_isp($d1['org'] ?? '-')
      ]);
    }

    // 2. api.ip.sb
    $d2 = json_decode($get_url('https://ip.sb/geoip') ?? '', true);
    if (!empty($d2['ip'])) {
      $saveAndOut([
        'ip'      => $d2['ip'],
        'country' => $full_country($d2['country'] ?? ''),
        'isp'     => $clean_isp($d2['isp'] ?? $d2['organization'] ?? '-')
      ]);
    }

    // 3. ip-api.com
    $d3 = json_decode($get_url('http://ip-api.com/json') ?? '', true);
    if (!empty($d3['query']) && ($d3['status'] ?? '') === 'success') {
      $saveAndOut([
        'ip'      => $d3['query'],
        'country' => $full_country($d3['country'] ?? ''),
        'isp'     => $clean_isp($d3['isp'] ?? $d3['org'] ?? '-')
      ]);
    }

    // Cadangan terakhir: gunakan cache lama jika semua endpoint sempat timeout sesaat
    if (file_exists($cacheFile)) {
      $stale = json_decode(@file_get_contents($cacheFile) ?: '', true);
      if (!empty($stale['ip']) && $stale['ip'] !== '-') {
        json_out($stale);
      }
    }

    json_out(['ip' => '-', 'country' => '', 'isp' => '-']);
    break;

  case 'change_password':
    $pass = $input['password'] ?? '';
    $conf = $input['password_confirmation'] ?? '';
    if (strlen($pass) < 4) json_out('Password minimal 4 karakter!', 'ERROR');
    if ($pass !== $conf) json_out('Konfirmasi password tidak cocok!', 'ERROR');
    file_put_contents(get_auth_file(), json_encode(['password' => password_hash($pass, PASSWORD_DEFAULT)]), LOCK_EX);
    @chmod(get_auth_file(), 0600);
    json_out('Password berhasil diubah');
    break;

  case 'ping_check':
    if (session_status() === PHP_SESSION_ACTIVE) {
      @session_write_close();
    }
    $url = 'http://www.gstatic.' . 'com/generate_204';
    $proxy_opt = is_socks_ready() ? ' -x socks5h://127.0.0.1:7890' : '';
    if (file_exists('/usr/bin/curl')) {
      $out = trim(shell_exec("/usr/bin/curl -4 -s -o /dev/null -w '%{http_code}:%{time_starttransfer}:%{time_appconnect}' --connect-timeout 1 --max-time 2" . $proxy_opt . ' ' . escapeshellarg($url) . ' 2>/dev/null') ?? '');
      $parts = explode(':', $out);
      $http_code = intval($parts[0] ?? 0);
      $t_start = floatval($parts[1] ?? 0);
      $t_conn  = floatval($parts[2] ?? 0);
      // Ambil selisih waktu respons server setelah koneksi awal terbentuk agar lebih akurat
      $rtt = ($t_start > $t_conn && $t_conn > 0) ? ($t_start - $t_conn) : $t_start;
      $ms = round($rtt * 1000);
      if ($http_code === 204 || $http_code === 200) {
        json_out(['ok' => true, 'ms' => max(1, $ms)]);
      }
    }
    json_out(['ok' => false, 'ms' => 0]);
    break;

  case 'backup_config':
    $tmp_tar = '/tmp/xbox-backup-' . date('Ymd-His') . '.tar.gz';
    $exc_file = '/tmp/xbox_exclude.txt';
    file_put_contents($exc_file, "xbox/bin\nxbox/run\nxbox/mihomo/dashboard\nxbox/mihomo/rule_providers\nxbox/meow/rule_providers\nxbox/meow/traffic\nxbox/meow/logbook\nxbox/sing-box/ui\nxbox/sing-box/rules\n*.mmdb\n*.metadb\n*.dat\n*.db\n*.srs\n*.bak\n", LOCK_EX);
    shell_exec('tar -czf ' . escapeshellarg($tmp_tar) . ' -X ' . escapeshellarg($exc_file) . ' -C /etc xbox 2>/dev/null');
    @unlink($exc_file);
    if (!file_exists($tmp_tar)) {
      json_out('Gagal membuat arsip backup!', 'ERROR');
    }
    header('Content-Type: application/gzip');
    header('Content-Disposition: attachment; filename="' . basename($tmp_tar) . '"');
    header('Content-Length: ' . filesize($tmp_tar));
    readfile($tmp_tar);
    unlink($tmp_tar);
    exit;

  case 'restore_config':
    if (empty($_FILES['backup_file']['tmp_name'])) {
      json_out('File backup tidak ditemukan!', 'ERROR');
    }
    $tmp_up = '/tmp/xbox-restore-' . time() . '.tar.gz';
    move_uploaded_file($_FILES['backup_file']['tmp_name'], $tmp_up);
    $list = shell_exec('tar -tvzf ' . escapeshellarg($tmp_up) . ' 2>/dev/null') ?? '';
    if (strpos($list, 'xbox/') === false || strpos($list, '..') !== false || preg_match('/^[lh]/m', $list) || preg_match('/\s+\//', $list)) {
      @unlink($tmp_up);
      json_out('Format file backup tidak valid atau mengandung link berbahaya!', 'ERROR');
    }
    shell_exec('tar -xzf ' . escapeshellarg($tmp_up) . ' -C /etc 2>/dev/null');
    @unlink($tmp_up);
    $syncScript = '/etc/xbox/scripts/sync_config.sh';
    if (file_exists($syncScript)) {
      @exec("PATH={$sys_path} " . escapeshellcmd($syncScript) . ' </dev/null >/dev/null 2>&1');
    }
    json_out('Konfigurasi berhasil dipulihkan!');
    break;

  case 'fetch_sub':
    $url = trim($input['url'] ?? '');
    if (strpos($url, 'ssconf://') === 0) {
      $url = 'https://' . substr($url, 9);
    }
    if (strpos($url, 'google.com') !== false) {
      if (preg_match('/(?:id=|\/d\/)([a-zA-Z0-9_-]+)/', $url, $m)) {
        $url = 'https://google.com' . $m[1];
      }
    }
    $parsedUrl = parse_url($url);
    $scheme = strtolower($parsedUrl['scheme'] ?? '');
    $host = strtolower($parsedUrl['host'] ?? '');
    if (!in_array($scheme, ['http', 'https'], true) || empty($host) || in_array($host, ['localhost', '127.0.0.1', '::1'], true)) {
      json_out('URL langganan tidak valid', 'ERROR');
    }
    if (filter_var($host, FILTER_VALIDATE_IP) && !filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
      json_out('URL jaringan lokal tidak diizinkan', 'ERROR');
    }
    if (file_exists('/usr/bin/curl')) {
      $body = shell_exec('/usr/bin/curl' . $ghCurlOpt . "-s -L -k --max-time 12 -A 'Mozilla/5.0' " . escapeshellarg($url) . ' 2>/dev/null');
    } else {
      $body = shell_exec('/bin/uclient-fetch -q --no-check-certificate -T 12 -O - ' . escapeshellarg($url) . ' 2>/dev/null');
    }
    if (empty(trim($body ?? ''))) {
      json_out('Gagal mengambil isi URL langganan', 'ERROR');
    }
    json_out($body);
    break;

  case 'get_sb_template':
    $inCoreTpl = $input['core'] ?? 'sing-box';
    $core = ($inCoreTpl === 'xray-onering') ? 'xray' : (in_array($inCoreTpl, ['mihomo', 'xray', 'meow'], true) ? $inCoreTpl : 'sing-box');
    $ext = in_array($core, ['mihomo', 'meow'], true) ? 'yaml' : 'json';
    $tpl_dir = '/etc/xbox/profiles/' . $core . '/template';
    @mkdir($tpl_dir, 0755, true);
    $name = preg_replace('/[^a-zA-Z0-9_-]/', '', $input['template'] ?? 'default');
    if ($name === '') $name = 'default';
    $target = $tpl_dir . '/' . $name . '.' . $ext;
    $list = array();
    foreach (glob($tpl_dir . '/*.' . $ext) ?: array() as $f) {
      $list[] = basename($f, '.' . $ext);
    }
    $content = file_exists($target) ? file_get_contents($target) : '';
    json_out(['templates' => $list, 'active' => $name, 'content' => $content, 'ext' => $ext]);
    break;

  case 'core_info':
    $arch = trim(shell_exec('uname -m') ?: '');
    $sbVer = '-';
    if (is_executable('/etc/xbox/bin/sing-box')) {
      $out = shell_exec('/etc/xbox/bin/sing-box version 2>&1') ?: '';
      if (preg_match('/sing-box version ([0-9.a-zA-Z-]+)/', $out, $m)) $sbVer = 'v' . ltrim(($m[1] ?? ''), 'v');
    }
    $mhVer = '-';
    if (is_executable('/etc/xbox/bin/mihomo')) {
      $out = shell_exec('/etc/xbox/bin/mihomo -v 2>&1') ?: '';
      if (preg_match('/(v?[0-9]+\.[0-9]+\.[0-9a-zA-Z.-]+)/', $out, $m)) $mhVer = 'v' . ltrim(($m[1] ?? ''), 'v');
    }
    $sbEbpfVer = '-';
    if (is_executable('/etc/xbox/bin/sing-box-ebpf')) {
      $out = shell_exec('/etc/xbox/bin/sing-box-ebpf version 2>&1') ?: '';
      if (preg_match('/sing-box version ([0-9.a-zA-Z-]+)/', $out, $m)) $sbEbpfVer = 'v' . ltrim(($m[1] ?? ''), 'v');
    }
    $xrayVer = '-';
    if (is_executable('/etc/xbox/bin/xray')) {
      $out = shell_exec('/etc/xbox/bin/xray version 2>&1') ?: '';
      if (preg_match('/Xray\s+([0-9.a-zA-Z-]+)/', $out, $m)) $xrayVer = 'v' . ltrim(($m[1] ?? ''), 'v');
    }
    $meowVer = '-';
    if (is_executable('/etc/xbox/bin/meow')) {
      $out = shell_exec('/etc/xbox/bin/meow --version 2>&1') ?: '';
      if (preg_match('/meow\s+([0-9.a-zA-Z-]+)/i', $out, $m)) $meowVer = 'v' . ltrim(($m[1] ?? ''), 'v');
    }
    json_out(['arch' => $arch, 'singbox' => $sbVer, 'mihomo' => $mhVer, 'singbox_ebpf' => $sbEbpfVer, 'xray' => $xrayVer, 'meow' => $meowVer, 'xray_onering' => (!is_executable('/etc/xbox/bin/xray-onering') ? '-' : (file_exists('/etc/xbox/run/state/onering.rev') ? trim(file_get_contents('/etc/xbox/run/state/onering.rev')) : (preg_match('/Xray\s+([0-9.a-zA-Z-]+)/', shell_exec('/etc/xbox/bin/xray-onering version 2>&1') ?: '', $mo) ? 'v' . ltrim($mo[1], 'v') : '-')))]);
    break;

  case 'xbox_version_info':
    $curVer = file_exists('/etc/xbox/version') ? trim(file_get_contents('/etc/xbox/version')) : '0.1.0-r7';
    json_out(['current' => 'v' . ltrim($curVer, 'v')]);
    break;

  case 'xbox_latest':
    $edition = basename(__DIR__);
    $lat = '';
    $pat = '/^' . preg_quote($edition, '/') . '-(\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?)$/';

    $apiUrl = 'https://api.github.' . 'com/repos/odie84/xbox-openwrt/releases?per_page=30';
    $cmd1 = 'curl' . $ghCurlOpt . '-fsSL --connect-timeout 8 --max-time 15 -H "Accept: application/vnd.github+json" -H "User-Agent: X-box-OpenWrt" ' . escapeshellarg($apiUrl) . ' 2>/dev/null';
    $releases = json_decode(shell_exec($cmd1) ?: '', true);
    if (is_array($releases)) {
      foreach ($releases as $rel) {
        if (!empty($rel['draft']) || !empty($rel['prerelease'])) continue;
        $tag = trim($rel['tag_name'] ?? '');
        if (preg_match($pat, $tag, $m)) {
          $lat = 'v' . ltrim($m[1], 'v');
          break;
        }
      }
    }

    if ($lat === '') {
      $webUrl = 'https://github.' . 'com/odie84/xbox-openwrt/releases';
      $cmd2 = 'curl' . $ghCurlOpt . '-fsSL --connect-timeout 8 --max-time 15 -H "User-Agent: Mozilla/5.0" ' . escapeshellarg($webUrl) . ' 2>/dev/null';
      $html = shell_exec($cmd2) ?: '';
      if ($html !== '' && preg_match_all('/\/odie84\/xbox-openwrt\/releases\/tag\/(' . preg_quote($edition, '/') . '-[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.]+)?)/', $html, $matches)) {
        foreach ($matches[1] as $fullTag) {
          if (preg_match($pat, $fullTag, $m)) {
            $lat = 'v' . ltrim($m[1], 'v');
            break;
          }
        }
      }
    }

    json_out(['latest' => $lat, 'edition' => $edition]);
    break;

  case 'update_xbox':
    @set_time_limit(300);
    @ignore_user_abort(true);
    $edition = basename(__DIR__);
    $ver = preg_replace('/[^0-9a-zA-Z.-]/', '', ltrim(trim($input['version'] ?? ''), 'v'));
    if ($ver === '') {
      json_out('Versi rilis target tidak valid.', 'ERROR');
    }
    $arch = trim(shell_exec('uname -m') ?: 'aarch64');
    $url = 'https://github.' . "com/odie84/xbox-openwrt/releases/download/{$edition}-{$ver}/{$edition}-{$ver}_{$arch}.tar.gz";
    $tmpTar = "/tmp/{$edition}-upd-{$ver}.tar.gz";
    $tmpExt = "/tmp/{$edition}-upd-ext";

    shell_exec('rm -rf ' . escapeshellarg($tmpTar) . ' ' . escapeshellarg($tmpExt));
    shell_exec('curl' . $ghCurlOpt . '-fL --connect-timeout 10 --max-time 180 -o ' . escapeshellarg($tmpTar) . ' ' . escapeshellarg($url) . ' 2>&1');
    if (!file_exists($tmpTar) || filesize($tmpTar) < 10240) {
      @unlink($tmpTar);
      json_out("Gagal mengunduh paket rilis {$edition} v{$ver} ({$arch}).", 'ERROR');
    }

    @mkdir($tmpExt, 0755, true);
    shell_exec('tar -xzf ' . escapeshellarg($tmpTar) . ' -C ' . escapeshellarg($tmpExt) . ' 2>&1');
    if (!is_dir($tmpExt . '/www/' . $edition)) {
      shell_exec('rm -rf ' . escapeshellarg($tmpTar) . ' ' . escapeshellarg($tmpExt));
      json_out("Isi arsip rilis tidak sesuai dengan edisi {$edition}.", 'ERROR');
    }

    shell_exec('cp -af ' . escapeshellarg($tmpExt . '/www/.') . ' /www/');
    if (is_dir($tmpExt . '/etc/xbox/scripts')) {
      shell_exec('cp -af ' . escapeshellarg($tmpExt . '/etc/xbox/scripts/.') . ' /etc/xbox/scripts/');
    }
    if (file_exists($tmpExt . '/etc/init.d/xbox')) {
      shell_exec('cp -af ' . escapeshellarg($tmpExt . '/etc/init.d/xbox') . ' /etc/init.d/xbox');
    }
    file_put_contents('/etc/xbox/version', $ver . "\n", LOCK_EX);
    shell_exec('chmod +x /etc/init.d/xbox /etc/xbox/scripts/* 2>/dev/null');
    shell_exec('rm -rf ' . escapeshellarg($tmpTar) . ' ' . escapeshellarg($tmpExt));

    json_out(strtoupper($edition) . ' berhasil diperbarui ke v' . $ver . '! Halaman akan dimuat ulang.');
    break;
  case 'core_latest':
    $fetchTag = function ($repo) use ($ghCurlOpt) {
      $ghUrl = 'https://github.' . 'com/' . $repo . '/releases/latest';
      // 1. Ambil effective URL dari redirect /releases/latest
      $cmd = '/usr/bin/curl' . $ghCurlOpt . '-4 -kfsSL --http1.1 -o /dev/null -w "%{url_effective}" --connect-timeout 6 --max-time 12 -A "Mozilla/5.0" ' . escapeshellarg($ghUrl) . ' 2>/dev/null';
      $eff = trim(shell_exec($cmd) ?: '');
      if (strpos($eff, '/tag/') !== false) {
        return 'v' . ltrim(basename($eff), 'v');
      }
      // 2. Cadangan: ambil tag pertama langsung dari halaman /releases
      $relPage = 'https://github.' . 'com/' . $repo . '/releases';
      $html = shell_exec('/usr/bin/curl' . $ghCurlOpt . '-4 -kfsSL --http1.1 --connect-timeout 6 --max-time 12 -A "Mozilla/5.0" ' . escapeshellarg($relPage) . ' 2>/dev/null') ?: '';
      if (preg_match('#/' . preg_quote($repo, '#') . '/releases/tag/([^"\'<>/?\s]+)#', $html, $m)) {
        return 'v' . ltrim($m[1], 'v');
      }
      return '';
    };
    json_out([
      'singbox'      => (function () use ($ghCurlOpt, $fetchTag) {
        $j = json_decode(shell_exec('/usr/bin/curl' . $ghCurlOpt . '-4 -kfsSL --http1.1 --connect-timeout 5 --max-time 10 -A "X-box-OpenWrt" "https://api.github.' . 'com/repos/odie84/sing-box-ebpf-onering/releases/tags/latest-cores" 2>/dev/null') ?: '', true);
        if (preg_match('/(v?[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?)/', ($j['name'] ?? '') . ' ' . ($j['body'] ?? ''), $m)) return 'v' . ltrim($m[1], 'v');
        return $fetchTag('SagerNet/sing-box');
      })(),
      'mihomo'       => (function () use ($ghCurlOpt, $fetchTag) {
        $j = json_decode(shell_exec('/usr/bin/curl' . $ghCurlOpt . '-4 -kfsSL --http1.1 --connect-timeout 5 --max-time 10 -A "X-box-OpenWrt" "https://api.github.' . 'com/repos/odie84/mihomo-ebpf-onering/releases/tags/latest-cores" 2>/dev/null') ?: '', true);
        if (preg_match('/(v?[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?)/', ($j['name'] ?? '') . ' ' . ($j['body'] ?? ''), $m)) return 'v' . ltrim($m[1], 'v');
        return $fetchTag('MetaCubeX/mihomo');
      })(),
      'singbox_ebpf' => '',
      'xray'         => $fetchTag('XTLS/Xray-core'),
      'meow'         => preg_replace('/^vowrt-v/i', 'v', $fetchTag('mrFrok/meow-openwrt')),
      'xray_onering' => (function () use ($ghCurlOpt) {
        $c = json_decode(shell_exec('/usr/bin/curl' . $ghCurlOpt . '-4 -kfsSL --http1.1 --connect-timeout 5 --max-time 10 -A "X-box-OpenWrt" "https://api.github.' . 'com/repos/dharak36/xray-onering/commits?path=xray.linux.arm64.64bit&per_page=1" 2>/dev/null') ?: '', true);
        if (!empty($c[0]['commit']['message']) && preg_match('/(v?[0-9]+\.[0-9]+\.[0-9]+)/', $c[0]['commit']['message'], $m)) return 'v' . ltrim($m[1], 'v');
        return !empty($c[0]['sha']) ? 'rev-' . substr($c[0]['sha'], 0, 7) : '';
      })()
    ]);
    break;

  case 'update_core':
    @set_time_limit(300);
    @ignore_user_abort(true);
    $inCore = $input['core'] ?? '';
    $target = in_array($inCore, ['mihomo', 'sing-box-ebpf', 'xray', 'meow', 'xray-onering'], true) ? $inCore : 'sing-box';
    $arch = trim(shell_exec('uname -m') ?: '');
    $map = [
      'aarch64' => 'linux-arm64',
      'x86_64'  => 'linux-amd64',
      'armv7l'  => 'linux-armv7',
      'mipsel'  => 'linux-mipsle-softfloat',
    ];
    if (!isset($map[$arch])) {
      json_out("Arsitektur CPU tidak didukung: $arch", 'ERROR');
    }
    $plat = $map[$arch];
    $repo = ($target === 'sing-box') ? 'SagerNet/sing-box' : (($target === 'sing-box-ebpf') ? 'reF1nd/sing-box-releases' : (($target === 'xray') ? 'XTLS/Xray-core' : (($target === 'meow') ? 'mrFrok/meow-openwrt' : 'MetaCubeX/mihomo')));
    $latestPage = 'https://github.' . "com/{$repo}/releases/latest";
    $eff = trim(shell_exec('curl' . $ghCurlOpt . "-4 -kfsSL -m 20 -A 'OpenWrt-Updater' -o /dev/null -w '%{url_effective}' " . escapeshellarg($latestPage) . ' 2>/dev/null') ?: '');
    $tag = (strpos($eff, '/tag/') !== false) ? basename($eff) : '';
    $verNum = ltrim($tag, 'v');
    if ($target === 'mihomo' && $verNum === '') {
      json_out('Gagal mendeteksi versi terbaru Mihomo dari GitHub.', 'ERROR');
    }
    $vTag = $verNum ? ('v' . $verNum) : 'latest';
    @mkdir('/etc/xbox/bin', 0755, true);
    $tmpDir = '/tmp/upd_' . $target . '_' . time();
    mkdir($tmpDir, 0755, true);
    register_shutdown_function(function () use ($tmpDir) {
      if (is_dir($tmpDir)) {
        @shell_exec('rm -rf ' . escapeshellarg($tmpDir));
      }
    });

    if ($target === 'sing-box' || $target === 'sing-box-ebpf') {
      $uSb = 'https://github.' . "com/odie84/sing-box-ebpf-onering/releases/download/latest-cores/sing-box-ebpf-onering-{$plat}";
      $cmd = 'curl' . $ghCurlOpt . '-4 -kfsSL -m 180 -A OpenWrt-Updater ' . escapeshellarg($uSb) . ' -o ' . $tmpDir . '/sing-box'
        . ' && chmod +x ' . $tmpDir . '/sing-box && ' . $tmpDir . '/sing-box version >/dev/null 2>&1'
        . ' && mv -f ' . $tmpDir . '/sing-box /etc/xbox/bin/sing-box'
        . ' && ln -sf /etc/xbox/bin/sing-box /etc/xbox/bin/sing-box-ebpf'
        . ' && ln -sf /etc/xbox/bin/sing-box /etc/xbox/bin/sing-box-onering';
    } elseif ($target === 'xray') {
      $xrayMap = [
        'aarch64' => 'Xray-linux-arm64-v8a.zip',
        'x86_64'  => 'Xray-linux-64.zip',
        'armv7l'  => 'Xray-linux-arm32-v7a.zip',
        'mipsel'  => 'Xray-linux-mips32le.zip',
      ];
      $xAsset = $xrayMap[$arch] ?? 'Xray-linux-arm64-v8a.zip';
      $uXray = ($verNum !== '')
        ? ('https://github.' . "com/XTLS/Xray-core/releases/download/v{$verNum}/{$xAsset}")
        : ('https://github.' . "com/XTLS/Xray-core/releases/latest/download/{$xAsset}");
      @mkdir('/etc/xbox/xray', 0755, true);
      $cmd = "export PATH={$sys_path}; "
        . 'curl' . $ghCurlOpt . '-4 -kfsSL -m 180 -A OpenWrt-Updater ' . escapeshellarg($uXray) . ' -o ' . $tmpDir . '/xray.zip'
        . ' && unzip -qo ' . $tmpDir . '/xray.zip -d ' . $tmpDir
        . ' && chmod +x ' . $tmpDir . '/xray && ' . $tmpDir . '/xray version >/dev/null 2>&1'
        . ' && mv -f ' . $tmpDir . '/xray /etc/xbox/bin/xray'
        . ' && [ -f ' . $tmpDir . '/geoip.dat ] && mv -f ' . $tmpDir . '/geoip.dat /etc/xbox/xray/geoip.dat || true'
        . ' && [ -f ' . $tmpDir . '/geosite.dat ] && mv -f ' . $tmpDir . '/geosite.dat /etc/xbox/xray/geosite.dat || true';
    } elseif ($target === 'xray-onering') {
      $orMap = [
        'aarch64' => 'xray.linux.arm64.64bit',
        'x86_64'  => 'xray.linux.amd64.64bit',
        'armv7l'  => 'xray.linux.armhf.32bit',
      ];
      if (!isset($orMap[$arch])) {
        json_out("Arsitektur $arch tidak didukung oleh xray-onering.", 'ERROR');
      }
      $orAsset = $orMap[$arch];
      $uOr = 'https://raw.githubusercontent.' . "com/dharak36/xray-onering/main/{$orAsset}";
      @mkdir('/etc/xbox/xray', 0755, true);
      $cmd = "export PATH={$sys_path}; "
        . 'curl' . $ghCurlOpt . '-4 -kfsSL --http1.1 -m 180 -A OpenWrt-Updater ' . escapeshellarg($uOr) . ' -o ' . $tmpDir . '/xray-onering'
        . ' && chmod +x ' . $tmpDir . '/xray-onering && ' . $tmpDir . '/xray-onering version >/dev/null 2>&1'
        . ' && ([ -f /etc/xbox/bin/xray-onering ] && cp -f /etc/xbox/bin/xray-onering /etc/xbox/bin/xray-onering.bak || true) && mv -f ' . $tmpDir . '/xray-onering /etc/xbox/bin/xray-onering';
    } elseif ($target === 'meow') {
      $meowArchMap = [
        'aarch64' => 'aarch64',
        'x86_64'  => 'x86_64',
        'armv7l'  => 'arm_cortex-a7',
        'mipsel'  => 'mipsel_24kc',
      ];
      $mArch = $meowArchMap[$arch] ?? $arch;
      $apiUrl = 'https://api.github.' . 'com/repos/mrFrok/meow-openwrt/releases/latest';
      $relJson = json_decode(shell_exec('curl' . $ghCurlOpt . '-4 -kfsSL -m 15 -H "User-Agent: OpenWrt-Updater" ' . escapeshellarg($apiUrl) . ' 2>/dev/null') ?: '', true);
      $dlUrl = '';
      foreach ($relJson['assets'] ?? [] as $asset) {
        $aName = $asset['name'] ?? '';
        if (strpos($aName, 'meow_') === 0 && strpos($aName, $mArch) !== false && substr($aName, -4) === '.ipk') {
          $dlUrl = $asset['browser_download_url'];
          break;
        }
      }
      if ($dlUrl === '') {
        json_out("Paket rilis meow untuk arsitektur $mArch tidak ditemukan.", 'ERROR');
      }
      $cmd = "export PATH={$sys_path}; "
        . 'curl' . $ghCurlOpt . '-4 -kfsSL -m 180 -A OpenWrt-Updater ' . escapeshellarg($dlUrl) . ' -o ' . $tmpDir . '/meow.ipk'
        . ' && cd ' . $tmpDir . ' && tar -xzf meow.ipk && tar -xzf data.tar.gz'
        . ' && chmod +x ' . $tmpDir . '/usr/bin/meow && ' . $tmpDir . '/usr/bin/meow --version >/dev/null 2>&1'
        . ' && mv -f ' . $tmpDir . '/usr/bin/meow /etc/xbox/bin/meow';
    } else {
      $uMh = 'https://github.' . "com/odie84/mihomo-ebpf-onering/releases/download/latest-cores/mihomo-ebpf-onering-{$plat}";
      $cmd = "export PATH={$sys_path}; "
        . 'curl' . $ghCurlOpt . '-4 -kfsSL -m 180 -A OpenWrt-Updater ' . escapeshellarg($uMh) . ' -o ' . $tmpDir . '/mihomo'
        . ' && chmod +x ' . $tmpDir . '/mihomo && ' . $tmpDir . '/mihomo -v >/dev/null 2>&1'
        . ' && mv -f ' . $tmpDir . '/mihomo /etc/xbox/bin/mihomo'
        . ' && ln -sf /etc/xbox/bin/mihomo /etc/xbox/bin/mihomo-ebpf'
        . ' && ln -sf /etc/xbox/bin/mihomo /etc/xbox/bin/mihomo-onering';
    }
    exec($cmd . ' 2>&1', $out, $rc);
    shell_exec('rm -rf ' . escapeshellarg($tmpDir));
    if ($rc === 0 && is_executable('/etc/xbox/bin/' . $target)) {
      if ($target === 'xray-onering') {
        $cApi = json_decode(shell_exec('/usr/bin/curl' . $ghCurlOpt . '-4 -kfsSL --http1.1 -m 8 -A "X-box-OpenWrt" "https://api.github.' . 'com/repos/dharak36/xray-onering/commits?path=' . $orAsset . '&per_page=1" 2>/dev/null') ?: '', true);
        if (!empty($cApi[0]['sha'])) {
          @mkdir('/etc/xbox/run/state', 0755, true);
          file_put_contents('/etc/xbox/run/state/onering.rev', 'rev-' . substr($cApi[0]['sha'], 0, 7));
        }
      }
      $vFlag = in_array($target, ['sing-box', 'sing-box-ebpf', 'xray', 'xray-onering'], true) ? ' version' : ($target === 'meow' ? ' --version' : ' -v');
      $newV = trim(shell_exec('/etc/xbox/bin/' . $target . $vFlag . ' 2>&1') ?: '');
      if (preg_match('/(v?[0-9]+\.[0-9]+\.[0-9a-zA-Z.-]+)/', $newV, $m)) $vTag = 'v' . ltrim(($m[1] ?? ''), 'v');
      if ($cur_bin === $target && trim(shell_exec('pidof ' . escapeshellarg($target) . ' 2>/dev/null') ?? '') !== '') {
        shell_exec("PATH={$sys_path} /etc/init.d/xbox restart </dev/null >/dev/null 2>&1 &");
      }
      json_out(strtoupper($target) . " berhasil diperbarui ke $vTag!");
    } else {
      json_out("Gagal ($rc): " . implode(' | ', array_slice($out, -2)), 'ERROR');
    }
    break;

  case 'get_bypass':
    $ips = trim(get_setting('bypass_ips', $settings));
    json_out(str_replace(',', "\n", $ips));
    break;

  case 'save_bypass':
    $rawIps = $input['ips'] ?? '';
    $list = preg_split('/[\s,;]+/', trim($rawIps), -1, PREG_SPLIT_NO_EMPTY);
    $valid = [];
    foreach ($list as $ip) {
      $parts = explode('/', $ip);
      if (filter_var($parts[0] ?? '', FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) && (!isset($parts[1]) || (ctype_digit($parts[1]) && (int)$parts[1] <= 32))) {
        $valid[] = $ip;
      }
    }
    $joined = implode(',', array_unique($valid));
    set_setting('bypass_ips', $joined, $settings);
    if (trim(shell_exec('nft list table inet x-box 2>/dev/null') ?: '') !== '') {
      exec("PATH={$sys_path} sh -c '. /etc/xbox/scripts/nft_atomic.sh; apply_nftables_atomic' </dev/null >/dev/null 2>&1");
    }
    json_out('Daftar Bypass LAN disimpan (' . count($valid) . ' IP) & diterapkan ke firewall!');
    break;

  case 'get_hotplug':
    $val = strtolower(get_setting('hotplug_enabled', $settings));
    $en = !in_array($val, ['false', '0'], true);
    json_out(['enabled' => $en]);
    break;

  case 'save_hotplug':
    $en = !empty($input['enabled']);
    $val = $en ? 'true' : 'false';
    set_setting('hotplug_enabled', $val, $settings);
    if ($en) {
      @mkdir('/etc/hotplug.d/iface', 0755, true);
      @chmod('/etc/xbox/scripts/hotplug', 0755);
      @unlink('/etc/hotplug.d/iface/99-xbox');
      @symlink('/etc/xbox/scripts/hotplug', '/etc/hotplug.d/iface/99-xbox');
    } else {
      @unlink('/etc/hotplug.d/iface/99-xbox');
    }
    json_out('Hotplug Auto-Renew X-box ' . ($en ? 'diaktifkan!' : 'dinonaktifkan!'));
    break;

  case 'get_watchdog':
    $val = strtolower(get_setting('watchdog_enabled', $settings));
    $en = in_array($val, ['true', '1'], true);
    json_out(['enabled' => $en]);
    break;

  case 'save_watchdog':
    $en = !empty($input['enabled']);
    set_setting('watchdog_enabled', $en ? 'true' : 'false', $settings);
    $cron_file = '/etc/crontabs/root';
    @mkdir('/etc/crontabs', 0755, true);
    $lines = file_exists($cron_file) ? file($cron_file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : [];
    $lines = array_values(array_filter($lines, function ($l) {
      return strpos($l, '/etc/xbox/scripts/watchdog.sh') === false;
    }));
    if ($en) {
      $lines[] = '*/2 * * * * /etc/xbox/scripts/watchdog.sh >/dev/null 2>&1';
    }
    file_put_contents($cron_file, empty($lines) ? '' : implode("\n", $lines) . "\n", LOCK_EX);
    @exec('/etc/init.d/cron reload >/dev/null 2>&1');
    json_out('Connection Watchdog X-box ' . ($en ? 'diaktifkan (cek tiap 2 menit)!' : 'dinonaktifkan!'));
    break;
  case 'clear_log':
    if (file_exists($log_file)) file_put_contents($log_file, '', LOCK_EX);
    @file_put_contents('/tmp/xbox.log', '', LOCK_EX);
    json_out('Log cleared');
    break;
  default:
    json_out('Unknown action', 'ERROR');
}
