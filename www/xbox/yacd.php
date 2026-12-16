<?php
include("auth.php");
check_session();
$host = explode(':', $_SERVER['HTTP_HOST'])[0];
$curBin = 'sing-box';
if (file_exists('/etc/xbox/setting.ini')) {
  $ini = file_get_contents('/etc/xbox/setting.ini');
  if (preg_match('/^\s*bin_name\s*=\s*["\']?([^"\'\r\n#]+)["\']?/m', $ini, $m)) {
    $curBin = trim($m[1]);
  }
}
$isXray = in_array($curBin, ['xray', 'xray-onering'], true);

// Baca secret khusus jika sedang menjalankan meow
$meowSecret = '';
if ($curBin === 'meow' && file_exists('/etc/xbox/meow/config.yaml')) {
  $mwYaml = file_get_contents('/etc/xbox/meow/config.yaml');
  if (preg_match('/^\s*secret:\s*["\']?([^"\'\r\n#]+)["\']?/m', $mwYaml, $sm)) {
    $meowSecret = trim($sm[1]);
  }
}

$query = http_build_query(array_filter([
  'hostname' => $host,
  'port'     => '9090',
  'secret'   => $meowSecret,
], fn($v) => $v !== ''));

$iframeSrc = ($curBin === 'meow')
  ? "http://" . htmlspecialchars($host) . "/ui/?" . $query
  : "http://" . htmlspecialchars($host) . ":9090/ui/?" . $query . "#/home";
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "Yacd Dashboard";
  include("head.php");
  ?>
</head>

<body<?php echo $isXray ? '' : ' class="yacd-page"'; ?>>
  <?php include('navbar.php'); ?>
  <?php if ($isXray): ?>
    <div class="container py-5">
      <div class="row justify-content-center">
        <div class="col-12 col-md-8 col-lg-6">
          <div class="card text-center">
            <div class="card-body p-4 p-md-5">
              <div class="mb-3">
                <i class="fa fa-info-circle text-info" style="font-size: 2.75rem;"></i>
              </div>
              <h5 class="fw-bold mb-2">Yacd Dashboard Tidak Tersedia untuk Xray-core</h5>
              <p class="text-muted small mb-4">
                Dashboard <strong>Yacd / MetaCubeXD / Zashboard</strong> (port <code>9090</code>) memerlukan endpoint <em>Clash API</em> yang hanya didukung oleh inti <strong>Sing-box</strong>, <strong>Sing-box eBPF</strong>, <strong>Mihomo</strong>, dan <strong>Meow-rs</strong>.<br>
                Saat menjalankan <strong>Xray-core</strong>, status koneksi dan log trafik dapat dipantau langsung melalui <strong>Xray Core (<code>xray.log</code>)</strong> di halaman Home.
              </p>
              <div class="d-flex justify-content-center gap-2 flex-wrap">
                <a href="index.php" class="btn btn-primary btn-sm px-3 fw-semibold">
                  <i class="fa fa-home me-1"></i> Buka Home &amp; Log Xray
                </a>
                <a href="config.php" class="btn btn-outline-secondary btn-sm px-3 fw-semibold">
                  <i class="fa fa-code me-1"></i> Kelola Profil Xray
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  <?php else: ?>
    <iframe
      class="yacd-frame"
      src="<?php echo $iframeSrc; ?>"
      allowfullscreen>
    </iframe>
  <?php endif; ?>
  <?php include("javascript.php"); ?>
</body>

</html>
