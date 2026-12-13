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
  <style id="xb-light-editor-fix">
    html:not([data-bs-theme="dark"]) body:not([data-bs-theme="dark"]):not(.dark-mode) .ace-xbox-box,
    html:not([data-bs-theme="dark"]) body:not([data-bs-theme="dark"]):not(.dark-mode) .ace_editor:not(.ace_dark),
    html:not([data-bs-theme="dark"]) body:not([data-bs-theme="dark"]):not(.dark-mode) textarea.form-control {
      background-color: #e8ecf1 !important;
      color: #1e293b !important;
      border-color: #cbd5e1 !important;
    }

    html:not([data-bs-theme="dark"]) body:not([data-bs-theme="dark"]):not(.dark-mode) .ace_editor:not(.ace_dark) .ace_gutter {
      background-color: #dce2e9 !important;
      color: #475569 !important;
      border-right: 1px solid #cbd5e1 !important;
    }

    html:not([data-bs-theme="dark"]) body:not([data-bs-theme="dark"]):not(.dark-mode) .ace_editor:not(.ace_dark) .ace_marker-layer .ace_active-line,
    html:not([data-bs-theme="dark"]) body:not([data-bs-theme="dark"]):not(.dark-mode) .ace_editor:not(.ace_dark) .ace_gutter-active-line {
      background-color: rgba(148, 163, 184, 0.25) !important;
    }
  </style>
</head>

<body>
  <div id="app">
    <?php include('navbar.php'); ?>
    <div class="container">
      <div class="row py-2">
        <div class="col-lg-8 col-md-12 mx-auto mt-3">
          <div class="card">
            <div class="card-header">
              <div class="text-center">
                <h4><i class="fa fa-sliders"></i> Configuration &amp; Converter</h4>
              </div>
              <hr>
              <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                <label class="form-label mb-0 fw-semibold">
                  <i class="fa fa-link me-1 text-secondary"></i>Input (Links, Base64, URL, atau JSON/YAML)
                </label>
                <div class="btn-group btn-group-sm">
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

              <div class="mb-3">
                <textarea class="form-control text-monospace conv-code-area" rows="2" ref="rawLinksInput" v-model="rawLinks" placeholder="Tempel link akun (vmess://, vless://, trojan://, ss://, hysteria2://), Base64, URL subscription, atau JSON Sing-box..."></textarea>
              </div>

              <div class="row g-2 mb-3" v-if="!isInputJson">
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
                    <option value="tun">TUN (Policy)</option>
                    <option value="tun-auto">TUN (Auto-Route)</option>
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
                <div class="col-12 col-md-6" v-if="!isInputJson">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="customTagSwitch" v-model="enableCustomTag">
                      <label class="form-check-label small text-muted" for="customTagSwitch">Custom Tag</label>
                    </div>
                  </div>
                  <input type="text" class="form-control form-control-sm" v-model="customTagName" :disabled="!enableCustomTag" placeholder="Contoh: ID-Server">
                </div>
                <div class="col-12 col-md-6" v-if="!isInputJson">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="customSniSwitch" v-model="enableCustomSni">
                      <label class="form-check-label small text-muted" for="customSniSwitch">Custom SNI / Bug</label>
                    </div>
                    <div class="form-check form-switch mb-0" title="Mode Wildcard: server = bug, SNI & Host = bug.domain-akun">
                      <input class="form-check-input" type="checkbox" id="syncSniHostSwitch" v-model="syncSniToHost" :disabled="!enableCustomSni">
                      <label class="form-check-label small text-muted" for="syncSniHostSwitch">Wildcard</label>
                    </div>
                  </div>
                  <input type="text" class="form-control form-control-sm" v-model="customSniName" :disabled="!enableCustomSni" placeholder="Contoh: https://domain.com">
                </div>
              </div>

              <hr class="my-3">

              <div class="mb-3">
                <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                  <label class="form-label mb-0 fw-semibold">
                    <i class="fa fa-code me-1 text-primary"></i>{{ resultTitle }}
                  </label>
                  <div class="btn-group btn-group-sm">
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
                <div class="form-group my-auto pt-2">
                  <div id="ace-converter-output" class="ace-xbox-box" style="height:18rem;"></div><textarea id="raw-converter-output" class="d-none" v-model="jsonOutput"></textarea>
                </div>
              </div>

              <div class="d-flex justify-content-end gap-2 mb-3">
                <button type="button" class="btn btn-sm btn-outline-secondary" @click="clearAll" :disabled="!rawLinks && !jsonOutput">
                  <i class="fa fa-eraser me-1"></i>Clear
                </button>
                <button type="button" class="btn btn-sm btn-primary px-4" @click="convertConfig" :disabled="isConverting || !rawLinks.trim()">
                  <i class="fa fa-magic me-1"></i>{{ isConverting ? 'Processing...' : convertBtnLabel }}
                </button>
              </div>
              <div class="row g-2 pt-2 mb-2 align-items-end">
                <div class="col-md-5">
                  <label class="form-label small fw-semibold mb-1">
                    <i class="fa fa-folder-open me-1 text-primary"></i>Edit / Hapus Profil ({{ targetCore === 'mihomo' ? 'Mihomo' : 'Sing-box' }})
                  </label>
                  <div class="input-group input-group-sm">
                    <select class="form-select" v-model="selectedExistingProfile" @change="loadProfileToEditor">
                      <option value="" disabled v-if="existingProfiles.length === 0">-- Belum ada profil --</option>
                      <option v-for="p in existingProfiles" :key="p" :value="p">{{ p }}.{{ targetCore === 'mihomo' ? 'yaml' : 'json' }}</option>
                    </select>
                    <button type="button" class="btn btn-outline-danger" @click="deleteExistingProfile" :disabled="!selectedExistingProfile || selectedExistingProfile === 'default'" title="Hapus profil">
                      <i class="fa fa-trash"></i>
                    </button>
                  </div>
                </div>
                <div class="col-md-7">
                  <label class="form-label small fw-semibold mb-1">
                    <i class="fa fa-save me-1 text-success"></i>Save Directly to {{ targetCore === 'mihomo' ? 'Mihomo' : 'Sing-box' }} Profile
                  </label>
                  <div class="input-group input-group-sm">
                    <input type="text" class="form-control" v-model="profileName" placeholder="Nama profil (contoh: vless-sg)">
                    <span class="input-group-text">.{{ targetCore === 'mihomo' ? 'yaml' : 'json' }}</span>
                    <button type="button" class="btn btn-success px-3" @click="saveToProfile" :disabled="!jsonOutput">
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
  <script src="js/converter.js?v=<?php echo filemtime(__DIR__ . '/js/converter.js') ?>"></script>
  <script src="lib/ace/ace.js?v=3"></script>
  <script src="lib/ace/mode-yaml.js"></script>
  <script src="lib/ace/mode-json.js"></script>
  <script src="lib/ace/theme-nord_dark.js"></script>
  <script src="lib/ace/ace-init.js?v=<?php echo filemtime(__DIR__ . '/lib/ace/ace-init.js'); ?>"></script>
</body>

</html>
