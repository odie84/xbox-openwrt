<?php
include("auth.php");
check_session();

$SB_BIN = '/etc/xbox/bin/sing-box';
$MH_BIN = '/etc/xbox/bin/mihomo';
$SB_DIR = '/etc/xbox/sing-box/rules';
$MH_DIR = '/etc/xbox/mihomo/rule_providers';

function jsonRes($status, $msg, $extra = []) {
    header('Content-Type: application/json');
    echo json_encode(array_merge(['status' => $status, 'message' => $msg], $extra));
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    $action = $_POST['action'];

    if ($action === 'list_files') {
        $sbFiles = is_dir($SB_DIR) ? array_values(array_filter(scandir($SB_DIR), function($f) {
            return preg_match('/\.srs$/i', $f);
        })) : [];
        $mhFiles = is_dir($MH_DIR) ? array_values(array_filter(scandir($MH_DIR), function($f) {
            return preg_match('/\.mrs$/i', $f);
        })) : [];
        jsonRes('OK', 'Loaded', ['srs' => $sbFiles, 'mrs' => $mhFiles]);
    }

    if ($action === 'convert') {
        $direction  = $_POST['direction'] ?? 'srs2mrs';
        $behavior   = $_POST['behavior'] ?? 'domain';
        $saveLocal  = ($_POST['save_local'] ?? '0') === '1';
        $sourceType = $_POST['source_type'] ?? 'upload';

        if (!in_array($direction, ['srs2mrs', 'mrs2srs']) || !in_array($behavior, ['domain', 'ipcidr'])) {
            jsonRes('ERR', 'Parameter arah konversi atau tipe behavior tidak valid.');
        }

        $tmpId  = uniqid('rs_', true);
        $inExt  = ($direction === 'srs2mrs') ? 'srs' : 'mrs';
        $outExt = ($direction === 'srs2mrs') ? 'mrs' : 'srs';
        $tmpIn  = "/tmp/{$tmpId}.{$inExt}";
        $tmpOut = "/tmp/{$tmpId}.{$outExt}";
        $baseName = 'converted-ruleset';

        if ($sourceType === 'local') {
            $localFile = basename($_POST['local_file'] ?? '');
            $srcDir = ($direction === 'srs2mrs') ? $SB_DIR : $MH_DIR;
            $fullSrc = $srcDir . '/' . $localFile;
            if (!$localFile || !file_exists($fullSrc)) {
                jsonRes('ERR', 'File sumber lokal tidak ditemukan.');
            }
            copy($fullSrc, $tmpIn);
            $baseName = pathinfo($localFile, PATHINFO_FILENAME);
        } else {
            if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
                jsonRes('ERR', 'Gagal mengunggah file. Pastikan file dipilih dengan benar.');
            }
            move_uploaded_file($_FILES['file']['tmp_name'], $tmpIn);
            $baseName = pathinfo($_FILES['file']['name'], PATHINFO_FILENAME);
        }

        $customName = trim($_POST['output_name'] ?? '');
        if ($customName !== '') {
            $baseName = preg_replace('/[^a-zA-Z0-9._-]/', '_', pathinfo($customName, PATHINFO_FILENAME));
        }

        if ($direction === 'srs2mrs') {
            $tmpJson = "/tmp/{$tmpId}.json";
            $tmpTxt  = "/tmp/{$tmpId}.txt";
            exec(escapeshellarg($SB_BIN) . " rule-set decompile " . escapeshellarg($tmpIn) . " -o " . escapeshellarg($tmpJson) . " 2>&1", $out1, $ret1);
            if ($ret1 !== 0 || !file_exists($tmpJson)) {
                @unlink($tmpIn);
                jsonRes('ERR', 'Gagal decompile .srs: ' . implode("\n", $out1));
            }

            $data = json_decode(file_get_contents($tmpJson), true);
            $rules = $data['rules'] ?? [];
            $lines = [];
            foreach ($rules as $r) {
                if ($behavior === 'domain') {
                    if (!empty($r['domain'])) {
                        foreach ((array)$r['domain'] as $d) $lines[] = trim($d);
                    }
                    if (!empty($r['domain_suffix'])) {
                        foreach ((array)$r['domain_suffix'] as $ds) {
                            $ds = ltrim(trim($ds), '.');
                            if ($ds !== '') $lines[] = '+.' . $ds;
                        }
                    }
                } else {
                    if (!empty($r['ip_cidr'])) {
                        foreach ((array)$r['ip_cidr'] as $ip) $lines[] = trim($ip);
                    }
                }
            }
            $lines = array_unique(array_filter($lines));
            if (empty($lines)) {
                @unlink($tmpIn); @unlink($tmpJson);
                jsonRes('ERR', "Tidak ditemukan entri '{$behavior}' di dalam file .srs tersebut. Coba ubah Behavior.");
            }
            file_put_contents($tmpTxt, implode("\n", $lines) . "\n");

            exec(escapeshellarg($MH_BIN) . " convert-ruleset " . escapeshellarg($behavior) . " text " . escapeshellarg($tmpTxt) . " " . escapeshellarg($tmpOut) . " 2>&1", $out2, $ret2);
            @unlink($tmpIn); @unlink($tmpJson); @unlink($tmpTxt);
            if ($ret2 !== 0 || !file_exists($tmpOut)) {
                jsonRes('ERR', 'Gagal compile ke .mrs: ' . implode("\n", $out2));
            }
        } else {
            $tmpTxt  = "/tmp/{$tmpId}.txt";
            $tmpJson = "/tmp/{$tmpId}.json";
            exec(escapeshellarg($MH_BIN) . " convert-ruleset " . escapeshellarg($behavior) . " mrs " . escapeshellarg($tmpIn) . " " . escapeshellarg($tmpTxt) . " 2>&1", $out1, $ret1);
            if ($ret1 !== 0 || !file_exists($tmpTxt)) {
                @unlink($tmpIn);
                jsonRes('ERR', 'Gagal decompile .mrs (pastikan Behavior sesuai): ' . implode("\n", $out1));
            }

            $rawLines = file($tmpTxt, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            $ruleObj = [];
            if ($behavior === 'domain') {
                $domains = [];
                $suffixes = [];
                foreach ($rawLines as $line) {
                    $line = trim($line);
                    if ($line === '' || $line[0] === '#') continue;
                    if (strpos($line, '+.') === 0) {
                        $suffixes[] = '.' . substr($line, 2);
                    } elseif (strpos($line, '.') === 0) {
                        $suffixes[] = $line;
                    } else {
                        $domains[] = $line;
                    }
                }
                if (!empty($domains)) $ruleObj['domain'] = array_values(array_unique($domains));
                if (!empty($suffixes)) $ruleObj['domain_suffix'] = array_values(array_unique($suffixes));
            } else {
                $cidrs = [];
                foreach ($rawLines as $line) {
                    $line = trim($line);
                    if ($line !== '' && $line[0] !== '#') $cidrs[] = $line;
                }
                if (!empty($cidrs)) $ruleObj['ip_cidr'] = array_values(array_unique($cidrs));
            }

            if (empty($ruleObj)) {
                @unlink($tmpIn); @unlink($tmpTxt);
                jsonRes('ERR', 'Isi file .mrs kosong atau tidak sesuai dengan Behavior yang dipilih.');
            }

            $sbJson = json_encode(['version' => 2, 'rules' => [$ruleObj]], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
            file_put_contents($tmpJson, $sbJson);

            exec(escapeshellarg($SB_BIN) . " rule-set compile " . escapeshellarg($tmpJson) . " -o " . escapeshellarg($tmpOut) . " 2>&1", $out2, $ret2);
            @unlink($tmpIn); @unlink($tmpTxt); @unlink($tmpJson);
            if ($ret2 !== 0 || !file_exists($tmpOut)) {
                jsonRes('ERR', 'Gagal compile ke .srs: ' . implode("\n", $out2));
            }
        }

        $finalFileName = "{$baseName}.{$outExt}";
        $savedPath = '';
        if ($saveLocal) {
            $destDir = ($outExt === 'mrs') ? $MH_DIR : $SB_DIR;
            if (!is_dir($destDir)) @mkdir($destDir, 0755, true);
            $savedPath = $destDir . '/' . $finalFileName;
            copy($tmpOut, $savedPath);
        }

        $b64 = base64_encode(file_get_contents($tmpOut));
        $size = filesize($tmpOut);
        @unlink($tmpOut);

        jsonRes('OK', 'Konversi berhasil!', [
            'filename' => $finalFileName,
            'size'     => $size,
            'saved_to' => $savedPath,
            'base64'   => $b64
        ]);
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <?php
    $title = "Rule-Set Converter";
    include("head.php");
  ?>
</head>
<body>
  <div id="app">
    <?php include('navbar.php'); ?>
    <div class="container">
      <div class="row py-2">
        <div class="col-lg-8 col-md-12 mx-auto mt-3 mb-2">
          <div class="card">
            <div class="card-header">
              <div class="text-center">
                <h4><i class="fa fa-random"></i> Rule-Set Converter</h4>
              </div>
              <hr>

              <form onsubmit="event.preventDefault(); doConvert();">
                <div class="row g-2 align-items-end">
                  <div class="col-12 col-sm-4">
                    <label class="form-label small text-muted mb-1">Arah Konversi</label>
                    <select id="direction" class="form-select form-select-sm" onchange="onDirChange()">
                      <option value="srs2mrs">Sing-box (.srs) &rarr; Mihomo (.mrs)</option>
                      <option value="mrs2srs">Mihomo (.mrs) &rarr; Sing-box (.srs)</option>
                    </select>
                  </div>
                  <div class="col-12 col-sm-4">
                    <label class="form-label small text-muted mb-1">Behavior</label>
                    <select id="behavior" class="form-select form-select-sm">
                      <option value="domain">Domain (Geosite)</option>
                      <option value="ipcidr">IP-CIDR (GeoIP)</option>
                    </select>
                  </div>
                  <div class="col-12 col-sm-4">
                    <label class="form-label small text-muted mb-1">Sumber File</label>
                    <select id="sourceSelect" class="form-select form-select-sm" onchange="setSource(this.value)">
                      <option value="upload">Upload File</option>
                      <option value="local">Pilih dari Router</option>
                    </select>
                  </div>

                  <div class="col-12 col-sm-7 mt-2" id="boxUpload">
                    <label class="form-label small text-muted mb-1">File (.srs / .mrs)</label>
                    <input type="file" id="fileInput" class="form-control form-control-sm" accept=".srs,.mrs" />
                  </div>
                  <div class="col-12 col-sm-7 mt-2" id="boxLocal" style="display:none;">
                    <label class="form-label small text-muted mb-1">File Lokal Router</label>
                    <select id="localSelect" class="form-select form-select-sm"></select>
                  </div>

                  <div class="col-12 col-sm-5 mt-2">
                    <label class="form-label small text-muted mb-1">Nama Output (Opsional)</label>
                    <input type="text" id="outputName" class="form-control form-control-sm" placeholder="Ikuti nama asli" />
                  </div>

                  <div class="col-12 mt-2">
                    <div class="form-check">
                      <input class="form-check-input" type="checkbox" id="saveLocal" checked />
                      <label class="form-check-label small text-muted" for="saveLocal" id="saveHint">
                        Simpan otomatis ke <code>/etc/xbox/mihomo/rule_providers/</code>
                      </label>
                    </div>
                  </div>

                  <div class="col-12 mt-3">
                    <div class="d-flex gap-2">
                      <button type="submit" class="btn btn-sm btn-primary w-100 fw-semibold" id="convertBtn">
                        Convert Sekarang
                      </button>
                      <button type="button" onclick="resetForm()" class="btn btn-sm btn-outline-secondary fw-semibold px-3" title="Reset">
                        <i class="fa fa-refresh"></i>
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              <div id="alertBox" class="mt-3" style="display:none;"></div>
            </div>
          </div>
        </div>
      </div>
      <?php include('footer.php'); ?>
    </div>
  </div>

  <?php include("javascript.php"); ?>
  <script>
    let sourceType = 'upload';
    let localFiles = { srs: [], mrs: [] };

    async function loadLocalFiles() {
      const fd = new FormData();
      fd.append('action', 'list_files');
      const res = await fetch('ruleset.php', { method: 'POST', body: fd });
      const data = await res.json();
      if (data.status === 'OK') {
        localFiles = data;
        renderLocalDropdown();
      }
    }

    function renderLocalDropdown() {
      const dir = document.getElementById('direction').value;
      const list = dir === 'srs2mrs' ? localFiles.srs : localFiles.mrs;
      const sel = document.getElementById('localSelect');
      sel.innerHTML = list.length
        ? list.map(f => '<option value="' + f + '">' + f + '</option>').join('')
        : '<option value="">-- Tidak ada file ditemukan --</option>';
    }

    function onDirChange() {
      const dir = document.getElementById('direction').value;
      document.getElementById('saveHint').innerHTML = dir === 'srs2mrs'
        ? 'Simpan otomatis ke <code>/etc/xbox/mihomo/rule_providers/</code>'
        : 'Simpan otomatis ke <code>/etc/xbox/sing-box/rules/</code>';
      renderLocalDropdown();
    }

    function setSource(type) {
      sourceType = type;
      document.getElementById('boxUpload').style.display = type === 'upload' ? 'block' : 'none';
      document.getElementById('boxLocal').style.display = type === 'local' ? 'block' : 'none';
    }

    function resetForm() {
      document.getElementById('fileInput').value = '';
      document.getElementById('outputName').value = '';
      const box = document.getElementById('alertBox');
      box.style.display = 'none';
      box.innerHTML = '';
      loadLocalFiles();
    }

    async function doConvert() {
      const btn = document.getElementById('convertBtn');
      const box = document.getElementById('alertBox');
      box.style.display = 'none';
      box.innerHTML = '';

      const fd = new FormData();
      fd.append('action', 'convert');
      fd.append('direction', document.getElementById('direction').value);
      fd.append('behavior', document.getElementById('behavior').value);
      fd.append('source_type', sourceType);
      fd.append('output_name', document.getElementById('outputName').value);
      fd.append('save_local', document.getElementById('saveLocal').checked ? '1' : '0');

      if (sourceType === 'upload') {
        const file = document.getElementById('fileInput').files[0];
        if (!file) {
          box.style.display = 'block';
          box.className = 'alert alert-danger py-2 px-3 small mb-0 mt-3';
          box.textContent = 'Pilih file .srs atau .mrs terlebih dahulu.';
          return;
        }
        fd.append('file', file);
      } else {
        const lf = document.getElementById('localSelect').value;
        if (!lf) {
          box.style.display = 'block';
          box.className = 'alert alert-danger py-2 px-3 small mb-0 mt-3';
          box.textContent = 'Tidak ada file lokal yang dipilih.';
          return;
        }
        fd.append('local_file', lf);
      }

      btn.disabled = true;
      btn.textContent = 'Memproses...';

      try {
        const res = await fetch('ruleset.php', { method: 'POST', body: fd });
        const data = await res.json();
        box.style.display = 'block';
        if (data.status === 'OK') {
          const byteChars = atob(data.base64);
          const byteNums = new Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i);
          const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/octet-stream' });
          const url = URL.createObjectURL(blob);

          let msg = '<strong>Berhasil!</strong> File <b>' + data.filename + '</b> (' + data.size + ' bytes) siap.';
          if (data.saved_to) msg += '<br>Tersimpan ke: <code>' + data.saved_to + '</code>';
          msg += '<div class="mt-2"><a class="btn btn-sm btn-success fw-semibold" href="' + url + '" download="' + data.filename + '"><i class="fa fa-download me-1"></i> Download ' + data.filename + '</a></div>';
          box.className = 'alert alert-success py-2 px-3 small mb-0 mt-3';
          box.innerHTML = msg;
          loadLocalFiles();
        } else {
          box.className = 'alert alert-danger py-2 px-3 small mb-0 mt-3';
          box.textContent = data.message || 'Terjadi kesalahan saat konversi.';
        }
      } catch (e) {
        box.style.display = 'block';
        box.className = 'alert alert-danger py-2 px-3 small mb-0 mt-3';
        box.textContent = 'Gagal terhubung ke server: ' + e.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Convert Sekarang';
      }
    }

    loadLocalFiles();
  </script>
</body>
</html>
