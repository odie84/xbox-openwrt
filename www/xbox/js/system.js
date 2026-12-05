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
  const btnSaveBypass = document.getElementById('xbBtnSaveBypass');
  const hotplugSw = document.getElementById('xbHotplugSwitch');
  if (!btnUpdSb || !btnUpdMh || !btnSaveBypass || !hotplugSw) return;

  async function loadXbSysExtras() {
    try {
      const r1 = await fetch('api.php?action=core_info').then(r => r.json());
      if (r1.status === 'OK' && r1.data) {
        document.getElementById('xbCpuArch').textContent = r1.data.arch || '-';
        document.getElementById('xbVerSb').textContent = r1.data.singbox || '-';
        document.getElementById('xbVerMh').textContent = r1.data.mihomo || '-';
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
    } catch (e) {}
  }

  async function updateXbCore(core, btn) {
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa fa-spinner fa-spin me-1"></i> ...';
    try {
      const res = await fetch('api.php?action=update_core', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ core })
      }).then(r => r.json());
      const ok = res.status === 'OK';
      if (window.Swal) Swal.fire(ok ? 'Berhasil' : 'Gagal', res.data, ok ? 'success' : 'error');
      else alert(res.data);
      if (ok) await loadXbSysExtras();
    } catch (e) {
      alert('Gagal terhubung ke server');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  }

  btnUpdSb.addEventListener('click', function() { updateXbCore('sing-box', this); });
  btnUpdMh.addEventListener('click', function() { updateXbCore('mihomo', this); });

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

  loadXbSysExtras();
})();
