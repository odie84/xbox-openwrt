const { createApp } = Vue;

createApp({
  data() {
    return {
      password: "",
      password_confirmation: "",
      selectedFile: null,
      isRestoring: false
    };
  },
  methods: {
    changePassword() {
      if (!this.password || !this.password.trim()) {
        return Swal.fire({
          icon: "warning",
          title: "Password Kosong",
          text: "Silakan masukkan password baru terlebih dahulu."
        });
      }
      if (this.password !== this.password_confirmation) {
        return Swal.fire({
          icon: "error",
          title: "Tidak Cocok",
          text: "Konfirmasi password tidak sama dengan password baru!"
        });
      }
      const params = new URLSearchParams();
      params.append("action", "change_password");
      params.append("password", this.password);
      params.append("password_confirmation", this.password_confirmation);

      axios.post("api.php", params).then((res) => {
        if (res.data && res.data.status === "OK") {
          Swal.fire({
            icon: "success",
            title: "Berhasil!",
            text: res.data.data || "Password berhasil diubah.",
            timer: 2000,
            showConfirmButton: false
          });
          this.password = "";
          this.password_confirmation = "";
        } else {
          Swal.fire({
            icon: "error",
            title: "Gagal",
            text: (res.data && res.data.data) || "Gagal mengubah password."
          });
        }
      }).catch(() => {
        Swal.fire({
          icon: "error",
          title: "Error",
          text: "Gagal terhubung ke server."
        });
      });
    },
    onFileSelected(e) {
      this.selectedFile = (e.target.files && e.target.files.length > 0) ? e.target.files[0] : null;
    },
    restoreBackup() {
      if (!this.selectedFile) return;
      Swal.fire({
        title: "Pulihkan Konfigurasi?",
        text: "Seluruh profil dan pengaturan saat ini akan ditimpa dengan isi file backup.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#ffc107",
        cancelButtonColor: "#6c757d",
        confirmButtonText: "Ya, Pulihkan!",
        cancelButtonText: "Batal"
      }).then((result) => {
        if (result.isConfirmed) {
          this.isRestoring = true;
          const fd = new FormData();
          fd.append("action", "restore_config");
          fd.append("backup_file", this.selectedFile);

          axios.post("api.php?action=restore_config", fd).then((res) => {
            this.isRestoring = false;
            if (res.data && res.data.status === "OK") {
              Swal.fire({
                icon: "success",
                title: "Restore Berhasil!",
                text: res.data.data,
                timer: 2200,
                showConfirmButton: false
              });
              this.selectedFile = null;
              if (this.$refs.backupFile) this.$refs.backupFile.value = "";
            } else {
              Swal.fire({
                icon: "error",
                title: "Restore Gagal",
                text: (res.data && res.data.data) || "File backup tidak valid."
              });
            }
          }).catch(() => {
            this.isRestoring = false;
            Swal.fire({ icon: "error", title: "Error", text: "Gagal mengunggah file backup." });
          });
        }
      });
    }
  }
}).mount("#app");

