<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<script>
(function() {
  function getTheme() {
    var saved = localStorage.getItem('xbox_theme');
    return (saved === 'dark' || saved === 'light') ? saved : 'dark';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-bs-theme', theme);
    localStorage.setItem('xbox_theme', theme);
    document.querySelectorAll('iframe.xb-embed-frame').forEach(function(fr) {
      try {
        if (fr.contentDocument) {
          fr.contentDocument.documentElement.setAttribute('data-bs-theme', theme);
          if (fr.contentWindow && fr.contentWindow.ace) {
            var at = theme === 'dark' ? 'ace/theme/nord_dark' : '';
            fr.contentDocument.querySelectorAll('.ace_editor').forEach(function(el) { fr.contentWindow.ace.edit(el).setTheme(at); });
          }
        }
      } catch (e) {}
    });
    if (window.ace) {
      var aceTheme = theme === 'dark' ? 'ace/theme/nord_dark' : '';
      document.querySelectorAll('.ace_editor').forEach(function(el) {
        try { ace.edit(el).setTheme(aceTheme); } catch (e) {}
      });
    }
  }

  if (window.self !== window.top) { document.documentElement.classList.add('xb-embedded'); }
  document.documentElement.setAttribute('data-bs-theme', getTheme());

  document.addEventListener('click', function(e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-set-theme]') : null;
    if (btn) {
      e.preventDefault();
      applyTheme(btn.getAttribute('data-set-theme'));
    }
  });

  window.addEventListener('load', function() {
    applyTheme(getTheme());
    setTimeout(function() { applyTheme(getTheme()); }, 300);
  });
})();
</script>
<link rel="stylesheet" href="css/font-awesome.min.css">
<link rel="stylesheet" href="lib/vendor/bootstrap/css/bootstrap.min.css">
<link rel="stylesheet" href="css/style.css?v=<?php echo filemtime(__DIR__ . '/css/style.css'); ?>">
<link rel="stylesheet" href="css/theme.css?v=<?php echo filemtime(__DIR__ . '/css/theme.css'); ?>">
<link rel="stylesheet" href="css/bento.css?v=<?php echo filemtime(__DIR__ . '/css/bento.css'); ?>">
<title>X-box | <?php echo htmlspecialchars($title ?? 'Dashboard'); ?></title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA1MTIgNTEyIj48cGF0aCBmaWxsPSIjM2I4MmY2IiBkPSJNMjM5LjEgNi4zbC0yMDggNzhjLTE4LjcgNy0zMS4xIDI1LTMxLjEgNDV2MjI1LjFjMCAxOC4yIDEwLjMgMzQuOCAyNi41IDQyLjlsMjA4IDEwNGMxMy41IDYuOCAyOS40IDYuOCA0Mi45IDBsMjA4LTEwNGMxNi4zLTguMSAyNi41LTI0LjggMjYuNS00Mi45VjEyOS4zYzAtMjAtMTIuNC0zNy45LTMxLjEtNDQuOWwtMjA4LTc4QzI2MiAyLjIgMjUwIDIuMiAyMzkuMSA2LjN6TTI1NiA2OC40bDE5MiA3MnYxLjFsLTE5MiA3OC0xOTItNzh2LTEuMWwxOTItNzJ6bTMyIDM1NlYyNzUuNWwxNjAtNjV2MTMzLjlsLTE2MCA4MHoiLz48L3N2Zz4=">
