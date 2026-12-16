<?php
include("auth.php");
check_session();

$active_core = "sing-box";
if (file_exists("/etc/xbox/setting.ini")) {
  $ini = file_get_contents("/etc/xbox/setting.ini");
  if (preg_match("/^\s*bin_name=[\x27\"]?([^\x27\"\r\n]+)[\x27\"]?/m", $ini, $m)) {
    $active_core = trim($m[1]);
  }
}

$log_files = [
  'runs' => '/etc/xbox/run/runs.log',
  'sing-box' => '/etc/xbox/run/sing-box.log',
  'sing-box-ebpf' => '/etc/xbox/run/sing-box-ebpf.log',
  'mihomo' => '/etc/xbox/run/mihomo.log',
  'xray' => '/etc/xbox/run/xray.log',
  'meow' => '/etc/xbox/run/meow.log',
  'xray-onering' => '/etc/xbox/run/xray-onering.log'
];

if (isset($_GET['ajax'])) {
  header('Content-Type: application/json');
  $key = $_GET['file'] ?? 'runs';
  $path = $log_files[$key] ?? $log_files['runs'];

  if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'clear') {
    @file_put_contents($path, '');
    echo json_encode(['status' => 'OK']);
    exit;
  }

  if (file_exists($path) && @filesize($path) > 524288) { $_tl = @file($path); if (is_array($_tl)) @file_put_contents($path, implode("", array_slice($_tl, -250)), LOCK_EX); }
  $content = '';
  if (file_exists($path)) {
    $lines = @file($path, FILE_IGNORE_NEW_LINES) ?: [];
    $content = preg_replace('/\x1b\[[0-9;]*m/', '', implode("\n", array_slice($lines, -250)));
  }
  echo json_encode(['status' => 'OK', 'content' => $content]);
  exit;
}
?>
<!doctype html>
<html lang="en">

<head>
  <?php $title = "System Logs";
  include("head.php"); ?>
</head>

<body>
  <?php include('navbar.php'); ?>
  <div class="container">
    <div class="row py-2">
      <div class="col-lg-8 col-md-12 mx-auto mt-3">
        <div class="card">
          <div class="card-header">
            <div class="text-center">
              <h4><i class="fa fa-terminal"></i> System Logs</h4>
            </div>
            <hr>
            <div class="d-flex justify-content-between align-items-center mb-2 gap-2 flex-wrap">
              <div class="d-flex align-items-center gap-2">
                <select id="logSelect" class="form-select form-select-sm" style="width: auto;">
                  <option value="runs">Service Log (runs.log)</option>
                  <option value="sing-box" <?= ($active_core === "sing-box") ? "selected" : "" ?>>Sing-box Core (sing-box.log)</option>
                  <option value="mihomo" <?= ($active_core === "mihomo") ? "selected" : "" ?>>Mihomo Core (mihomo.log)</option>
                  <option value="xray" <?= ($active_core === "xray") ? "selected" : "" ?>>Xray Core (xray.log)</option>
                  <option value="xray-onering" <?= ($active_core === "xray-onering") ? "selected" : "" ?>>Xray Onering (xray-onering.log)</option>
                  <option value="meow" <?= ($active_core === "meow") ? "selected" : "" ?>>Meow Core (meow.log)</option>
                </select>
                <div class="form-check form-switch mb-0">
                  <input class="form-check-input" type="checkbox" id="autoRefreshLog" checked>
                  <label class="form-check-label small" for="autoRefreshLog">Auto (2s)</label>
                </div>
              </div>
            </div>
            <div class="d-flex justify-content-between align-items-center mb-2 gap-2 flex-wrap">
              <input type="text" id="filterInput" class="form-control form-control-sm" style="max-width: 260px;" placeholder="Filter (FATAL, ERROR, INFO)...">
              <div class="btn-group btn-group-sm">
                <button type="button" id="btnRefresh" class="btn btn-outline-secondary"><i class="fa fa-refresh me-1"></i>Refresh</button>
                <button type="button" id="btnCopy" class="btn btn-outline-secondary"><i class="fa fa-copy me-1"></i>Copy</button>
                <button type="button" id="btnClear" class="btn btn-outline-danger"><i class="fa fa-trash me-1"></i>Clear</button>
              </div>
            </div>
            <div class="log-viewer-box" id="logBox">Memuat log...</div>
          </div>
        </div>
      </div>
    </div>
    <?php include('footer.php'); ?>
  </div>
  <?php include("javascript.php"); ?>
  <script src="js/log.js?v=<?php echo filemtime(__DIR__ . '/js/log.js'); ?>"></script>
</body>

</html>
