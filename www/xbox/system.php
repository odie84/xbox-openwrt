<?php
include("auth.php");
check_session();
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "System";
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
                <h4><i class="fa fa-sliders"></i> System</h4>
              </div>
              <hr>

              <div class="row g-3 pt-1">
                <!-- 1. CORE UPDATER -->
                <div class="col-12 col-md-6">
                  <div class="border rounded p-3 h-100 d-flex flex-column justify-content-between bg-body-tertiary">
                    <div>
                      <div class="d-flex justify-content-between align-items-center mb-2">
                        <h6 class="fw-semibold mb-0"><i class="fa fa-microchip text-success me-1"></i> Core Updater</h6>
                        <span id="xbCpuArch" class="badge bg-secondary">-</span>
                      </div>
                      <p class="text-muted small mb-2">Perbarui biner core resmi melalui <code>/tmp</code> tanpa membebani penyimpanan flash.</p>
                      <div class="small mb-3">
                        <div class="d-flex justify-content-between align-items-center py-1 border-bottom gap-2">
                          <span>Sing-box: <strong id="xbVerSb">Mengecek...</strong></span>
                          <span id="xbLatSb" class="badge bg-secondary bg-opacity-25 text-reset">Terpasang</span>
                        </div>
                        <div class="d-flex justify-content-between align-items-center py-1 border-bottom gap-2">
                          <span>Sing-box eBPF: <strong id="xbVerSbEbpf">Mengecek...</strong></span>
                          <span id="xbLatSbEbpf" class="badge bg-secondary bg-opacity-25 text-reset">Terpasang</span>
                        </div>
                        <div class="d-flex justify-content-between align-items-center py-1 border-bottom gap-2">
                          <span>Mihomo: <strong id="xbVerMh">Mengecek...</strong></span>
                          <span id="xbLatMh" class="badge bg-secondary bg-opacity-25 text-reset">Terpasang</span>
                        </div>
                        <div class="d-flex justify-content-between align-items-center py-1 border-bottom gap-2">
                          <span>Xray-core: <strong id="xbVerXray">Mengecek...</strong></span>
                          <span id="xbLatXray" class="badge bg-secondary bg-opacity-25 text-reset">Terpasang</span>
                        </div>
                        <div class="d-flex justify-content-between align-items-center py-1 gap-2">
                          <span>Meow (Rust): <strong id="xbVerMeow">Mengecek...</strong></span>
                          <span id="xbLatMeow" class="badge bg-secondary bg-opacity-25 text-reset">Terpasang</span>
                        </div>
                        <div class="d-flex justify-content-between align-items-center py-1 border-top gap-2">
                          <span>Xray Onering: <strong id="xbVerOnering">Mengecek...</strong></span>
                          <span id="xbLatOnering" class="badge bg-secondary bg-opacity-25 text-reset">Terpasang</span>
                        </div>
                      </div>
                    </div>
                    <div class="row g-2">
                      <div class="col-6">
                        <button type="button" id="xbBtnUpdSb" class="btn btn-outline-success btn-sm w-100 fw-semibold text-nowrap">
                          <i class="fa fa-search me-1"></i> Cek Sing-box
                        </button>
                      </div>
                      <div class="col-6">
                        <button type="button" id="xbBtnUpdMh" class="btn btn-outline-primary btn-sm w-100 fw-semibold text-nowrap">
                          <i class="fa fa-search me-1"></i> Cek Mihomo
                        </button>
                      </div>
                      <div class="col-6">
                        <button type="button" id="xbBtnUpdSbEbpf" class="btn btn-outline-warning btn-sm w-100 fw-semibold text-nowrap">
                          <i class="fa fa-search me-1"></i> Cek SB-eBPF
                        </button>
                      </div>
                      <div class="col-6">
                        <button type="button" id="xbBtnUpdXray" class="btn btn-outline-info btn-sm w-100 fw-semibold text-nowrap">
                          <i class="fa fa-search me-1"></i> Cek Xray
                        </button>
                      </div>
                      <div class="col-12">
                        <div class="d-flex gap-2">
                        <button type="button" id="xbBtnUpdMeow" class="btn btn-outline-secondary btn-sm w-100 fw-semibold text-nowrap">
                          <i class="fa fa-search me-1"></i> Cek Meow (Rust)
                        </button>
                        <button type="button" id="xbBtnUpdOnering" class="btn btn-outline-danger btn-sm w-100 fw-semibold text-nowrap">
                          <i class="fa fa-search me-1"></i> Cek Onering
                        </button>
                      </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 2. BYPASS PERANGKAT LAN -->
                <div class="col-12 col-md-6">
                  <div class="border rounded p-3 h-100 d-flex flex-column justify-content-between bg-body-tertiary">
                    <div>
                      <h6 class="fw-semibold mb-2"><i class="fa fa-shield text-info me-1"></i> Bypass Perangkat LAN</h6>
                      <p class="text-muted small mb-2">Daftar IP perangkat LAN (STB, CCTV, Konsol) langsung lewat ISP (1 IP per baris):</p>
                      <textarea id="xbBypassIps" rows="3" class="form-control form-control-sm mb-2" style="font-family: monospace;" placeholder="10.10.10.50&#10;10.10.10.51"></textarea>
                    </div>
                    <button type="button" id="xbBtnSaveBypass" class="btn btn-info text-dark btn-sm w-100 fw-semibold">
                      <i class="fa fa-check-circle me-1"></i> Simpan &amp; Terapkan Bypass
                    </button>
                  </div>
                </div>

                <!-- 3. CHANGE PASSWORD -->
                <div class="col-12 col-md-6">
                  <div class="border rounded p-3 h-100 d-flex flex-column justify-content-between bg-body-tertiary">
                    <form @submit.prevent="changePassword" class="d-flex flex-column justify-content-between h-100">
                      <div>
                        <h6 class="fw-semibold mb-2"><i class="fa fa-key text-primary me-1"></i> Change Password</h6>
                        <div class="mb-2">
                          <input type="text" autocomplete="off" style="-webkit-text-security: disc;" class="form-control form-control-sm" v-model="password" placeholder="Password baru (min. 4 karakter)" required>
                        </div>
                        <div class="mb-2">
                          <input type="text" autocomplete="off" style="-webkit-text-security: disc;" class="form-control form-control-sm" v-model="password_confirmation" placeholder="Konfirmasi password baru" required>
                        </div>
                      </div>
                      <button type="submit" class="btn btn-primary btn-sm w-100 fw-semibold">
                        <i class="fa fa-save me-1"></i> Change Password
                      </button>
                    </form>
                  </div>
                </div>

                <!-- 4. BACKUP & RESTORE -->
                <div class="col-12 col-md-6">
                  <div class="border rounded p-3 h-100 d-flex flex-column justify-content-between bg-body-tertiary">
                    <div>
                      <h6 class="fw-semibold mb-2"><i class="fa fa-archive text-warning me-1"></i> Backup &amp; Restore</h6>
                      <p class="text-muted small mb-2">Cadangkan atau pulihkan profil, <code>setting.ini</code>, dan sandi web (<code>.tar.gz</code>):</p>
                      <a href="api.php?action=backup_config" class="btn btn-success btn-sm w-100 fw-semibold mb-2">
                        <i class="fa fa-download me-1"></i> Download Backup (.tar.gz)
                      </a>
                    </div>
                    <div class="d-flex flex-column gap-2">
                      <input type="file" ref="backupFile" class="form-control form-control-sm" accept=".tar.gz,.tgz" @change="onFileSelected">
                      <button type="button" class="btn btn-warning btn-sm w-100 fw-semibold" @click="restoreBackup" :disabled="!selectedFile || isRestoring">
                        <i class="fa fa-upload me-1"></i> {{ isRestoring ? 'Merestore...' : 'Restore Backup' }}
                      </button>
                    </div>
                  </div>
                </div>

                <!-- 5. HOTPLUG AUTO-RENEW -->
                <div class="col-12 col-md-6">
                  <div class="border rounded p-3 h-100 d-flex align-items-center justify-content-between gap-2 bg-body-tertiary">
                    <div>
                      <h6 class="fw-semibold mb-1"><i class="fa fa-bolt text-success me-1"></i> Hotplug Auto-Renew <span id="xbHotplugBadge" class="badge bg-secondary ms-1">-</span></h6>
                      <p class="text-muted small mb-0">Segarkan firewall &amp; routing otomatis saat modem/WAN terhubung ulang.</p>
                    </div>
                    <div class="form-check form-switch m-0">
                      <input class="form-check-input" type="checkbox" role="switch" id="xbHotplugSwitch" style="width: 2.75rem; height: 1.4rem; cursor: pointer;">
                    </div>
                  </div>
                </div>

                <!-- 6. CONNECTION WATCHDOG -->
                <div class="col-12 col-md-6">
                  <div class="border rounded p-3 h-100 d-flex align-items-center justify-content-between gap-2 bg-body-tertiary">
                    <div>
                      <h6 class="fw-semibold mb-1"><i class="fa fa-heartbeat text-danger me-1"></i> Connection Watchdog <span id="xbWatchdogBadge" class="badge bg-secondary ms-1">-</span></h6>
                      <p class="text-muted small mb-0">Cek koneksi tiap 2 menit &amp; restart core otomatis jika internet macet 3x.</p>
                    </div>
                    <div class="form-check form-switch m-0">
                      <input class="form-check-input" type="checkbox" role="switch" id="xbWatchdogSwitch" style="width: 2.75rem; height: 1.4rem; cursor: pointer;">
                    </div>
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
  <script src="js/system.js?v=<?php echo filemtime(__DIR__ . '/js/system.js'); ?>"></script>
</body>

</html>
