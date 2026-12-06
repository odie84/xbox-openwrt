<?php
include("auth.php");
check_session();

$ini = @file_get_contents('/etc/xbox/setting.ini') ?: '';
$active_net = 'tproxy';
if (preg_match('/^\s*network_mode\s*=\s*["\']?([^"\'\r\n#]+)["\']?/m', $ini, $m)) {
  $active_net = strtolower(trim($m[1]));
}
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "Config Converter";
  include("head.php");
  ?>
  <style>
    .ace-xbox-box {
      width: 100%;
      height: 22rem;
      border-radius: 0.375rem;
      border: 1px solid rgba(255, 255, 255, 0.15);
    }
  </style>
  <style>
    .conv-code-area {
      font-family: 'Menlo', 'Monaco', 'Consolas', monospace;
      font-size: 12.5px;
      line-height: 1.45;
    }

    .mode-pill {
      font-size: 0.78rem;
      letter-spacing: 0.4px;
      padding: 0.35em 0.75em;
    }
  </style>
</head>

<body>
  <div id="app">
    <?php include('navbar.php'); ?>
    <div class="container-fluid px-3 px-md-4">
      <div class="row py-2">
        <div class="col-lg-8 col-md-12 mx-auto mt-3">
          <div class="card">
            <div class="card-header">
              <!--<div class="text-center">
                <h4><i class="fa fa-exchange"></i> Converter</h4>
              </div>
              <hr> -->
              <div class="d-flex justify-content-between align-items-center mb-2 gap-2">
                <label class="form-label mb-0 fw-semibold text-truncate" title="Input (Links, Base64, URL, atau JSON/YAML)">
                  <i class="fa fa-link me-1 text-secondary"></i>Input Links / Sub
                </label>
                <div class="btn-group btn-group-sm ms-auto flex-shrink-0">
                  <button type="button" class="btn btn-outline-secondary" @click="pasteFromClipboard">
                    <i class="fa fa-clipboard me-1"></i>Paste
                  </button>
                  <button type="button" class="btn btn-outline-secondary" @click="pasteFromURL">
                    <i class="fa fa-globe me-1"></i>URL
                  </button>
                  <button type="button" class="btn btn-outline-secondary" @click="pasteFromFile">
                    <i class="fa fa-folder-open me-1"></i>File
                  </button>
                </div>
              </div>

              <div class="mb-1">
                <textarea class="form-control text-monospace conv-code-area" rows="2" ref="rawLinksInput" v-model="rawLinks" placeholder="Tempel link akun (vmess://, vless://, trojan://, ss://, hysteria2://), Base64, URL subscription, atau JSON Sing-box..."></textarea>
              </div>

              <div class="row g-2 mb-2" v-if="!isInputJson">
                <div class="col-6 col-md-3">
                  <label class="form-label small text-muted mb-1">Target Core</label>
                  <select class="form-select form-select-sm" v-model="targetCore">
                    <option value="sing-box">Sing-box (.json)</option>
                    <option value="mihomo">Mihomo (.yaml)</option>
                  </select>
                </div>
                <div class="col-6 col-md-3">
                  <label class="form-label small text-muted mb-1">Network Mode</label>
                  <select class="form-select form-select-sm" v-model="networkMode" @change="onNetworkModeChange">
                    <option value="tproxy">TProxy</option>
                    <option value="enhance">Enhance</option>
                    <option value="mixed">Mixed</option>
                    <option value="redirect">Redirect</option>
                    <option value="tun">TUN</option>
                  </select>
                </div>
                <div class="col-6 col-md-3">
                  <label class="form-label small text-muted mb-1">Output Mode</label>
                  <select class="form-select form-select-sm" v-model="outputMode">
                    <option value="full">Full Config (Ringan)</option>
                    <option value="rules">Full Config + Rules (Ads + Indo)</option>
                    <option value="multidns">Full Config Multi-DNS (Hosts + Region)</option>
                    <option value="outbound">Outbounds / Proxies Only</option>
                  </select>
                </div>
                <div class="col-6 col-md-3">
                  <label class="form-label small text-muted mb-1">DNS Mode</label>
                  <select class="form-select form-select-sm" v-model="singboxDnsMode" :disabled="outputMode === 'outbound'">
                    <option value="standard">Redir-Host</option>
                    <option value="fakeip">Fake-IP</option>
                  </select>
                </div>
              </div>
              <div class="row g-2 align-items-center mb-3">
                <div class="col-md-5" v-if="!isInputJson">
                  <div class="input-group input-group-sm">
                    <div class="input-group-text">
                      <input class="form-check-input mt-0 me-1" type="checkbox" id="customTagSwitch" v-model="enableCustomTag">
                      <label class="mb-0 small" for="customTagSwitch">Custom Tag</label>
                    </div>
                    <input type="text" class="form-control" v-model="customTagName" :disabled="!enableCustomTag" placeholder="Contoh: ID-Server">
                  </div>
                </div>
                <div :class="isInputJson ? 'col-12 d-flex justify-content-end gap-2' : 'col-md-7 d-flex justify-content-md-end gap-2'">
                  <button type="button" class="btn btn-sm btn-primary px-4" @click="convertConfig" :disabled="isConverting || !rawLinks.trim()">
                    <i class="fa fa-magic me-1"></i>{{ isConverting ? 'Processing...' : convertBtnLabel }}
                  </button>
                  <button type="button" class="btn btn-sm btn-outline-secondary" @click="clearAll" :disabled="!rawLinks && !jsonOutput">
                    <i class="fa fa-eraser me-1"></i>Clear
                  </button>
                </div>
              </div>

              <hr class="my-3">

              <div class="mb-2">
                <label class="form-label mb-1 fw-semibold d-block">
                  <i class="fa fa-code me-1 text-primary"></i>{{ resultTitle }}
                </label>
                <div class="form-group my-auto">
                  <div id="ace-converter-output" class="ace-xbox-box" style="height:18rem;"></div><textarea id="raw-converter-output" class="d-none" v-model="jsonOutput"></textarea>
                </div>
                <div class="d-flex justify-content-end mt-2">
                  <div class="btn-group btn-group-sm ms-auto flex-shrink-0">
                    <button type="button" class="btn btn-outline-secondary" @click="formatJson" :disabled="!jsonOutput || !isOutputJson">
                      <i class="fa fa-indent me-1"></i>Format
                    </button>
                    <button type="button" class="btn btn-outline-secondary" @click="copyToClipboard" :disabled="!jsonOutput">
                      <i class="fa fa-copy me-1"></i>Copy
                    </button>
                    <button type="button" class="btn btn-outline-primary" @click="downloadFile" :disabled="!jsonOutput">
                      <i class="fa fa-download me-1"></i>{{ downloadBtnLabel }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="pt-2 mb-2" v-if="isOutputJson || isOutputYaml">
                <label class="form-label small fw-semibold mb-2">
                  <i class="fa fa-save me-1 text-success"></i>Save Directly to {{ targetCore === 'mihomo' ? 'Mihomo' : 'Sing-box' }} Profile
                </label>
                <div class="row g-2 align-items-center">
                  <div class="col-12 col-sm-7 col-md-8">
                    <div class="input-group input-group-sm">
                      <input type="text" class="form-control" v-model="profileName" placeholder="Nama profil (misal: vless-sg)">
                      <span class="input-group-text">.{{ targetCore === 'mihomo' ? 'yaml' : 'json' }}</span>
                    </div>
                  </div>
                  <div class="col-12 col-sm-5 col-md-4">
                    <button type="button" class="btn btn-sm btn-success w-100 fw-semibold" @click="saveToProfile" :disabled="!jsonOutput">
                      <i class="fa fa-check-circle me-1"></i>Save &amp; Apply
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <?php include('footer.php'); ?>
    </div>
  </div>
  <?php include("javascript.php"); ?>
  <script src="js/converter.js?v=<?= filemtime(__DIR__ . '/js/converter.js') ?>"></script>
  <script src="lib/ace/ace.js?v=3"></script>
  <script src="lib/ace/mode-yaml.js"></script>
  <script src="lib/ace/mode-json.js"></script>
  <script src="lib/ace/theme-nord_dark.js"></script>
  <script src="lib/ace/ace-init.js?v=<?php echo filemtime(__DIR__ . '/lib/ace/ace-init.js'); ?>"></script>
<script id="xb-conv-mirror-bridge">
(function() {
  window.sendConvToEditor = function(manual) {
    var rawTa = document.getElementById('raw-converter-output');
    var code = rawTa ? rawTa.value : '';
    if (!code && window.ace) {
      try { code = ace.edit('ace-converter-output').getValue(); } catch(e) {}
    }
    if (!code || !code.trim()) return;

    var isYaml = /^\s*(mixed-port|port|proxies|proxy-groups|rules)\s*:/m.test(code) && !/^\s*\{/.test(code);
    var netSel = document.querySelector('select');
    var netMode = '';
    document.querySelectorAll('select').forEach(function(s) {
      if (s.value && /^(tproxy|enhance|mixed|redirect|tun)$/.test(s.value)) netMode = s.value;
    });

    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'xb-mirror-to-editor',
          code: code,
          core: isYaml ? 'mihomo' : 'sing-box',
          networkMode: netMode,
          manual: !!manual
        }, '*');
      }
    } catch(e) {}
  };

  var lastMirrored = '';
  setInterval(function() {
    var rawTa = document.getElementById('raw-converter-output');
    var val = rawTa ? rawTa.value : '';
    if (val && val.trim() && val !== lastMirrored) {
      lastMirrored = val;
      window.sendConvToEditor(false);
    } else if (!val) {
      lastMirrored = '';
    }
  }, 450);
})();
</script>
</body>

</html>