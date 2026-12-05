<?php $cur_page = basename($_SERVER['PHP_SELF']); ?>
<header class="pt-3 pb-1">
  <div class="container xb-bento-wrap">
    <div class="d-flex justify-content-between align-items-center gap-2 flex-wrap">
      <a href="index.php" class="text-decoration-none d-flex align-items-center gap-2">
        <span class="fw-bold fs-4 tracking-tight" style="color: inherit;">X-box</span>
        <?php if ($cur_page !== 'index.php'): ?>
          <span class="badge bg-secondary bg-opacity-25 text-reset fw-normal">/ <?php echo htmlspecialchars($title ?? ''); ?></span>
        <?php endif; ?>
      </a>

      <div class="d-flex align-items-center gap-2">
        <?php if ($cur_page !== 'index.php'): ?>
          <a href="index.php" class="xb-action-btn w-auto px-2 gap-1 small fw-semibold" title="Kembali ke Dashboard">
            <i class="fa fa-home"></i><span class="d-none d-sm-inline">Home</span>
          </a>
        <?php endif; ?>
        <a href="log.php" class="xb-action-btn" title="System Logs">
          <i class="fa fa-terminal"></i>
        </a>
        <div class="xb-theme-pill" role="group" aria-label="Theme Switcher">
          <button type="button" class="xb-theme-btn" data-set-theme="dark" title="Mode Gelap">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
          </button>
          <button type="button" class="xb-theme-btn" data-set-theme="light" title="Mode Terang">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
          </button>
        </div>
        <a href="logout.php" class="xb-action-btn text-danger" title="Logout">
          <i class="fa fa-sign-out"></i>
        </a>
      </div>
    </div>
  </div>
</header>
