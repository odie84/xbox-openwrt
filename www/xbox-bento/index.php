<?php include("auth.php");
check_session(); ?>
<!doctype html>
<html lang="en">

<head>
  <?php $title = "Dashboard";
  include("head.php"); ?>
</head>

<body>
  <div id="app">
    <?php include('navbar.php'); ?>
    <div class="container">
      <div class="xb-bento-wrap">

        <!-- Header Ringkas -->
        <div class="d-flex justify-content-between align-items-center mb-3 px-1">
          <h5 class="fw-bold mb-0">Informasi Koneksi</h5>
        </div>
        <!-- BARIS 1: 5 Kartu Minimalis (Gaya Referensi) -->
        <!-- BARIS 1: 5 Kartu Minimalis -->
        <main class="grid-dashboard">
          <div class="card card-status">
            <div class="card-header">
              <span>Status</span>
              <svg class="xb-bento-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                <polyline points="9 12 11 14 15 10"></polyline>
              </svg>
            </div>
            <div class="card-body">
              <span class="status-badge text-capitalize" :class="{ 'status-ready': connection === 0, 'status-connecting': connection === 1, 'status-active': connection === 2, 'status-stopping': connection === 3 }">
                {{ connection === 2 ? 'Active' : (connection === 0 ? 'Inactive' : (connection === 1 ? 'Starting...' : 'Stopping...')) }}
              </span>
            </div>
          </div>

          <div class="card card-wan">
            <div class="card-header">
              <span>WAN IP</span>
              <a href="#" @click.prevent="getWanIp" class="text-decoration-none xb-bento-icon" :class="{ 'opacity-50': isCheckingIp }" title="Refresh IP">
                <svg :class="{ 'fa-spin': isCheckingIp }" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="23 4 23 10 17 10"></polyline>
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                </svg>
              </a>
            </div>
            <div class="card-body">
              <div class="xb-bento-val text-truncate" style="font-size: 1.08rem;" :title="wan_ip + ' ' + wan_country">{{ wan_ip }}</div>
            </div>
          </div>

          <div class="card card-latency">
            <div class="card-header">
              <span>Latency</span>
              <a href="#" @click.prevent="checkPing" class="text-decoration-none xb-bento-icon" :class="{ 'opacity-50': isPinging }" title="Tes Ping">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                </svg>
              </a>
            </div>
            <div class="card-body">
              <div class="xb-bento-val" style="font-size: 1.12rem;" :class="pingColor">{{ pingText }}</div>
            </div>
          </div>

          <div class="card card-provider">
            <div class="card-header">
              <span>Provider</span>
              <svg class="xb-bento-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <rect x="2" y="3" width="20" height="7" rx="2"></rect>
                <rect x="2" y="14" width="20" height="7" rx="2"></rect>
                <line x1="6" y1="6.5" x2="6.01" y2="6.5"></line>
                <line x1="6" y1="17.5" x2="6.01" y2="17.5"></line>
              </svg>
            </div>
            <div class="card-body">
              <div class="xb-bento-val text-truncate" style="font-size: 1.05rem;" :title="wan_isp">{{ wan_isp }}</div>
            </div>
          </div>

          <div class="xb-grid-3">
            <div class="card">
              <div class="card-header mb-2">
                <span>DNS Mode</span>
                <svg class="xb-bento-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="2" y1="12" x2="22" y2="12"></line>
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                </svg>
              </div>
              <div class="card-body">
                <div class="xb-bento-val text-truncate" :class="dns_mode === 'Fake-IP' ? 'text-warning' : 'text-success'">{{ dns_mode }}</div>
              </div>
            </div>

            <div class="card">
              <div class="card-header mb-2">
                <span>QUIC</span>
                <a href="#" id="xbBtnToggleQuic" class="xb-action-btn" :class="quic_status === 'Disabled' ? 'text-danger' : 'text-info'" title="Klik untuk Enable / Disable QUIC">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path>
                    <line x1="12" y1="2" x2="12" y2="12"></line>
                  </svg>
                </a>
              </div>
              <div class="card-body">
                <div id="xbQuicVal" class="xb-bento-val text-truncate" :class="quic_status === 'Disabled' ? 'text-danger' : 'text-info'">{{ quic_status }}</div>
              </div>
            </div>

            <div class="card">
              <div class="card-header mb-2">
                <span>IP Stack</span>
                <svg class="xb-bento-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="4" y="4" width="16" height="16" rx="2"></rect>
                  <line x1="4" y1="10" x2="20" y2="10"></line>
                  <line x1="10" y1="4" x2="10" y2="20"></line>
                </svg>
              </div>
              <div class="card-body">
                <div class="xb-bento-val text-truncate text-primary">{{ ip_stack }}</div>
              </div>
            </div>
          </div>
          <div class="card card-full card-traffic">
            <div class="card-header xb-log-header mb-0" data-bs-toggle="collapse" data-bs-target="#xbTrafficBody" aria-expanded="true" aria-controls="xbTrafficBody">
              <div class="d-flex align-items-center gap-2">
                <span class="fw-bold" style="color:var(--text-primary);"><i class="fa fa-bar-chart me-2"></i>Traffic Usage</span>
                <span class="small text-muted">({{ formatBytes((Number(total_data.tx) || 0) + (Number(total_data.rx) || 0)) }})</span>
              </div>
              <span class="xb-action-btn" title="Buka / Tutup Traffic Usage">
                <i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i>
              </span>
            </div>
            <div class="collapse show mt-2" id="xbTrafficBody">
              <div class="card-body">
                <div class="xb-bento-val">
                  {{ formatBytes((Number(total_data.tx) || 0) + (Number(total_data.rx) || 0)) }}
                  <span class="fw-normal text-muted" style="font-size: 0.85rem;">/ Session</span>
                </div>
                <div class="xb-traffic-track">
                  <div class="xb-bar-rx" :style="{ width: ((Number(total_data.rx) + Number(total_data.tx)) > 0 ? Math.round((Number(total_data.rx) / (Number(total_data.rx) + Number(total_data.tx))) * 100) : 0) + '%' }"></div>
                  <div class="xb-bar-tx" :style="{ width: ((Number(total_data.rx) + Number(total_data.tx)) > 0 ? Math.round((Number(total_data.tx) / (Number(total_data.rx) + Number(total_data.tx))) * 100) : 0) + '%' }"></div>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  <span class="xb-purple-pill">Download: {{ formatBytes(total_data.rx) }}</span>
                  <span class="xb-green-pill">Upload: {{ formatBytes(total_data.tx) }}</span>
                </div>
              </div>
            </div>
          </div>

        </main>

        <section class="content-area">
          <!-- 1. Service Control Dropdown Card -->
          <div class="card">
            <div class="card-header xb-log-header" data-bs-toggle="collapse" data-bs-target="#xbSvcCtrlBody" aria-expanded="true" aria-controls="xbSvcCtrlBody">
              <span class="fw-bold" style="color:var(--text-primary);"><i class="fa fa-sliders me-2"></i>Service Control</span>
              <span class="xb-action-btn" title="Buka / Tutup"><i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i></span>
            </div>
            <div class="collapse show mt-3" id="xbSvcCtrlBody">
              <div class="card-body">
                <form @submit.prevent="runXbox">
                  <div class="row g-2">
                    <div class="col-4">
                      <label class="form-label small text-muted mb-1">Core Engine</label>
                      <select class="form-select form-select-sm" v-model.number="config.mode" :disabled="status === true" required>
                        <option v-for="mode in sortedModes" :key="mode.value" :value="mode.value">{{ mode.name }}</option>
                      </select>
                    </div>
                    <div class="col-4">
                      <label class="form-label small text-muted mb-1">Network</label>
                      <select class="form-select form-select-sm" v-model="config.network_mode" :disabled="status === true" required>
                        <option value="tproxy">TProxy</option>
                        <option value="tun">TUN</option>
                        <option value="enhance">Enhance</option>
                        <option value="mixed">Mixed</option>
                        <option value="redirect">Redirect</option>
                      </select>
                    </div>
                    <div class="col-4">
                      <label class="form-label small text-muted mb-1">DNS Mode</label>
                      <select class="form-select form-select-sm" v-model="config.dns_mode" :disabled="status === true" required>
                        <option value="redir-host">Redir-Host</option>
                        <option value="fake-ip">Fake-IP</option>
                      </select>
                    </div>
                    <div class="col-12 mt-3">
                      <div class="d-flex gap-2">
                        <button type="submit" class="btn btn-sm w-100 fw-semibold py-2" :class="{ 'btn-danger': status, 'btn-success': !status }">
                          <i class="fa me-1" :class="status ? 'fa-stop-circle' : 'fa-play-circle'"></i> {{ statusText }} Service
                        </button>
                        <button type="button" @click="restartXbox" :disabled="!status" class="btn btn-sm fw-semibold px-3" :class="status ? 'btn-warning text-dark' : 'btn-outline-secondary'" title="Restart Service">
                          <i class="fa fa-refresh"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>

          <!-- 2. Active Profile Dropdown Card -->
          <div class="card">
            <div class="card-header xb-log-header" data-bs-toggle="collapse" data-bs-target="#xbActProfBody" aria-expanded="true" aria-controls="xbActProfBody">
              <span class="fw-bold" style="color:var(--text-primary);"><i class="fa fa-folder-open me-2"></i>Active Profile</span>
              <span class="xb-action-btn" title="Buka / Tutup"><i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i></span>
            </div>
            <div class="collapse show mt-3" id="xbActProfBody">
              <div class="card-body justify-content-between">
                <div>
                  <label class="form-label small text-muted mb-1">Profil ({{ config.mode === 1 ? 'Mihomo' : 'Sing-box' }})</label>
                  <select class="form-select form-select-sm" v-model="config.profile" :disabled="status === true">
                    <option v-for="p in config.profiles" :key="p" :value="p">{{ p }}</option>
                  </select>
                </div>
                <div class="xb-inner-row d-flex justify-content-between align-items-center mt-3">
                  <span class="small text-muted">Mode Aktif</span>
                  <span class="small fw-semibold text-uppercase">{{ config.network_mode }} • {{ config.dns_mode }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 3. System Log Dropdown Card (Kiri) -->
          <div class="card">
            <div class="card-header xb-log-header mb-0 d-flex justify-content-between align-items-center" data-bs-toggle="collapse" data-bs-target="#xbLiveLogBody" aria-expanded="true" aria-controls="xbLiveLogBody">
              <span class="fw-bold" style="color:var(--text-primary);"><i class="fa fa-terminal me-2"></i>System Log</span>
              <span class="xb-action-btn flex-shrink-0" title="Buka / Tutup"><i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i></span>
            </div>
            <div class="collapse show mt-2" id="xbLiveLogBody">
              <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
                <select id="xbDashLogSelect" class="form-select form-select-sm py-0 ps-2 pe-4" style="width:auto;font-size:0.78rem;height:26px;">
                  <option value="runs" selected>Service Log</option>
                  <option value="sing-box">Sing-box Log</option>
                  <option value="mihomo">Mihomo Log</option>
                </select>
                <a href="#" id="xbDashLogClear" @click.prevent="clearLog" class="btn btn-sm btn-outline-danger py-0 px-2 text-nowrap" style="font-size:0.78rem;">
                  <i class="fa fa-trash me-1"></i>Clear
                </a>
              </div>
              <pre id="xbDashLogBox" ref="log" v-html="formattedLog" class="form-control xbox-log-box" style="height:12.2rem !important;max-height:12.2rem !important;flex:1 1 auto;"></pre>
              <pre id="xbCustomLogBox" class="form-control xbox-log-box d-none" style="height:12.2rem !important;max-height:12.2rem !important;flex:1 1 auto;"></pre>
            </div>
          </div>

          <!-- 4. Menu & Tools Dropdown Card (Kanan) -->
          <div class="card">
            <div class="card-header xb-log-header" data-bs-toggle="collapse" data-bs-target="#xbMenuToolsBody" aria-expanded="true" aria-controls="xbMenuToolsBody">
              <span class="fw-bold" style="color:var(--text-primary);"><i class="fa fa-th-large me-2"></i>Menu &amp; Tools</span>
              <span class="xb-action-btn" title="Buka / Tutup"><i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i></span>
            </div>
            <div class="collapse show mt-3" id="xbMenuToolsBody">
              <div class="card-body">
                <div class="d-flex flex-column gap-2">
                  <a href="#xbColConfig" onclick="openFullCard('cardFullConfigConverter', 'xbFullConfigConverterBody', 'xbColConfig'); return false;" class="xb-inner-row d-flex justify-content-between align-items-center text-decoration-none text-reset">
                    <span class="small fw-semibold"><i class="fa fa-gear text-info me-2"></i>Config</span>
                    <i class="fa fa-angle-right text-muted"></i>
                  </a>
                  <a href="#xbColConverter" onclick="openFullCard('cardFullConfigConverter', 'xbFullConfigConverterBody', 'xbColConverter'); return false;" class="xb-inner-row d-flex justify-content-between align-items-center text-decoration-none text-reset">
                    <span class="small fw-semibold"><i class="fa fa-exchange text-primary me-2"></i>Converter</span>
                    <i class="fa fa-angle-right text-muted"></i>
                  </a>
                  <a href="yacd.php" class="xb-inner-row d-flex justify-content-between align-items-center text-decoration-none text-reset">
                    <span class="small fw-semibold"><i class="fa fa-dashboard text-warning me-2"></i>Yacd UI</span>
                    <i class="fa fa-angle-right text-muted"></i>
                  </a>
                  <a href="#cardFullSystem" onclick="openFullCard('cardFullSystem', 'xbFullSystemBody'); return false;" class="xb-inner-row d-flex justify-content-between align-items-center text-decoration-none text-reset">
                    <span class="small fw-semibold"><i class="fa fa-cogs text-success me-2"></i>System</span>
                    <i class="fa fa-angle-right text-muted"></i>
                  </a>
                  <a href="#cardFullAbout" onclick="openFullCard('cardFullAbout', 'xbFullAboutBody'); return false;" class="xb-inner-row d-flex justify-content-between align-items-center text-decoration-none text-reset">
                    <span class="small fw-semibold"><i class="fa fa-info-circle text-info me-2"></i>About</span>
                    <i class="fa fa-angle-right text-muted"></i>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- BARIS BAWAH: Kartu Full-Width Collapsible (Config & Converter) -->
        <div class="d-flex flex-column gap-3 mt-3">
          <!-- Kartu Full-Width Gabungan: Config Converter (Kiri) & Config Editor (Kanan) -->
          <div class="xb-bento-card" id="cardFullConfigConverter">
            <div class="d-flex justify-content-between align-items-center xb-log-header collapsed" data-bs-toggle="collapse" data-bs-target="#xbFullConfigConverterBody" aria-expanded="false" aria-controls="xbFullConfigConverterBody">
              <div class="d-flex align-items-center gap-2">
                <i class="fa fa-sliders text-primary"></i>
                <span class="fw-bold" style="color:var(--text-primary);">Converter &amp; Config Editor</span>
                <span class="small text-muted d-none d-md-inline">— Konversi Link/Sub (Kiri) &amp; Edit Profil JSON/YAML (Kanan)</span>
              </div>
              <span class="xb-action-btn" title="Buka / Tutup Converter & Config">
                <i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i>
              </span>
            </div>
            <div class="collapse mt-3" id="xbFullConfigConverterBody">
              <div class="row g-3">
                <div class="col-12 col-lg-6" id="xbColConverter">
                  <div class="d-flex justify-content-between align-items-center xb-log-header px-2 py-1 mb-2 rounded border" style="background:var(--code-bg);" data-bs-toggle="collapse" data-bs-target="#xbInnerConvBody" aria-expanded="true" aria-controls="xbInnerConvBody">
                    <span class="small fw-semibold" style="color:var(--text-primary);"><i class="fa fa-exchange text-primary me-1"></i> Config Converter</span>
                    <span class="xb-action-btn" style="width:24px;height:24px;" title="Lipat / Buka Converter">
                      <i class="fa fa-chevron-up xb-chevron" style="font-size:0.72rem;"></i>
                    </span>
                  </div>
                  <div class="collapse show" id="xbInnerConvBody">
                    <iframe class="xb-embed-frame" data-src="converter.php" style="height: 640px;"></iframe>
                  </div>
                </div>
                <div class="col-12 col-lg-6" id="xbColConfig">
                  <div class="d-flex justify-content-between align-items-center xb-log-header px-2 py-1 mb-2 rounded border" style="background:var(--code-bg);" data-bs-toggle="collapse" data-bs-target="#xbInnerCfgBody" aria-expanded="true" aria-controls="xbInnerCfgBody">
                    <span class="small fw-semibold" style="color:var(--text-primary);"><i class="fa fa-gear text-info me-1"></i> Config Editor</span>
                    <span class="xb-action-btn" style="width:24px;height:24px;" title="Lipat / Buka Config Editor">
                      <i class="fa fa-chevron-up xb-chevron" style="font-size:0.72rem;"></i>
                    </span>
                  </div>
                  <div class="collapse show" id="xbInnerCfgBody">
                    <iframe class="xb-embed-frame" data-src="config.php" style="height: 640px;"></iframe>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Kartu Full-Width 3: System Settings -->
          <div class="xb-bento-card" id="cardFullSystem">
            <div class="d-flex justify-content-between align-items-center xb-log-header collapsed" data-bs-toggle="collapse" data-bs-target="#xbFullSystemBody" aria-expanded="false" aria-controls="xbFullSystemBody">
              <div class="d-flex align-items-center gap-2">
                <i class="fa fa-cogs text-success"></i>
                <span class="fw-bold" style="color:var(--text-primary);">System Settings</span>
                <span class="small text-muted d-none d-sm-inline">— Core Updater, Bypass LAN, Password, Backup &amp; Hotplug</span>
              </div>
              <span class="xb-action-btn" title="Buka / Tutup System">
                <i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i>
              </span>
            </div>
            <div class="collapse mt-3" id="xbFullSystemBody">
              <iframe class="xb-embed-frame" data-src="system.php" style="height: 560px;"></iframe>
            </div>
          </div>

          <!-- Kartu Full-Width 4: About X-box -->
          <div class="xb-bento-card" id="cardFullAbout">
            <div class="d-flex justify-content-between align-items-center xb-log-header collapsed" data-bs-toggle="collapse" data-bs-target="#xbFullAboutBody" aria-expanded="false" aria-controls="xbFullAboutBody">
              <div class="d-flex align-items-center gap-2">
                <i class="fa fa-info-circle text-warning"></i>
                <span class="fw-bold" style="color:var(--text-primary);">About X-box</span>
                <span class="small text-muted d-none d-sm-inline">— Informasi proyek, protokol &amp; fitur</span>
              </div>
              <span class="xb-action-btn" title="Buka / Tutup About">
                <i class="fa fa-chevron-up xb-chevron" style="font-size:0.78rem;"></i>
              </span>
            </div>
            <div class="collapse mt-3" id="xbFullAboutBody">
              <iframe class="xb-embed-frame" data-src="about.php" style="height: 410px;"></iframe>
            </div>
          </div>
        </div>

        <!-- 3. Menu & Tools Dropdown Card -->
      </div>

    </div>
    <?php include('footer.php'); ?>
  </div>
  </div>
  <?php include("javascript.php"); ?>
  <script src="js/index.js?v=<?php echo filemtime(__DIR__ . "/js/index.js"); ?>"></script>
  <script src="js/dash-log.js?v=<?php echo filemtime(__DIR__ . '/js/dash-log.js'); ?>"></script>
  <script>
    function openFullCard(cardId, bodyId, targetId) {
      var cardEl = document.getElementById(cardId);
      var bodyEl = document.getElementById(bodyId);
      var targetEl = targetId ? document.getElementById(targetId) : null;
      if (!bodyEl || !window.bootstrap) return;

      var scrollToTarget = function() {
        if (targetEl) {
          var innerCol = targetEl.querySelector('.collapse');
          if (innerCol && !innerCol.classList.contains('show')) {
            bootstrap.Collapse.getOrCreateInstance(innerCol, { toggle: false }).show();
          }
        }
        var el = targetEl || cardEl;
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.style.borderRadius = '14px';
        el.classList.remove('xb-jump-highlight');
        void el.offsetWidth;
        el.classList.add('xb-jump-highlight');
        setTimeout(function() {
          el.classList.remove('xb-jump-highlight');
        }, 650);
      };

      if (bodyEl.classList.contains('show')) {
        scrollToTarget();
        return;
      }

      var done = false;
      var finish = function() {
        if (done) return;
        done = true;
        scrollToTarget();
      };

      bodyEl.addEventListener('shown.bs.collapse', function onShown() {
        bodyEl.removeEventListener('shown.bs.collapse', onShown);
        finish();
      });

      var inst = bootstrap.Collapse.getOrCreateInstance(bodyEl, { toggle: false });
      inst.show();
      setTimeout(finish, 380);
    }

    function triggerBlueHighlight(el) {
      if (!el) return;
      el.style.borderRadius = '14px';
      el.classList.remove('xb-jump-highlight');
      void el.offsetWidth;
      el.classList.add('xb-jump-highlight');
      if (el._xbHlTimer) clearTimeout(el._xbHlTimer);
      el._xbHlTimer = setTimeout(function() {
        el.classList.remove('xb-jump-highlight');
      }, 650);
    }

    ['show.bs.collapse', 'hide.bs.collapse'].forEach(function(evtName) {
      document.addEventListener(evtName, function(e) {
        if (!e.target || !e.target.closest) return;
        var card = e.target.closest('#xbColConverter, #xbColConfig, .card, .xb-bento-card');
        if (card) triggerBlueHighlight(card);

        if (evtName === 'show.bs.collapse' && e.target.querySelectorAll) {
          var frames = e.target.querySelectorAll('iframe.xb-embed-frame[data-src]');
          frames.forEach(function(fr) {
            var parentCol = fr.closest('.collapse');
            if (!parentCol || parentCol === e.target || parentCol.classList.contains('show')) {
              if (!fr.getAttribute('src') || fr.getAttribute('src') === 'about:blank') {
                fr.setAttribute('src', fr.getAttribute('data-src'));
              }
            }
          });
        }
      });
    });
  </script>
    document.addEventListener('hidden.bs.collapse', function(e) {
      if (!e.target || !e.target.querySelectorAll) return;
      var frames = e.target.querySelectorAll('iframe.xb-embed-frame[data-src]');
      frames.forEach(function(fr) {
        if (fr.getAttribute('src') && fr.getAttribute('src') !== 'about:blank') {
          fr.removeAttribute('src');
          fr.src = 'about:blank';
        }
      });
    });
  </script>
  <script id="xb-parent-mirror-router">
    window.addEventListener('message', function(ev) {
      if (!ev.data || ev.data.type !== 'xb-mirror-to-editor') return;
      var cfgFrame = document.querySelector('iframe.xb-embed-frame[data-src="config.php"]');
      if (!cfgFrame) return;
      if (!cfgFrame.getAttribute('src') || cfgFrame.getAttribute('src') === 'about:blank') {
        cfgFrame.setAttribute('src', cfgFrame.getAttribute('data-src'));
        cfgFrame.addEventListener('load', function onLoad() {
          cfgFrame.removeEventListener('load', onLoad);
          setTimeout(function() {
            if (cfgFrame.contentWindow) cfgFrame.contentWindow.postMessage(ev.data, '*');
          }, 400);
        });
      } else if (cfgFrame.contentWindow) {
        cfgFrame.contentWindow.postMessage(ev.data, '*');
      }
    });
  </script>
</body>

</html>