(function() {
  const btnUpdSb = document.getElementById('xbBtnUpdSb');
  const btnUpdMh = document.getElementById('xbBtnUpdMh');
  const btnUpdSbEbpf = document.getElementById('xbBtnUpdSbEbpf');
  const btnUpdXray = document.getElementById('xbBtnUpdXray');
  const btnUpdMeow = document.getElementById('xbBtnUpdMeow');
  const btnSaveBypass = document.getElementById('xbBtnSaveBypass');
  const hotplugSw = document.getElementById('xbHotplugSwitch');
  const watchdogSw = document.getElementById('xbWatchdogSwitch');
  if (!btnUpdSb || !btnUpdMh || !btnSaveBypass || !hotplugSw) return;

  const xbCoreState = {
    'sing-box': { cur: '-', lat: '', step: 'check', badgeId: 'xbLatSb', verId: 'xbVerSb', label: 'Sing-box', color: 'success' },
    'mihomo':        { cur: '-', lat: '', step: 'check', badgeId: 'xbLatMh',     verId: 'xbVerMh',     label: 'Mihomo',        color: 'primary' },
    'sing-box-ebpf': { cur: '-', lat: '', step: 'check', badgeId: 'xbLatSbEbpf', verId: 'xbVerSbEbpf', label: 'eBPF', color: 'warning' },
    'xray':          { cur: '-', lat: '', step: 'check', badgeId: 'xbLatXray',   verId: 'xbVerXray',   label: 'Xray',     color: 'info' },
    'meow':          { cur: '-', lat: '', step: 'check', badgeId: 'xbLatMeow',   verId: 'xbVerMeow',   label: 'Meow',   color: 'secondary' },
    'xray-onering':  { cur: '-', lat: '', step: 'check', badgeId: 'xbLatOnering', verId: 'xbVerOnering', label: 'Onering', color: 'danger' }
  };

  function normVer(v) {
    return String(v || '').trim().replace(/^v/i, '');
  }

  async function loadXbSysExtras() {
    try {
      const r1 = await fetch('api.php?action=core_info').then(r => r.json());
      if (r1.status === 'OK' && r1.data) {
        document.getElementById('xbCpuArch').textContent = r1.data.arch || '-';
        xbCoreState['sing-box'].cur = r1.data.singbox || '-';
        xbCoreState['mihomo'].cur = r1.data.mihomo || '-';
        document.getElementById('xbVerSb').textContent = xbCoreState['sing-box'].cur;
        document.getElementById('xbVerMh').textContent = xbCoreState['mihomo'].cur;
        xbCoreState['sing-box-ebpf'].cur = r1.data.singbox_ebpf || '-';
        if (document.getElementById('xbVerSbEbpf')) document.getElementById('xbVerSbEbpf').textContent = xbCoreState['sing-box-ebpf'].cur;
        xbCoreState['xray'].cur = r1.data.xray || '-';
        if (document.getElementById('xbVerXray')) document.getElementById('xbVerXray').textContent = xbCoreState['xray'].cur;
        xbCoreState['meow'].cur = r1.data.meow || '-';
        xbCoreState['xray-onering'].cur = r1.data.xray_onering || '-';
        if (document.getElementById('xbVerOnering')) document.getElementById('xbVerOnering').textContent = xbCoreState['xray-onering'].cur;
        if (document.getElementById('xbVerMeow')) document.getElementById('xbVerMeow').textContent = xbCoreState['meow'].cur;
      }
      const r2 = await fetch('api.php?action=get_bypass').then(r => r.json());
      if (r2.status === 'OK') document.getElementById('xbBypassIps').value = r2.data || '';
      const r3 = await fetch('api.php?action=get_hotplug').then(r => r.json());
      if (r3.status === 'OK') {
        const bg = document.getElementById('xbHotplugBadge');
        hotplugSw.checked = !!r3.data.enabled;
        bg.className = 'badge ms-1 ' + (hotplugSw.checked ? 'bg-success' : 'bg-secondary');
        bg.textContent = hotplugSw.checked ? 'Aktif' : 'Nonaktif';
      }
      if (watchdogSw) {
        const r4 = await fetch('api.php?action=get_watchdog').then(r => r.json());
        if (r4.status === 'OK') {
          const bgW = document.getElementById('xbWatchdogBadge');
          watchdogSw.checked = !!r4.data.enabled;
          bgW.className = 'badge ms-1 ' + (watchdogSw.checked ? 'bg-success' : 'bg-secondary');
          bgW.textContent = watchdogSw.checked ? 'Aktif' : 'Nonaktif';
        }
      }
    } catch (e) {}
  }

  async function handleCoreBtnClick(core, btn) {
    const st = xbCoreState[core];
    const badgeEl = document.getElementById(st.badgeId);

    // TAHAP 1: Cek versi terbaru saat tombol pertama kali diklik
    if (st.step === 'check') {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa fa-spinner fa-spin me-1"></i> Mengecek...';
      if (badgeEl) {
        badgeEl.className = 'badge bg-secondary bg-opacity-25 text-reset';
        badgeEl.textContent = 'Mengecek...';
      }

      try {
        const res = await fetch('api.php?action=core_latest').then(r => r.json());
        const lat = (res.status === 'OK' && res.data) ? (core === 'mihomo' ? res.data.mihomo : (core === 'sing-box-ebpf' ? res.data.singbox_ebpf : (core === 'xray' ? res.data.xray : (core === 'meow' ? res.data.meow : (core === 'xray-onering' ? res.data.xray_onering : res.data.singbox))))) : '';
        st.lat = lat || '';

        if (!st.lat) {
          if (badgeEl) {
            badgeEl.className = 'badge bg-danger bg-opacity-25 text-danger';
            badgeEl.textContent = 'Gagal cek';
          }
          btn.disabled = false;
          btn.innerHTML = '<i class="fa fa-refresh me-1"></i> Cek Ulang ' + st.label;
          if (window.Swal) Swal.fire('Gagal Mengecek', 'Tidak dapat terhubung ke GitHub untuk memeriksa versi ' + st.label + '.', 'error');
          return;
        }

        if (normVer(st.cur) !== '' && normVer(st.cur) !== '-' && normVer(st.cur) === normVer(st.lat)) {
          st.step = 'uptodate';
          if (badgeEl) {
            badgeEl.className = 'badge bg-success bg-opacity-25 text-success';
            badgeEl.innerHTML = '<i class="fa fa-check me-1"></i>Versi terbaru';
          }
          btn.disabled = false;
          btn.className = 'btn btn-outline-secondary btn-sm w-100 fw-semibold';
          btn.innerHTML = '<i class="fa fa-check-circle me-1"></i> ' + st.label + ' Terbaru';
          if (window.Swal) {
            Swal.fire({
              icon: 'info',
              title: st.label + ' Sudah Terbaru',
              text: 'Versi terpasang (' + st.cur + ') sudah merupakan rilis terbaru.',
              timer: 2200,
              showConfirmButton: false
            });
          }
        } else {
          st.step = 'update';
          if (badgeEl) {
            badgeEl.className = 'badge bg-warning text-dark';
            badgeEl.innerHTML = '<i class="fa fa-arrow-up me-1"></i>Baru: ' + st.lat;
          }
          btn.disabled = false;
          btn.className = 'btn btn-' + st.color + ' btn-sm w-100 fw-semibold';
          btn.innerHTML = '<i class="fa fa-arrow-circle-up me-1"></i> Update ' + st.label;
          if (window.Swal) {
            Swal.fire({
              icon: 'success',
              title: 'Update ' + st.label + ' Tersedia!',
              html: 'Versi saat ini: <b>' + st.cur + '</b><br>Versi terbaru: <b>' + st.lat + '</b><br><br>Klik tombol <b>Update ' + st.label + '</b> untuk memasang.',
              confirmButtonText: 'OK'
            });
          }
        }
      } catch (e) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa fa-search me-1"></i> Cek Update ' + st.label;
      }
      return;
    }

    // Jika sudah terbaru lalu diklik lagi, izinkan cek ulang
    if (st.step === 'uptodate') {
      st.step = 'check';
      return handleCoreBtnClick(core, btn);
    }

    // TAHAP 2: Jalankan proses update saat tombol berubah menjadi "Update Sing-box / Mihomo"
    if (st.step === 'update') {
      if (core === 'xray-onering') {
        const ok = (typeof Swal !== 'undefined')
          ? (await Swal.fire({
              title: 'Update Xray Onering?',
              text: 'Biner lama akan dicadangkan ke xray-onering.bak sebelum diperbarui ke ' + (st.lat || 'versi terbaru') + '.',
              icon: 'question',
              showCancelButton: true,
              confirmButtonText: 'Ya, Download & Pasang',
              cancelButtonText: 'Batal'
            })).isConfirmed
          : confirm('Download & pasang update Xray Onering ke ' + (st.lat || 'versi terbaru') + '?');
        if (!ok) return;
      }
      if (window.Swal) {
        const ask = await Swal.fire({
          title: 'Update ' + st.label + '?',
          html: '<div class="small text-start">Versi saat ini: <b>' + st.cur + '</b><br>Akan diperbarui ke: <b>' + st.lat + '</b><br><br>Unduhan diproses lewat <code>/tmp</code> dan layanan otomatis di-restart jika sedang berjalan.</div>',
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
        const res = await fetch('api.php?action=update_core', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ core })
        }).then(r => r.json());
        const ok = res.status === 'OK';
        if (window.Swal) Swal.fire(ok ? 'Berhasil' : 'Gagal', res.data, ok ? 'success' : 'error');
        else alert(res.data);

        if (ok) {
          await loadXbSysExtras();
          st.step = 'uptodate';
          if (badgeEl) {
            badgeEl.className = 'badge bg-success bg-opacity-25 text-success';
            badgeEl.innerHTML = '<i class="fa fa-check me-1"></i>Versi terbaru';
          }
          btn.className = 'btn btn-outline-secondary btn-sm w-100 fw-semibold';
          btn.innerHTML = '<i class="fa fa-check-circle me-1"></i> ' + st.label + ' Terbaru';
        } else {
          btn.innerHTML = '<i class="fa fa-arrow-circle-up me-1"></i> Update ' + st.label;
        }
      } catch (e) {
        btn.innerHTML = '<i class="fa fa-arrow-circle-up me-1"></i> Update ' + st.label;
        alert('Gagal terhubung ke server');
      } finally {
        btn.disabled = false;
      }
    }
  }

  btnUpdSb.addEventListener('click', function() { handleCoreBtnClick('sing-box', this); });
  btnUpdMh.addEventListener('click', function() { handleCoreBtnClick('mihomo', this); });
  const btnUpdOr = document.getElementById('xbBtnUpdOnering');
  if (btnUpdOr) btnUpdOr.addEventListener('click', function() { handleCoreBtnClick('xray-onering', this); });

  btnSaveBypass.addEventListener('click', async function() {
    const btn = this, orig = btn.innerHTML;
    btn.disabled = true;
    try {
      const res = await fetch('api.php?action=save_bypass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ips: document.getElementById('xbBypassIps').value })
      }).then(r => r.json());
      const ok = res.status === 'OK';
      if (window.Swal) Swal.fire(ok ? 'Tersimpan' : 'Gagal', res.data, ok ? 'success' : 'error');
      else alert(res.data);
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  if (watchdogSw) {
    watchdogSw.addEventListener('change', async function() {
      const sw = this, bg = document.getElementById('xbWatchdogBadge');
      sw.disabled = true;
      try {
        const res = await fetch('api.php?action=save_watchdog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: sw.checked })
        }).then(r => r.json());
        if (res.status === 'OK') {
          bg.className = 'badge ms-1 ' + (sw.checked ? 'bg-success' : 'bg-secondary');
          bg.textContent = sw.checked ? 'Aktif' : 'Nonaktif';
          if (window.Swal) Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res.data, showConfirmButton: false, timer: 2000 });
        }
      } finally { sw.disabled = false; }
    });
  }
  hotplugSw.addEventListener('change', async function() {
    const sw = this, bg = document.getElementById('xbHotplugBadge');
    sw.disabled = true;
    try {
      const res = await fetch('api.php?action=save_hotplug', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: sw.checked })
      }).then(r => r.json());
      const ok = res.status === 'OK';
      if (ok) {
        bg.className = 'badge ms-1 ' + (sw.checked ? 'bg-success' : 'bg-secondary');
        bg.textContent = sw.checked ? 'Aktif' : 'Nonaktif';
      }
      if (window.Swal) Swal.fire(ok ? 'Tersimpan' : 'Gagal', res.data, ok ? 'success' : 'error');
    } finally {
      sw.disabled = false;
    }
  });
  if (btnUpdSbEbpf) btnUpdSbEbpf.addEventListener('click', function() { handleCoreBtnClick('sing-box-ebpf', this); });
  if (btnUpdXray) btnUpdXray.addEventListener('click', function() { handleCoreBtnClick('xray', this); });
  if (btnUpdMeow) btnUpdMeow.addEventListener('click', function() { handleCoreBtnClick('meow', this); });

  loadXbSysExtras();
})();
