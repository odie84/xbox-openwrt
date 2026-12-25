<?php
include("auth.php");
check_session();

$ini = @file_get_contents('/etc/xbox/setting.ini') ?: '';
$active_net = 'tproxy';
if (preg_match('/^\s*network_mode\s*=\s*["\']?([^"\'\r\n#]+)["\']?/m', $ini, $m)) {
  $active_net = strtolower(trim($m[1]));
  // keep ebpf active
}
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "Config Converter";
  include("head.php");
  ?>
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
                <textarea class="form-control text-monospace conv-code-area" rows="2" ref="rawLinksInput" v-model="rawLinks" placeholder="Tempel link akun (vmess, vless, trojan, ss, ssr, hysteria/hy2, tuic, anytls, wireguard, socks5, http), Base64, URL sub, atau JSON..."></textarea>
              </div>

              <div class="row g-2 mb-3" v-if="!isInputJson">
                <div class="col-6 col-md-3">
                  <label class="form-label small text-muted mb-1">Target Core</label>
                                    <select class="form-select form-select-sm" v-model="targetCore" @change="onTargetCoreChange">
                    <option value="sing-box">Sing-box (.json)</option>
                    <option value="sing-box-ebpf">Sing-box-ebpf (.json)</option>
                    <option value="sing-box-onering">Sing-box-onering (.json)</option>
                    <option value="mihomo">Mihomo (.yaml)</option>
                    <option value="mihomo-ebpf">Mihomo-ebpf (.yaml)</option>
                    <option value="mihomo-onering">Mihomo-onering (.yaml)</option>
                    <option value="xray">Xray (.json)</option>
                    <option value="xray-ebpf">Xray-ebpf (.json)</option>
                    <option value="xray-onering">Xray-onering (.json)</option>
                    <option value="meow">Meow Rust (.yaml)</option>
                  </select>
                </div>
                <div class="col-6 col-md-3">
                  <label class="form-label small text-muted mb-1">Network Mode</label>
                  <select class="form-select form-select-sm" v-model="networkMode" @change="onNetworkModeChange">
                    <option value="tproxy">TProxy</option>
                    <option value="ebpf">eBPF (Zero-NFT)</option>
                    <option value="enhance">Enhance</option>
                    <option value="mixed">Mixed</option>
                    <option value="redirect">Redirect</option>
                    <option value="tun" :disabled="targetCore.startsWith('xray')">TUN (Policy)</option>
                    <option value="tun-auto" :disabled="targetCore.startsWith('xray')">TUN (Auto-Route)</option>
                  </select>
                </div>
                <div class="col-6 col-md-3">
                  <label class="form-label small text-muted mb-1">Output Mode</label>
                  <select class="form-select form-select-sm" v-model="outputMode">
                    <option value="full">Full Config</option>
                    <option value="rules">Full Config Rules</option>
                    <option value="multidns">Full Config Multi-DNS</option>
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
                    <div class="d-flex align-items-center gap-3">
                      <div class="form-check form-switch mb-0" title="Mode Wildcard: server = bug, SNI & Host = bug.domain-akun">
                        <input class="form-check-input" type="checkbox" id="syncSniHostSwitch" v-model="syncSniToHost" @change="syncSniToHost && (enableOnering = false)" :disabled="!enableCustomSni || targetCore.endsWith('-onering')">
                        <label class="form-check-label small text-muted" for="syncSniHostSwitch">Wildcard</label>
                      </div>
                      <div class="form-check form-switch mb-0" title="Mode Xray-Onering: server = bug, SNI = onering:host-asli:bug">
                        <input class="form-check-input" type="checkbox" id="oneringSwitch" v-model="enableOnering" @change="enableOnering && (syncSniToHost = false)" :disabled="!enableCustomSni">
                        <label class="form-check-label small text-muted" for="oneringSwitch">Onering</label>
                      </div>
                    </div>
                  </div>
                  <input type="text" class="form-control form-control-sm" :class="{ 'border-warning': (targetCore.endsWith('-onering') || enableOnering) && !customSniName.trim() }" v-model="customSniName" :disabled="!enableCustomSni" placeholder="Contoh: support.zoom.us">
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
                <button type="button" class="btn btn-sm btn-outline-info" @click="reverseToLinks" :disabled="isConverting || (!rawLinks.trim() && !jsonOutput.trim())" title="Ekstrak JSON/YAML menjadi link akun (vmess/vless/trojan/ss/hy2/tuic/wg)">
                  <i class="fa fa-exchange me-1"></i>Reverse to Links
                </button>
                <button type="button" class="btn btn-sm btn-primary px-4" @click="convertConfig" :disabled="isConverting || !rawLinks.trim()">
                  <i class="fa fa-magic me-1"></i>{{ isConverting ? 'Processing...' : convertBtnLabel }}
                </button>
              </div>
              <div class="row g-2 pt-2 mb-2 align-items-end">
                <div class="col-md-5">
                  <label class="form-label small fw-semibold mb-1">
                    <i class="fa fa-folder-open me-1 text-primary"></i>Edit / Hapus Profil ({{ targetCore.charAt(0).toUpperCase() + targetCore.slice(1) }})
                  </label>
                  <div class="input-group input-group-sm">
                    <select class="form-select" v-model="selectedExistingProfile" @change="loadProfileToEditor">
                      <option value="" disabled v-if="existingProfiles.length === 0">-- Belum ada profil --</option>
                      <option v-for="p in existingProfiles" :key="p" :value="p">{{ p }}.{{ (targetCore.startsWith('mihomo') || targetCore === 'meow') ? 'yaml' : 'json' }}</option>
                    </select>
                    <button type="button" class="btn btn-outline-danger" @click="deleteExistingProfile" :disabled="!selectedExistingProfile || selectedExistingProfile === 'default'" title="Hapus profil">
                      <i class="fa fa-trash"></i>
                    </button>
                  </div>
                </div>
                <div class="col-md-7">
                  <label class="form-label small fw-semibold mb-1">
                    <i class="fa fa-save me-1 text-success"></i>Save Directly to {{ targetCore.charAt(0).toUpperCase() + targetCore.slice(1) }} Profile
                  </label>
                  <div class="input-group input-group-sm">
                    <input type="text" class="form-control" v-model="profileName" placeholder="Nama profil (contoh: vless-sg)">
                    <span class="input-group-text">.{{ (targetCore.startsWith('mihomo') || targetCore === 'meow') ? 'yaml' : 'json' }}</span>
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
  <script>
    window.XBOX_ACTIVE_NET = <?php echo json_encode($active_net); ?>;
  </script>
  <script src="js/converter.js?v=<?php echo @filemtime(__DIR__ . '/js/converter.js') ?: '1'; ?>"></script>
  <script src="lib/ace/ace.js?v=3"></script>
  <script src="lib/ace/mode-yaml.js"></script>
  <script src="lib/ace/mode-json.js"></script>
  <script src="lib/ace/theme-nord_dark.js"></script>
  <script src="lib/ace/ace-init.js?v=<?php echo @filemtime(__DIR__ . '/lib/ace/ace-init.js') ?: '1'; ?>"></script>
</body>

</html>
