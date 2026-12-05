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
              <div class="d-flex justify-content-between align-items-center small text-muted">
                <span>Author: <a href="https://github.com" target="_blank"><i></i></a></span>
                <a href="https://github.com" target="_blank">Report bug</a>
              </div>
            </div>
          </div>
        </div>
      </div>
      <?php include('footer.php'); ?>
    </div>
  </div>
  <?php include("javascript.php"); ?>
</body>

</html>