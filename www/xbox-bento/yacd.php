<?php
include("auth.php");
check_session();

$host = explode(':', $_SERVER['HTTP_HOST'])[0];
$port = '9090';
$secret = '';

// Baca active_core dari /etc/xbox/setting.ini (0 = sing-box, 1 = mihomo)
$iniFile = '/etc/xbox/setting.ini';
$mode = '0';
if (file_exists($iniFile)) {
    $ini = file_get_contents($iniFile);
    if (preg_match('/^\s*active_core\s*=\s*["\']?([01])["\']?/m', $ini, $m)) {
        $mode = $m[1];
    }
}

if ($mode === '1' && file_exists('/etc/xbox/mihomo/config.yaml')) {
    $yaml = file_get_contents('/etc/xbox/mihomo/config.yaml');
    if (preg_match('/^\s*external-controller\s*:\s*["\']?[^:\r\n]+:(\d+)["\']?/m', $yaml, $pm)) {
        $port = $pm[1];
    }
    if (preg_match('/^\s*secret\s*:\s*["\']?([^\r\n"\'#]+)["\']?/m', $yaml, $sm)) {
        $secret = trim($sm[1]);
    }
} elseif (file_exists('/etc/xbox/sing-box/config.json')) {
    $json = json_decode(file_get_contents('/etc/xbox/sing-box/config.json'), true);
    $ctrl = $json['experimental']['clash_api']['external_controller'] ?? '';
    if (preg_match('/:(\d+)$/', $ctrl, $pm)) {
        $port = $pm[1];
    }
    $secret = (string)($json['experimental']['clash_api']['secret'] ?? '');
}

$yacdUrl = "http://{$host}:{$port}/ui/#/home";
if ($secret !== '') {
    $yacdUrl = "http://{$host}:{$port}/ui/?secret=" . rawurlencode($secret) . "#/home";
}
?>
<!doctype html>
<html lang="en">
<head>
    <?php
        $title = "Yacd UI";
        include("head.php");
    ?>
    <style>
        html, body {
            height: 100%;
            margin: 0;
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }
        .xb-yacd-wrap {
            flex: 1 1 auto;
            position: relative;
            width: 100%;
            min-height: 0;
            padding: 0.65rem 0.75rem 0.75rem;
        }
        .xb-yacd-card {
            width: 100%;
            height: 100%;
            border-radius: 14px;
            overflow: hidden;
            border: 1px solid var(--card-border);
            background: var(--card-bg);
            box-shadow: var(--shadow);
            position: relative;
        }
        .yacd-frame {
            width: 100%;
            height: 100%;
            border: none;
            display: block;
            background: transparent;
        }
        .xb-yacd-offline {
            position: absolute;
            inset: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            padding: 1.5rem;
            background: var(--card-bg);
            color: var(--text-primary);
            z-index: 5;
        }
    </style>
</head>
<body>
    <?php include('navbar.php'); ?>
    <div class="container xb-bento-wrap xb-yacd-wrap">
        <div class="xb-yacd-card">
            <div id="xbYacdOffline" class="xb-yacd-offline d-none">
                <i class="fa fa-plug text-warning mb-2" style="font-size: 2rem;"></i>
                <h6 class="fw-bold mb-1">Yacd Controller Belum Aktif (Port <?php echo htmlspecialchars($port); ?>)</h6>
                <p class="small text-muted mb-3">Pastikan layanan X-box dalam keadaan <strong>Running</strong> atau buka langsung melalui tab baru.</p>
                <div class="d-flex gap-2">
                    <a href="index.php" class="btn btn-sm btn-primary px-3"><i class="fa fa-home me-1"></i>Kembali ke Dashboard</a>
                    <a href="<?php echo htmlspecialchars($yacdUrl); ?>" target="_blank" class="btn btn-sm btn-outline-secondary px-3"><i class="fa fa-external-link me-1"></i>Buka Tab Baru</a>
                </div>
            </div>
            <iframe
                id="xbYacdFrame"
                class="yacd-frame"
                src="<?php echo htmlspecialchars($yacdUrl); ?>"
                allowfullscreen>
            </iframe>
        </div>
    </div>
    <?php include("javascript.php"); ?>
    <script>
    (function() {
        var checkUrl = "http://<?php echo addslashes($host); ?>:<?php echo addslashes($port); ?>/version";
        fetch(checkUrl, { mode: 'no-cors' }).catch(function() {
            var off = document.getElementById('xbYacdOffline');
            if (off) off.classList.remove('d-none');
        });
    })();
    </script>
</body>
</html>
