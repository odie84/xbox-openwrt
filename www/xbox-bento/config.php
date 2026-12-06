<?php
include("auth.php");
check_session();
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "Configuration";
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
    .cfg-code-area {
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
              <form @submit.prevent="saveProfile">

                <!-- PENGATURAN CORE & JARINGAN -->
                <div class="row g-2 mb-2">
                  <div class="col-6 col-md-6">
                    <label class="form-label small text-muted mb-1">Active Core</label>
                    <select class="form-select form-select-sm" v-model="config.mode" @change="saveSystemSettings">
                      <option v-for="mode in config.modes" :key="mode.value" :value="mode.value">{{ mode.name }}</option>
                    </select>
                  </div>
                  <div class="col-6 col-md-6">
                    <label class="form-label small text-muted mb-1">Network Mode</label>
                    <select class="form-select form-select-sm" v-model="sys.network_mode" @change="saveSystemSettings">
                      <option value="tproxy">TProxy (Default)</option>
                      <option value="tun">TUN (Virtual Interface)</option>
                      <option value="enhance">Enhance (Redirect TCP + TProxy UDP)</option>
                      <option value="mixed">Mixed (Redirect TCP + TUN UDP)</option>
                      <option value="redirect">Redirect (TCP Only)</option>
                    </select>
                  </div>
                </div>
                <div class="mt-2"></div>

                <!-- SWITCH FITUR JARINGAN & STATUS DNS MODE -->
                <div class="bg-body-tertiary border rounded px-2 px-sm-3 py-2 mt-2 mb-2">
                  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="quicSwitch" v-model="sys.disable_quic" @change="saveSystemSettings">
                      <label class="form-check-label small text-nowrap" for="quicSwitch">No QUIC</label>
                    </div>
                    <div class="form-check form-switch mb-0">
                      <input class="form-check-input" type="checkbox" id="ipv6Switch" v-model="sys.ipv6" @change="saveSystemSettings">
                      <label class="form-check-label small text-nowrap" for="ipv6Switch">IPv6</label>
                    </div>
                    <div class="form-check form-switch mb-0" v-if="config.mode === 1">
                      <input class="form-check-input" type="checkbox" id="mihomoDnsSwitch" v-model="sys.mihomo_dns_forward" @change="saveSystemSettings">
                      <label class="form-check-label small text-nowrap" for="mihomoDnsSwitch">DNS Fwd</label>
                    </div>
                    <div class="d-flex align-items-center gap-1 ms-auto" v-if="detectedDnsMode">
                      <span class="small text-muted">DNS:</span>
                      <span class="badge" :class="detectedDnsMode === 'Fake-IP' ? 'bg-warning text-dark' : 'bg-success'">{{ detectedDnsMode }}</span>
                    </div>
                  </div>
                </div>

                <hr class="my-2">

                <!-- PEMILIHAN PROFIL & PINTASAN CONVERTER -->
                <div class="row g-2 mb-2">
                  <div class="col-md-6">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <label class="form-label small text-muted mb-0">Select Profile</label>
                    </div>
                    <div class="input-group input-group-sm">
                      <select class="form-select" v-model="config.selectedProfile" @change="loadProfileContent">
                        <option value="">-- Active Config --</option>
                        <option v-for="p in config.profiles" :key="p" :value="p">{{ p }}.{{ currentExt }}</option>
                      </select>
                      <button type="button" class="btn btn-outline-danger" @click="deleteProfile" :disabled="!config.selectedProfile || config.selectedProfile === 'default'" title="Hapus profil">
                        <i class="fa fa-trash"></i>
                      </button>
                    </div>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small text-muted mb-1">Save As Profile Name</label>
                    <div class="input-group input-group-sm">
                      <input type="text" class="form-control" v-model="config.profileName" placeholder="Nama profil (misal: vless-sg)">
                      <span class="input-group-text">.{{ currentExt }}</span>
                    </div>
                    <div class="form-text text-warning small mt-1" v-if="config.selectedProfile === 'default'">
                      <i class="fa fa-lock me-1"></i>Profil <strong>default</strong> dapat diedit langsung (tidak dapat dihapus).
                    </div>
                  </div>
                </div>

                <!-- EDITOR RAW CONFIGURATION -->
                <div class="mb-2">
                  <div class="d-flex justify-content-between align-items-center mb-2 gap-2">
                    <label class="form-label mb-0 fw-semibold">
                      <i class="fa fa-code me-1 text-primary"></i>Raw Configuration ({{ currentExt.toUpperCase() }})
                    </label>
                    <div class="btn-group btn-group-sm ms-auto flex-shrink-0">
                      <button type="button" class="btn btn-outline-secondary" @click="formatJson" v-if="currentExt === 'json'">
                        <i class="fa fa-indent me-1"></i>Format
                      </button>
                      <button type="button" class="btn btn-outline-secondary" @click="copyConfig">
                        <i class="fa fa-copy me-1"></i>Copy
                      </button>
                    </div>
                  </div>
                  <div id="ace-editor-config" class="ace-xbox-box"></div><textarea id="raw-editor-config" class="d-none" v-model="config.content"></textarea>
                </div>

                <!-- TOMBOL SIMPAN & PINTASAN -->
                <div class="d-flex justify-content-end gap-2">
                  <button type="submit" class="btn btn-sm btn-success px-4">
                    <i class="fa fa-check-circle me-1"></i>Save & Apply
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
      <?php include('footer.php'); ?>
    </div>
  </div>
  <?php include("javascript.php"); ?>
  <script src="js/config.js?v=<?php echo filemtime(__DIR__ . '/js/config.js'); ?>"></script>
  <script src="lib/ace/ace.js?v=3"></script>
  <script src="lib/ace/mode-yaml.js"></script>
  <script src="lib/ace/mode-json.js"></script>
  <script src="lib/ace/theme-nord_dark.js"></script>
  <script src="lib/ace/ace-init.js?v=<?php echo filemtime(__DIR__ . '/lib/ace/ace-init.js'); ?>"></script>
<script id="xb-cfg-mirror-receiver">
window.addEventListener('message', function(ev) {
  if (window.Swal && !window._xbSwalPatched) {
    window._xbSwalPatched = true;
    var origFire = Swal.fire.bind(Swal);
    Swal.fire = function() {
      if (window._xbSilentMirror) return Promise.resolve();
      return origFire.apply(null, arguments);
    };
  }
  if (!ev.data || ev.data.type !== 'xb-mirror-to-editor') return;
  var code = ev.data.code || '';
  if (!code) return;

  // Sesuaikan Active Core (Sing-box / Mihomo) secara senyap tanpa pop-up notifikasi ganda
  var coreSel = document.querySelector('select');
  if (coreSel && (coreSel.value === '0' || coreSel.value === '1')) {
    var targetVal = ev.data.core === 'mihomo' ? '1' : '0';
    if (coreSel.value !== targetVal) {
      window._xbSilentMirror = true;
      coreSel.value = targetVal;
      coreSel.dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(function() { window._xbSilentMirror = false; }, 1000);
    }
  }

  setTimeout(function() {
    var rawTa = document.getElementById('raw-editor-config');
    if (rawTa) {
      rawTa.value = code;
      rawTa.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (window.ace) {
      try {
        var ed = ace.edit('ace-editor-config');
        if (ed && ed.getValue() !== code) {
          ed.setValue(code, -1);
          ed.clearSelection();
        }
      } catch(e) {}
    }
  }, 120);
});
</script>
</body>

</html>