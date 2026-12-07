<?php include("auth.php");
check_session(); ?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "Home";
  include("head.php");
  ?>
</head>

<body>
  <div id="app">
    <?php include('navbar.php'); ?>
    <div class="container">
      <div class="row py-2">
        <div class="col-lg-8 col-md-12 mx-auto mt-3 mb-2">
          <div class="card shadow-sm">
            <div class="card-header py-2">
              <div class="d-flex justify-content-between align-items-center">
                <h5 class="mb-0 fw-bold"><i class="fa fa-home me-1 text-primary"></i> Home</h5>
                <span class="badge" :class="status ? 'bg-success' : 'bg-secondary'">
                  {{ status ? 'ACTIVE' : 'STANDBY' }}
                </span>
              </div>
            </div>
            <div class="card-body p-3">

              <!-- BARIS 1: 4 Kotak Status Utama -->
              <div class="row g-2 mb-2">
                <div class="col-6 col-md-3">
                  <div class="border rounded p-2 bg-body-tertiary h-100">
                    <div class="small text-muted mb-1"><i class="fa fa-plug me-1"></i>Status</div>
                    <div class="small fw-semibold">
                      <span :class="{ 'text-secondary': connection === 0, 'text-warning': connection === 1, 'text-success': connection === 2, 'text-danger': connection === 3 }">{{ connectionText }}</span>
                      <span class="text-secondary d-block" style="font-size: 0.72rem;" v-if="connection === 2">{{ connectedTime }}</span>
                    </div>
                  </div>
                </div>

                <div class="col-6 col-md-3">
                  <div class="border rounded p-2 bg-body-tertiary h-100">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <span class="small text-muted"><i class="fa fa-globe me-1"></i>WAN IP</span>
                      <button type="button" @click="getWanIp" :disabled="isCheckingIp" class="btn btn-link btn-sm p-0 text-primary text-decoration-none" title="Refresh WAN IP"><i class="fa fa-refresh" :class="{ 'fa-spin': isCheckingIp }"></i></button>
                    </div>
                    <div class="small fw-semibold">
                      <div class="text-truncate" :title="wan_ip">{{ wan_ip }}</div>
                      <div class="text-muted fw-normal text-truncate" style="font-size: 0.72rem;" v-if="wan_country" :title="wan_country">{{ wan_country }}</div>
                    </div>
                  </div>
                </div>

                <div class="col-6 col-md-3">
                  <div class="border rounded p-2 bg-body-tertiary h-100">
                    <div class="small text-muted mb-1"><i class="fa fa-building me-1"></i>WAN ISP</div>
                    <div class="small fw-semibold text-break lh-sm" :title="wan_isp">{{ wan_isp }}</div>
                  </div>
                </div>

                <div class="col-6 col-md-3">
                  <div class="border rounded p-2 bg-body-tertiary h-100">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <span class="small text-muted"><i class="fa fa-bolt me-1"></i>Latency</span>
                      <button type="button" @click="checkPing" :disabled="isPinging" class="btn btn-link btn-sm p-0 text-primary text-decoration-none" title="Test Latency"><i class="fa" :class="isPinging ? 'fa-spinner fa-spin' : 'fa-bolt'"></i></button>
                    </div>
                    <div class="small fw-semibold" :class="pingColor">{{ pingText }}</div>
                  </div>
                </div>
              </div>

              <!-- BARIS 2: Traffic Upload & Download (50:50 Seimbang) -->
              <div class="row g-2 mb-2">
                <div class="col-6">
                  <div class="border rounded p-2 px-3 bg-body-tertiary h-100 d-flex align-items-center justify-content-between">
                    <div>
                      <div class="small text-muted"><i class="fa fa-arrow-up text-info me-1"></i>Transmitted</div>
                      <div class="fw-bold small mt-1">{{ formatBytes(total_data.tx) }}</div>
                    </div>
                    <i class="fa fa-cloud-upload text-info opacity-50 fs-4"></i>
                  </div>
                </div>

                <div class="col-6">
                  <div class="border rounded p-2 px-3 bg-body-tertiary h-100 d-flex align-items-center justify-content-between">
                    <div>
                      <div class="small text-muted"><i class="fa fa-arrow-down text-success me-1"></i>Received</div>
                      <div class="fw-bold small mt-1">{{ formatBytes(total_data.rx) }}</div>
                    </div>
                    <i class="fa fa-cloud-download text-success opacity-50 fs-4"></i>
                  </div>
                </div>
              </div>

              <!-- BARIS 3: Active Mode Strip (Sejajar & Proporsional) -->
              <div class="border rounded p-2 px-3 bg-body-tertiary mb-3">
                <div class="small text-muted mb-2"><i class="fa fa-tags me-1"></i>Active Mode</div>
                <div class="d-flex flex-wrap gap-2">
                  <span class="badge bg-primary flex-fill py-2">
                    CORE: {{ config.mode === 1 ? 'MIHOMO' : 'SING-BOX' }}
                  </span>
                  <span class="badge bg-secondary flex-fill py-2">
                    NET: {{ (config.network_mode || 'tproxy').toUpperCase() }}
                  </span>
                  <span class="badge flex-fill py-2" :class="dns_mode === 'Fake-IP' ? 'bg-warning text-dark' : 'bg-success'">
                    DNS: {{ dns_mode }}
                  </span>
                  <span v-if="config.mode === 1" class="badge flex-fill py-2" :class="sysSwitches.mihomo_dns_forward ? 'bg-success' : 'bg-secondary'">
                    DNS FWD: {{ sysSwitches.mihomo_dns_forward ? 'ON' : 'OFF' }}
                  </span>
                  <span class="badge flex-fill py-2" :class="quic_status === 'Disabled' ? 'bg-danger' : 'bg-info text-dark'">
                    QUIC: {{ quic_status }}
                  </span>
                  <span class="badge bg-dark border flex-fill py-2">
                    {{ ip_stack }}
                  </span>
                </div>
              </div>

              <!-- BARIS 3: Core & Network Settings + Tombol Start (Kiri) & Service Log (Kanan) -->
              <div class="row g-3 mb-1 align-items-stretch">
                <div class="col-12 col-md-6 d-flex flex-column">
                  <label class="form-label small fw-semibold text-muted mb-1"><i class="fa fa-sliders me-1"></i>Core &amp; Network Settings</label>
                  <div class="border rounded p-3 bg-body-tertiary flex-grow-1 d-flex flex-column justify-content-between">

                    <div class="row g-2 mb-3">
                      <div class="col-12 col-sm-6">
                        <label class="form-label small text-muted mb-1">Active Core</label>
                        <select class="form-select form-select-sm" v-model.number="config.mode" :disabled="status === true" required>
                          <option v-for="mode in sortedModes" :key="mode.value" :value="mode.value">{{ mode.name }}</option>
                        </select>
                      </div>

                      <div class="col-12 col-sm-6">
                        <label class="form-label small text-muted mb-1">Network Mode</label>
                        <select class="form-select form-select-sm" v-model="config.network_mode" :disabled="status === true" required>
                          <option value="tproxy">TProxy (Default)</option>
                          <option value="tun">TUN (Virtual Interface)</option>
                          <option value="enhance">Enhance (Redirect TCP + TProxy UDP)</option>
                          <option value="mixed">Mixed (Redirect TCP + TUN UDP)</option>
                          <option value="redirect">Redirect (TCP Only)</option>
                        </select>
                      </div>

                      <div class="col-12 col-sm-6">
                        <label class="form-label small text-muted mb-1">Active Profile</label>
                        <select class="form-select form-select-sm" v-model="config.profile" :disabled="status === true">
                          <option v-for="p in config.profiles" :key="p" :value="p">{{ p }}</option>
                        </select>
                      </div>

                      <div class="col-12 col-sm-6">
                        <label class="form-label small text-muted mb-1">DNS Mode</label>
                        <select class="form-select form-select-sm" v-model="config.dns_mode" :disabled="status === true" required>
                          <option value="redir-host">Redir-Host</option>
                          <option value="fake-ip">Fake-IP</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <div class="border-top pt-2 d-flex flex-column gap-2">
                        <div class="form-check form-switch mb-0">
                          <input class="form-check-input" type="checkbox" id="idxQuicSwitch" v-model="sysSwitches.disable_quic" @change="saveQuickSwitches">
                          <label class="form-check-label small" for="idxQuicSwitch">Disable QUIC</label>
                        </div>
                        <div class="form-check form-switch mb-0">
                          <input class="form-check-input" type="checkbox" id="idxIpv6Switch" v-model="sysSwitches.ipv6" @change="saveQuickSwitches">
                          <label class="form-check-label small" for="idxIpv6Switch">Enable IPv6</label>
                        </div>
                        <div class="form-check form-switch mb-0" v-if="config.mode === 1">
                          <input class="form-check-input" type="checkbox" id="idxMihomoDnsSwitch" v-model="sysSwitches.mihomo_dns_forward" @change="saveQuickSwitches">
                          <label class="form-check-label small" for="idxMihomoDnsSwitch">DNS Forward (Mihomo)</label>
                        </div>
                      </div>

                      <div class="d-flex gap-2 border-top pt-3 mt-3">
                        <button type="button" @click="runXbox" class="btn btn-sm w-100 fw-semibold" :class="{ 'btn-danger': status, 'btn-primary': !status }">
                          <i class="fa me-1" :class="status ? 'fa-stop-circle' : 'fa-play-circle'"></i> {{ statusText }}
                        </button>
                        <button type="button" @click="restartXbox" :disabled="!status" class="btn btn-sm fw-semibold px-2" :class="status ? 'btn-warning text-dark' : 'btn-outline-secondary'" title="Restart Service">
                          <i class="fa fa-refresh"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="col-12 col-md-6 d-flex flex-column">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <label class="form-label small fw-semibold text-muted mb-0"><i class="fa fa-terminal me-1"></i>Service Log</label>
                    <button type="button" @click="clearLog" class="btn btn-link btn-sm p-0 text-danger text-decoration-none" title="Clear Log"><i class="fa fa-trash"></i></button>
                  </div>
                  <div class="position-relative flex-grow-1" style="min-height: 330px;">
                    <pre ref="log" v-html="formattedLog" class="form-control xbox-log-box mb-0" style="font-size: 0.71rem; line-height: 1.38; padding: 0.5rem 0.65rem; position: absolute; top: 0; bottom: 0; left: 0; right: 0; width: 100% !important; height: 100% !important; min-height: 100% !important; max-height: none !important; overflow-y: auto;"></pre>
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
  <script src="js/index.js?v=<?php echo filemtime(__DIR__ . "/js/index.js"); ?>"></script>
</body>

</html>