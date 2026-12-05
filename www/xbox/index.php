<?php include("auth.php");
check_session(); ?>
<?php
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
              <form @submit.prevent="runXbox">
                <div class="row g-2 align-items-end">
                  <div class="col-12 col-sm-4">
                    <label class="form-label small text-muted mb-1">Core</label>
                    <select class="form-select form-select-sm" v-model.number="config.mode" :disabled="status === true" required>
                      <option v-for="mode in sortedModes" :key="mode.value" :value="mode.value">{{ mode.name }}</option>
                    </select>
                  </div>
                  <div class="col-12 col-sm-4">
                    <label class="form-label small text-muted mb-1">Network Mode</label>
                    <select class="form-select form-select-sm" v-model="config.network_mode" :disabled="status === true" required>
                      <option value="tproxy">TProxy</option>
                      <option value="tun">TUN</option>
                      <option value="enhance">Enhance</option>
                      <option value="mixed">Mixed</option>
                      <option value="redirect">Redirect</option>
                    </select>
                  </div>
                  <div class="col-12 col-sm-4">
                    <label class="form-label small text-muted mb-1">DNS Mode</label>
                    <select class="form-select form-select-sm" v-model="config.dns_mode" :disabled="status === true" required>
                      <option value="redir-host">Redir-Host</option>
                      <option value="fake-ip">Fake-IP</option>
                    </select>
                  </div>
                  <div class="col-12 mt-3">
                    <div class="d-flex gap-2">
                      <button type="submit" class="btn btn-sm w-100 fw-semibold" :class="{ 'btn-danger': status, 'btn-primary': !status }">{{ statusText }}</button>
                      <button type="button" @click="restartXbox" :disabled="!status" class="btn btn-sm btn-outline-secondary fw-semibold px-3" title="Restart"><i class="fa fa-refresh"></i></button>
                    </div>
                  </div>
                </div>
              </form>

              <div class="row pb-1 pt-3">
                <div class="col-lg-6 col-md-6">
                  <div class="pb-1">
                    <span>Status: </span>
                    <span :class="{ 'text-secondary': connection === 0, 'text-warning': connection === 1, 'text-success': connection === 2, 'text-danger': connection === 3 }">{{ connectionText }}</span>
                    <span class="text-secondary" v-if="connection === 2">{{ connectedTime }}</span>
                  </div>
                  <div class="pb-1">
                    <span>WAN IP: </span><span class="text-secondary">{{ wan_ip }} {{ wan_country }}</span>
                    <a href="#" @click.prevent="getWanIp" class="ms-1 small text-primary" :class="{ 'disabled text-muted': isCheckingIp }">{{ isCheckingIp ? '[Checking...]' : '[Refresh]' }}</a>
                  </div>
                  <div class="pb-1">
                    <span>WAN ISP: </span><span class="text-secondary">{{ wan_isp }}</span>
                  </div>
                  <div class="pb-1">
                    <span>Latency: </span>
                    <span :class="pingColor" class="fw-semibold">{{ pingText }}</span>
                    <a href="#" @click.prevent="checkPing" class="ms-1 small text-primary" :class="{ 'disabled text-muted': isPinging }">{{ isPinging ? '[Testing...]' : '[Ping]' }}</a>
                  </div>
                </div>
                <div class="col-lg-6 col-md-6">
                  <div class="pb-1">
                    <span>Total Data Transmitted: </span><span class="text-secondary">{{ formatBytes(total_data.tx) }}</span>
                  </div>
                  <div class="pb-1">
                    <span>Total Data Received: </span><span class="text-secondary">{{ formatBytes(total_data.rx) }}</span>
                  </div>
                  <div class="pb-1">
                    <span>Log: </span><a href="#" @click.prevent="clearLog" class="text-danger medium">[ Clear Log ]</a>
                  </div>
                  <div class="pb-1 d-flex flex-wrap align-items-center gap-1">
                    <span>Mode: </span>
                    <span class="badge" :class="dns_mode === 'Fake-IP' ? 'bg-warning text-dark' : 'bg-success'">DNS: {{ dns_mode }}</span>
                    <span class="badge" :class="quic_status === 'Disabled' ? 'bg-danger' : 'bg-info text-dark'">QUIC: {{ quic_status }}</span>
                    <span class="badge bg-primary">{{ ip_stack }}</span>
                  </div>
                </div>
              </div>

              <div class="form-group my-auto pt-2">
                <pre ref="log" v-html="formattedLog" class="form-control xbox-log-box"></pre>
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