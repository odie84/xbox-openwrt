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
  <style>.ace-xbox-box{width:100%;height:22rem;border-radius:0.375rem;border:1px solid rgba(255,255,255,0.15);}</style>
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
                <h4><i class="fa fa-gear"></i> Configuration</h4>
              </div>
              <hr>
              <form @submit.prevent="saveProfile">
                <!-- PENGATURAN CORE & JARINGAN -->
                <div class="row g-2 mb-3">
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

                <!-- SWITCH FITUR JARINGAN & STATUS DNS MODE -->
                <div class="bg-body-tertiary border rounded px-3 py-2 mb-3">
                  <div class="row g-2 align-items-center">
                    <div :class="config.mode === 1 ? 'col-6 col-md-3' : 'col-sm-6 col-md-4'">
                      <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" id="quicSwitch" v-model="sys.disable_quic" @change="saveSystemSettings">
                        <label class="form-check-label small" for="quicSwitch">Disable QUIC</label>
                      </div>
                    </div>
                    <div :class="config.mode === 1 ? 'col-6 col-md-3' : 'col-sm-6 col-md-4'">
                      <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" id="ipv6Switch" v-model="sys.ipv6" @change="saveSystemSettings">
                        <label class="form-check-label small" for="ipv6Switch">Enable IPv6</label>
                      </div>
                    </div>
                    <div :class="config.mode === 1 ? 'col-6 col-md-3' : 'col-sm-6 col-md-4'" v-if="detectedDnsMode">
                      <div class="d-flex align-items-center gap-1">
                        <span class="small text-muted">DNS:</span>
                        <span class="badge" :class="detectedDnsMode === 'Fake-IP' ? 'bg-warning text-dark' : 'bg-success'">{{ detectedDnsMode }}</span>
                      </div>
                    </div>
                    <div :class="config.mode === 1 ? 'col-6 col-md-3' : 'col-sm-6 col-md-4'" v-if="config.mode === 1">
                      <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" id="mihomoDnsSwitch" v-model="sys.mihomo_dns_forward" @change="saveSystemSettings">
                        <label class="form-check-label small" for="mihomoDnsSwitch">DNS Forward</label>
                      </div>
                    </div>
                  </div>
                </div>

                <hr class="my-3">

                <!-- PEMILIHAN PROFIL & PINTASAN CONVERTER -->
                <div class="row g-2 mb-3">
                  <div class="col-md-6">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <label class="form-label small text-muted mb-0">Select Profile</label>
                      <a href="converter.php" class="badge bg-primary text-decoration-none">
                        <i class="fa fa-plus me-1"></i>New via Converter
                      </a>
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
                      <input type="text" class="form-control" v-model="config.profileName" placeholder="Nama profil (misal: vless-sg)" >
                      <span class="input-group-text">.{{ currentExt }}</span>
                    </div>
                    <div class="form-text text-warning small mt-1" v-if="config.selectedProfile === 'default'">
                      <i class="fa fa-lock me-1"></i>Profil <strong>default</strong> dapat diedit langsung (tidak dapat dihapus).
                    </div>
                  </div>
                </div>

                <!-- EDITOR RAW CONFIGURATION -->
                <div class="mb-3">
                  <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                    <label class="form-label mb-0 fw-semibold">
                      <i class="fa fa-code me-1 text-primary"></i>Raw Configuration ({{ currentExt.toUpperCase() }})
                    </label>
                    <div class="btn-group btn-group-sm">
                      <button type="button" class="btn btn-outline-secondary" @click="formatJson" v-if="currentExt === 'json'">
                        <i class="fa fa-indent me-1"></i>Format
                      </button>
                      <button type="button" class="btn btn-outline-secondary" @click="copyConfig">
                        <i class="fa fa-copy me-1"></i>Copy
                      </button>
                    </div>
                  </div>
                  <div id="ace-editor-config" class="ace-xbox-box"></div><textarea id="raw-editor-config" class="d-none" v-model="config.content" ></textarea>
                </div>

                <!-- TOMBOL SIMPAN & PINTASAN -->
                <div class="d-flex justify-content-end gap-2">
                  <a href="converter.php" class="btn btn-sm btn-outline-primary px-3">
                    <i class="fa fa-exchange me-1"></i>Open Converter
                  </a>
                  <button type="submit" class="btn btn-sm btn-success px-4" >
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
</body>
</html>
