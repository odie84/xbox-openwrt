<?php
include("auth.php");
check_session();
?>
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
          <div class="card">
            <div class="card-header">
              <div class="text-center">
                <h4><i class="fa fa-home"></i> Home</h4>
              </div>
              <hr>
              <form id="xboxRunForm" @submit.prevent="runXbox">
                <div class="row g-2 align-items-end">
                  <div class="col-6 col-sm-3">
                    <label class="form-label small text-muted mb-1">Core</label>
                    <select class="form-select form-select-sm" v-model.number="config.mode" :disabled="status === true" required>
                      <option v-for="mode in sortedModes" :key="mode.value" :value="mode.value">{{ mode.name }}</option>
                    </select>
                  </div>
                  <div class="col-6 col-sm-3">
                    <label class="form-label small text-muted mb-1">Profile</label>
                    <select class="form-select form-select-sm" v-model="config.profile" :disabled="status === true" required>
                      <option v-for="prof in config.profiles" :key="prof" :value="prof">{{ prof }}</option>
                    </select>
                  </div>
                  <div class="col-6 col-sm-3">
                    <label class="form-label small text-muted mb-1">Network Mode</label>
                    <select class="form-select form-select-sm" v-model="config.network_mode" :disabled="status === true || [1, 4, 7].includes(Number(config.mode))" required>
                      <option value="redirect">Redirect</option>
                      <option value="tproxy">TProxy</option>
                      <option value="ebpf" v-if="[1, 4, 7].includes(Number(config.mode))">eBPF (Zero-NFT)</option>
                      <option value="tun">TUN (Policy)</option>
                      <option value="tun-auto">TUN (Auto-Route)</option>
                      <option value="enhance">Enhance</option>
                      <option value="mixed">Mixed</option>
                    </select>
                  </div>
                  <div class="col-6 col-sm-3">
                    <label class="form-label small text-muted mb-1">DNS Mode</label>
                    <select class="form-select form-select-sm" v-model="config.dns_mode" :disabled="status === true || [1, 4, 6, 7, 8].includes(Number(config.mode))" required>
                      <option value="fake-ip" v-if="![1, 4, 6, 7, 8].includes(Number(config.mode))">Fake-IP</option>
                      <option value="redir-host">Redir-Host</option>
                    </select>
                  </div>

                  <div class="col-12 mt-2">
                    <div class="d-flex flex-wrap gap-3 pt-1">
                      <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" id="swQuic" v-model="sysSwitches.disable_quic" @change="saveQuickSwitches" :disabled="status === true">
                        <label class="form-check-label small text-muted" for="swQuic">Block QUIC</label>
                      </div>
                      <div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" id="swIpv6" v-model="sysSwitches.ipv6" @change="saveQuickSwitches" :disabled="status === true">
                        <label class="form-check-label small text-muted" for="swIpv6">IPv6</label>
                      </div>
                      <div class="form-check form-switch mb-0" title="Blokir DoH publik (8.8.8.8, 1.1.1.1, dll) agar browser/HP memakai DNS router">
                        <input class="form-check-input" type="checkbox" id="swBlockDoh" v-model="sysSwitches.block_doh" @change="saveQuickSwitches" :disabled="status === true">
                        <label class="form-check-label small text-muted" for="swBlockDoh">Block Public DoH</label>
                      </div>
                      <div class="form-check form-switch mb-0" v-if="[1, 4, 7].includes(Number(config.mode))">
                        <input class="form-check-input" type="checkbox" id="swMhDns" v-model="sysSwitches.mihomo_dns_forward" @change="saveQuickSwitches" :disabled="status === true">
                        <label class="form-check-label small text-muted" for="swMhDns">Mihomo DNS Forward</label>
                      </div>
                    </div>
                  </div>
                </div>
              </form>

              <div class="row pb-1 pt-3 align-items-start">
                <div class="col-lg-6 col-md-6">
                  <div class="pb-1">
                    <span>Status: </span>
                    <span :class="{ 'text-secondary': connection === 0, 'text-warning': connection === 1, 'text-success': connection === 2, 'text-danger': connection === 3 }">{{ connectionText }}</span>
                    <span class="text-secondary" v-if="connection === 2">{{ connectedTime }}</span>
                  </div>
                  <div class="pb-1" v-if="connection === 2">
                    <span>Core RAM: </span><span :class="ramColor" class="fw-semibold">{{ ram_usage }}</span>
                  </div>
                  <div class="pb-1">
                    <span>WAN IP: </span><span class="text-secondary">{{ wan_ip }} {{ wan_country }}</span>
                    <a href="#" @click.prevent="getWanIp" class="ms-1 small text-primary" :class="{ 'disabled text-muted': isCheckingIp }">{{ isCheckingIp ? '[Checking...]' : 'Refresh' }}</a>
                  </div>
                  <div class="pb-1">
                    <span>WAN ISP: </span><span class="text-secondary">{{ wan_isp }}</span>
                  </div>
                  <div class="pb-1">
                    <span>Latency: </span>
                    <span :class="pingColor" class="fw-semibold">{{ pingText }}</span>
                    <a href="#" @click.prevent="checkPing" class="ms-1 small text-primary" :class="{ 'disabled text-muted': isPinging }">{{ isPinging ? '[Testing...]' : 'Ping' }}</a>
                  </div>
                </div>
                <div class="col-lg-6 col-md-6">
                  <div class="pb-1">
                    <span>Total Data Transmitted: </span><span class="text-secondary">{{ formatBytes(total_data.tx) }}</span>
                  </div>
                  <div class="pb-1">
                    <span>Total Data Received: </span><span class="text-secondary">{{ formatBytes(total_data.rx) }}</span>
                  </div>
                  <div class="pb-1 d-flex flex-wrap align-items-center gap-1">
                    <span>Mode: </span>
                    <span class="badge" :class="dns_mode === 'Fake-IP' ? 'bg-warning text-dark' : 'bg-success'">DNS: {{ dns_mode }}</span>
                    <span class="badge" :class="quic_status === 'Disabled' ? 'bg-danger' : 'bg-info text-dark'">QUIC: {{ quic_status }}</span>
                    <span class="badge bg-primary">{{ ip_stack }}</span>
                  </div>
                  <div class="pt-2 d-flex gap-2">
                    <button type="submit" form="xboxRunForm" class="btn btn-sm w-50 fw-semibold" :class="status ? 'btn-danger' : 'btn-primary'">
                      <i class="fa me-1" :class="status ? 'fa-stop-circle' : 'fa-play-circle'"></i>{{ statusText }}
                    </button>
                    <button type="button" @click="restartXbox" :disabled="!status || isRestarting" class="btn btn-sm w-50 fw-semibold" :class="status ? 'btn-outline-warning' : 'btn-outline-secondary'" title="Restart">
                      <i class="fa fa-refresh me-1" :class="{ 'fa-spin': isRestarting }"></i>Restart
                    </button>
                  </div>
                </div>
              </div>

              <hr class="my-3">
              <div class="pt-1">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <span class="small fw-semibold text-muted"><i class="fa fa-terminal me-1"></i>Logs</span>
                  <div class="form-check form-switch mb-0">
                    <input class="form-check-input" type="checkbox" id="autoRefreshLog" checked>
                    <label class="form-check-label small text-muted" for="autoRefreshLog">Auto (2s)</label>
                  </div>
                </div>
                <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
                  <select id="logSelect" class="form-select form-select-sm w-auto" style="min-width: 0; max-width: 62%;">
                                        <option value="runs" selected>Service Log</option>
                    <option value="sing-box">Sing-box Core</option>
                    <option value="sing-box-ebpf">Sing-box-ebpf Core</option>
                    <option value="sing-box-onering">Sing-box-onering Core</option>
                    <option value="mihomo">Mihomo Core</option>
                    <option value="mihomo-ebpf">Mihomo-ebpf Core</option>
                    <option value="mihomo-onering">Mihomo-onering Core</option>
                    <option value="xray">Xray Core</option>
                    <option value="xray-ebpf">Xray-ebpf Core</option>
                    <option value="xray-onering">Xray-onering Core</option>
                    <option value="meow">Meow Core</option>
                  </select>
                  <div class="btn-group btn-group-sm flex-shrink-0">
                    <button type="button" id="btnRefresh" class="btn btn-outline-secondary" title="Refresh"><i class="fa fa-refresh me-1"></i>Refresh</button>
                    <button type="button" id="btnCopy" class="btn btn-outline-secondary" title="Copy"><i class="fa fa-copy me-1"></i>Copy</button>
                    <button type="button" id="btnClear" class="btn btn-outline-danger" title="Clear"><i class="fa fa-trash me-1"></i>Clear</button>
                  </div>
                </div>
                <pre id="logBox" class="form-control xbox-log-box">Memuat log...</pre>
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
  <script src="js/log.js?v=<?php echo filemtime(__DIR__ . "/js/log.js"); ?>"></script>
</body>

</html>