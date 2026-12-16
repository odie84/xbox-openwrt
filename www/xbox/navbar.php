<?php $cur_page = basename($_SERVER['PHP_SELF']); ?>
<nav class="navbar navbar-expand-lg navbar-dark bg-primary shadow-sm">
  <div class="container col-lg-8 col-md-12">
    <a class="navbar-brand fw-bold" href="index.php">
      <i class="fa fa-cube me-1"></i> X-box
    </a>
    <div class="d-flex align-items-center gap-2 order-lg-2 ms-auto ms-lg-2">
      <div class="xb-theme-pill" role="group" aria-label="Theme Switcher">
        <button type="button" class="xb-theme-btn" data-set-theme="dark" title="Mode Gelap">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
        </button>
        <button type="button" class="xb-theme-btn" data-set-theme="light" title="Mode Terang">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
        </button>
      </div>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNavDropdown" aria-controls="navbarNavDropdown" aria-expanded="false" aria-label="Toggle navigation">
        <span class="navbar-toggler-icon"></span>
      </button>
    </div>
    <div class="collapse navbar-collapse order-lg-1" id="navbarNavDropdown">
      <ul class="navbar-nav ms-auto gap-1">
        <li class="nav-item">
          <a class="nav-link <?php echo $cur_page === 'index.php' ? 'active fw-semibold' : ''; ?>" href="index.php"><i class="fa fa-home me-1"></i> Home</a>
        </li>
        
        <li class="nav-item">
          <a class="nav-link <?php echo ($cur_page === 'converter.php' || $cur_page === 'config.php') ? 'active fw-semibold' : ''; ?>" href="converter.php"><i class="fa fa-sliders me-1"></i> Config</a>
        </li>
        <li class="nav-item">
          <a class="nav-link <?php echo $cur_page === 'ruleset.php' ? 'active fw-semibold' : ''; ?>" href="ruleset.php"><i class="fa fa-random me-1"></i> Rule-Set</a>
        </li>
        <li class="nav-item">
          <a class="nav-link <?php echo $cur_page === 'yacd.php' ? 'active fw-semibold' : ''; ?>" href="yacd.php"><i class="fa fa-dashboard me-1"></i> Yacd</a>
        </li>
        <li class="nav-item">
          <a class="nav-link <?php echo $cur_page === 'nodes.php' ? 'active fw-semibold' : ''; ?>" href="nodes.php"><i class="fa fa-server me-1"></i> Nodes</a>
        </li>
        <li class="nav-item">
          <a class="nav-link <?php echo $cur_page === 'system.php' ? 'active fw-semibold' : ''; ?>" href="system.php"><i class="fa fa-cogs me-1"></i> System</a>
        </li>
        <li class="nav-item">
          <a class="nav-link <?php echo $cur_page === 'about.php' ? 'active fw-semibold' : ''; ?>" href="about.php"><i class="fa fa-info-circle me-1"></i> About</a>
        </li>
        <li class="nav-item">
          <a class="nav-link text-warning" href="logout.php"><i class="fa fa-sign-out me-1"></i> Logout</a>
        </li>
      </ul>
    </div>
  </div>
</nav>
