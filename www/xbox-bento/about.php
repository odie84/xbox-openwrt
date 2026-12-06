<?php
include('auth.php');
check_session();
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "About";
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
                <h4><i class="fa fa-info-circle"></i> About X-box</h4>
              </div>
            </div>
            <div class="card-body px-3 px-md-4">
              <p>
                <strong>X-box</strong> is a lightweight web control panel for internet tunneling on OpenWrt, powered by <strong>Sing-box</strong> and <strong>Mihomo</strong> cores.
              </p>
              <span class="fw-semibold">Supported protocols &amp; features:</span>
              <ul class="m-2">
                <li>VLESS, VMess, Trojan, Shadowsocks, Hysteria2, TUIC, and WireGuard</li>
                <li>Multi-core engine: Sing-box (JSON) &amp; Mihomo (YAML)</li>
                <li>Atomic nftables firewall modes: TProxy, Redirect, TUN, and Enhance</li>
                <li>Built-in Link &amp; Subscription Converter with Profile Manager</li>
                <li>One-click Core Updater &amp; Per-Device LAN Bypass</li>
              </ul>
              <hr>
              <div class="border rounded p-3 mb-3 bg-light bg-opacity-50">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <div class="small fw-semibold">
                      <i class="fa fa-code-fork text-primary me-1"></i> Versi X-box: <strong id="xbAppCurVer">v0.1.0-r7</strong>
                      <span id="xbAppLatBadge" class="badge bg-secondary bg-opacity-25 text-reset ms-1">Terpasang</span>
                    </div>
                    <div class="small text-muted">Pembaruan Web UI &amp; skrip langsung dari GitHub (profil VPN &amp; pengaturan tetap aman).</div>
                  </div>
                  <button type="button" id="xbBtnUpdApp" class="btn btn-outline-primary btn-sm fw-semibold px-3">
                    <i class="fa fa-search me-1"></i> Cek Update X-box
                  </button>
                </div>
              </div>
              <div class="d-flex justify-content-between align-items-center small text-muted">
                <span>Repo: <a href="https://github.com" target="_blank" class="text-decoration-none">odie84/xbox-openwrt</a></span>
                <a href="https://github.com" target="_blank" class="text-decoration-none">Report bug</a>
              </div>
            </div>
          </div>
        </div>
      </div>
      <?php include('footer.php'); ?>
    </div>
  </div>
  <?php include("javascript.php"); ?>
  <script id="xb-app-updater-js">
  (function() {
    const btn = document.getElementById('xbBtnUpdApp');
    const curEl = document.getElementById('xbAppCurVer');
    const badgeEl = document.getElementById('xbAppLatBadge');
    if (!btn || !curEl || !badgeEl) return;

    const state = { cur: 'v0.1.0-r7', lat: '', step: 'check' };
    const norm = v => String(v || '').trim().replace(/^v/i, '');

    fetch('api.php?action=xbox_version_info').then(r => r.json()).then(res => {
      if (res.status === 'OK' && res.data && res.data.current) {
        state.cur = res.data.current;
        curEl.textContent = state.cur;
      }
    }).catch(() => {});

    btn.addEventListener('click', async function() {
      if (state.step === 'check' || state.step === 'uptodate') {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa fa-spinner fa-spin me-1"></i> Mengecek...';
        badgeEl.className = 'badge bg-secondary bg-opacity-25 text-reset ms-1';
        badgeEl.textContent = 'Mengecek...';

        try {
          const res = await fetch('api.php?action=xbox_latest').then(r => r.json());
          state.lat = (res.status === 'OK' && res.data && res.data.latest) ? res.data.latest : '';

          if (!state.lat) {
            badgeEl.className = 'badge bg-danger bg-opacity-25 text-danger ms-1';
            badgeEl.textContent = 'Gagal cek';
            btn.disabled = false;
            btn.innerHTML = '<i class="fa fa-refresh me-1"></i> Cek Ulang X-box';
            if (window.Swal) Swal.fire('Gagal Mengecek', 'Tidak dapat terhubung ke GitHub Releases.', 'error');
            return;
          }

          if (norm(state.cur) === norm(state.lat)) {
            state.step = 'uptodate';
            badgeEl.className = 'badge bg-success bg-opacity-25 text-success ms-1';
            badgeEl.innerHTML = '<i class="fa fa-check me-1"></i>Versi terbaru';
            btn.disabled = false;
            btn.className = 'btn btn-outline-secondary btn-sm fw-semibold px-3';
            btn.innerHTML = '<i class="fa fa-check-circle me-1"></i> X-box Terbaru';
            if (window.Swal) {
              Swal.fire({
                icon: 'info',
                title: 'X-box Sudah Terbaru',
                text: 'Versi terpasang (' + state.cur + ') sudah merupakan rilis terbaru.',
                timer: 2200,
                showConfirmButton: false
              });
            }
          } else {
            state.step = 'update';
            badgeEl.className = 'badge bg-warning text-dark ms-1';
            badgeEl.innerHTML = '<i class="fa fa-arrow-up me-1"></i>Baru: ' + state.lat;
            btn.disabled = false;
            btn.className = 'btn btn-success btn-sm fw-semibold px-3';
            btn.innerHTML = '<i class="fa fa-arrow-circle-up me-1"></i> Update X-box';
            if (window.Swal) {
              Swal.fire({
                icon: 'success',
                title: 'Update X-box Tersedia!',
                html: 'Versi saat ini: <b>' + state.cur + '</b><br>Versi terbaru: <b>' + state.lat + '</b><br><br>Klik tombol <b>Update X-box</b> untuk memperbarui.',
                confirmButtonText: 'OK'
              });
            }
          }
        } catch (e) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fa fa-search me-1"></i> Cek Update X-box';
        }
        return;
      }

      if (state.step === 'update') {
        if (window.Swal) {
          const ask = await Swal.fire({
            title: 'Update X-box ke ' + state.lat + '?',
            html: '<div class="small text-start">Versi saat ini: <b>' + state.cur + '</b><br>Versi baru: <b>' + state.lat + '</b><br><br>Profil VPN, <code>setting.ini</code>, dan biner core Anda <b>tidak akan dihapus</b>.</div>',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Ya, Update Sekarang',
            cancelButtonText: 'Batal'
          });
          if (!ask.isConfirmed) return;
        }

        btn.disabled = true;
        btn.innerHTML = '<i class="fa fa-spinner fa-spin me-1"></i> Mengunduh...';
        try {
          const res = await fetch('api.php?action=update_xbox', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ version: state.lat })
          }).then(r => r.json());

          if (res.status === 'OK') {
            if (window.Swal) {
              await Swal.fire({ icon: 'success', title: 'Update Berhasil!', text: res.data, timer: 2000, showConfirmButton: false });
            }
            if (window.top) window.top.location.reload();
            else window.location.reload();
          } else {
            if (window.Swal) Swal.fire('Gagal Update', res.data || 'Terjadi kesalahan saat update.', 'error');
            btn.disabled = false;
            btn.innerHTML = '<i class="fa fa-arrow-circle-up me-1"></i> Update X-box';
          }
        } catch (e) {
          btn.disabled = false;
          btn.innerHTML = '<i class="fa fa-arrow-circle-up me-1"></i> Update X-box';
        }
      }
    });
  })();
  </script>
</body>

</html>
