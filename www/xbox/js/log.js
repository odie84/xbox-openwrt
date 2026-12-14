function copyTextSafe(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(txt);
  }
  return new Promise(function (resolve, reject) {
    try {
      var ta = document.createElement("textarea");
      ta.value = txt;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("Copy failed"));
    } catch (e) {
      reject(e);
    }
  });
}

(function () {
  let rawLog = "";
  const logSelect = document.getElementById("logSelect");
  const filterInput = document.getElementById("filterInput");
  const autoCheck = document.getElementById("autoRefreshLog");
  const logBox = document.getElementById("logBox");

  if (!logSelect || !logBox) return;

  function formatColoredLog(rawText, emptyMsg) {
    const str = rawText ? String(rawText) : "";
    if (!str.trim()) return '<span class="log-ts">' + emptyMsg + '</span>';
    const esc = (s) =>
      s
        .replace(/\x1b\[[0-9;]*m/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    return str
      .split(/\r?\n/)
      .map((line) => {
        const clean = esc(line);
        const m = clean.match(
          /^(\[[^\]]+\]|\+0700\s+\S+|\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}\S*)\s*(INFO|DEBUG|WARN(?:ING)?|ERROR|FATAL|PANIC):?\s*(.*)$/i
        );
        if (m) {
          let cls = "log-info";
          if (/^debug/i.test(m[2])) cls = "log-debug";
          else if (/^warn/i.test(m[2])) cls = "log-warn";
          else if (/^(error|fatal|panic)/i.test(m[2])) cls = "log-err";
          return (
            '<span class="log-ts">' + m[1] +
            '</span> <span class="' + cls + '">' + m[2] +
            '</span> <span class="log-msg">' + m[3] + '</span>'
          );
        }
        return '<span class="log-msg">' + clean + '</span>';
      })
      .join("\n");
  }

  function renderLog() {
    const q = (filterInput ? filterInput.value : "").trim().toLowerCase();
    const text = q
      ? rawLog
          .split("\n")
          .filter((l) => l.toLowerCase().includes(q))
          .join("\n")
      : rawLog;
    const atBottom =
      logBox.scrollHeight - logBox.scrollTop - logBox.clientHeight < 40;
    logBox.innerHTML = formatColoredLog(text, "Belum ada catatan log pada file ini.");
    if (atBottom) logBox.scrollTop = logBox.scrollHeight;
  }

  async function fetchLog() {
    try {
      const res = await fetch(
        "log.php?ajax=1&file=" + encodeURIComponent(logSelect.value),
      );
      const data = await res.json();
      if (data.status === "OK") {
        rawLog = data.content || "";
        renderLog();
      }
    } catch (e) {}
  }

  function showLogToast(msg, iconType) {
    if (typeof Swal === "undefined") return;
    Swal.fire({
      toast: true,
      position: "top-end",
      icon: iconType || "success",
      title: msg,
      showConfirmButton: false,
      timer: 1800,
      timerProgressBar: true,
    });
  }

  logSelect.addEventListener("change", () => {
    fetchLog().then(() =>
      showLogToast(
        "Log " + logSelect.options[logSelect.selectedIndex].text + " dimuat",
        "info",
      ),
    );
  });
  if (filterInput) if (filterInput) filterInput.addEventListener("input", renderLog);
  document.getElementById("btnRefresh").addEventListener("click", () => {
    fetchLog().then(() => showLogToast("Log diperbarui", "info"));
  });
  document.getElementById("btnCopy").addEventListener("click", () => {
    if (logBox.textContent) {
      copyTextSafe(logBox.textContent)
        .then(() => showLogToast("Log disalin ke clipboard", "success"))
        .catch(() => showLogToast("Gagal menyalin log", "error"));
    }
  });
  document.getElementById("btnClear").addEventListener("click", async () => {
    const fd = new URLSearchParams();
    fd.append("action", "clear");
    const res = await fetch(
      "log.php?ajax=1&file=" + encodeURIComponent(logSelect.value),
      { method: "POST", body: fd },
    );
    const data = await res.json();
    if (data.status === "OK") {
      rawLog = "";
      renderLog();
      showLogToast("Log berhasil dibersihkan", "success");
    }
  });

  fetchLog();
  setInterval(() => {
    if (autoCheck.checked && !document.hidden) fetchLog();
  }, 2000);
})();
