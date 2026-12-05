(function() {
  const sel = document.getElementById('xbDashLogSelect');
  const vueBox = document.getElementById('xbDashLogBox');
  const customBox = document.getElementById('xbCustomLogBox');
  const clr = document.getElementById('xbDashLogClear');
  if (!sel || !vueBox || !customBox) return;

  let customTimer = null;

  function colorize(raw) {
    if (!raw) return '<span class="log-ts">Belum ada catatan log...</span>';
    const esc = (s) => s.replace(/\x1b\[[0-9;]*m/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return raw.split(/\r?\n/).map((line) => {
      const clean = esc(line);
      const m = clean.match(/^(\[[^\]]+\])\s*(Info:|Debug:|Warn(?:ing)?:|Error:|Fatal:|Panic:)\s*(.*)$/i);
      if (m) {
        let cls = 'log-info';
        if (/^debug:/i.test(m[2])) cls = 'log-debug';
        else if (/^warn/i.test(m[2])) cls = 'log-warn';
        else if (/^(error|fatal|panic):/i.test(m[2])) cls = 'log-err';
        return '<span class="log-ts">' + m[1] + '</span> <span class="' + cls + '">' + m[2] + '</span> <span class="log-msg">' + m[3] + '</span>';
      }
      return '<span class="log-msg">' + clean + '</span>';
    }).join('\n');
  }

  async function loadSelectedLog() {
    const val = sel.value;
    if (val === 'runs') return;
    try {
      const res = await fetch('log.php?ajax=1&file=' + encodeURIComponent(val));
      const data = await res.json();
      if (data.status === 'OK' && sel.value === val) {
        const atBottom = (customBox.scrollHeight - customBox.scrollTop - customBox.clientHeight) < 50;
        customBox.innerHTML = colorize(data.content || '');
        if (atBottom) customBox.scrollTop = customBox.scrollHeight;
      }
    } catch (e) {}
  }

  sel.addEventListener('change', function() {
    if (customTimer) { clearInterval(customTimer); customTimer = null; }
    if (sel.value === 'runs') {
      customBox.classList.add('d-none');
      vueBox.classList.remove('d-none');
      vueBox.scrollTop = vueBox.scrollHeight;
    } else {
      vueBox.classList.add('d-none');
      customBox.classList.remove('d-none');
      customBox.innerHTML = '<span class="log-ts">Memuat ' + sel.options[sel.selectedIndex].text + '...</span>';
      loadSelectedLog();
      customTimer = setInterval(() => { if (!document.hidden) loadSelectedLog(); }, 2000);
    }
  });

  if (clr) {
    clr.addEventListener('click', async function(e) {
      if (sel.value === 'runs') return;
      e.preventDefault();
      e.stopPropagation();
      const fd = new URLSearchParams();
      fd.append('action', 'clear');
      await fetch('log.php?ajax=1&file=' + encodeURIComponent(sel.value), { method: 'POST', body: fd });
      customBox.innerHTML = '<span class="log-ts">Log berhasil dibersihkan.</span>';
    });
  }
})();

(function() {
  const btn = document.getElementById('xbBtnToggleQuic');
  const valEl = document.getElementById('xbQuicVal');
  if (!btn || !valEl) return;

  let busy = false;
  btn.addEventListener('click', async function(e) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    btn.classList.add('opacity-50');
    try {
      const res = await fetch('api.php?action=toggle_quic', { method: 'POST' }).then(r => r.json());
      if (res.status === 'OK') {
        const isEn = res.quic === 'Enabled';
        valEl.textContent = res.quic;
        valEl.classList.toggle('text-info', isEn);
        valEl.classList.toggle('text-danger', !isEn);
        btn.classList.toggle('text-info', isEn);
        btn.classList.toggle('text-danger', !isEn);
        if (window.Swal) {
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: isEn ? 'success' : 'warning',
            title: 'QUIC ' + res.quic,
            showConfirmButton: false,
            timer: 1800,
            timerProgressBar: true
          });
        }
      }
    } catch (err) {} finally {
      busy = false;
      btn.classList.remove('opacity-50');
    }
  });
})();
