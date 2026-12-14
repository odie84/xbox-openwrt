<?php
include("auth.php");
check_session();
$host = explode(':', $_SERVER['HTTP_HOST'])[0];
?>
<!doctype html>
<html lang="en">

<head>
  <?php
  $title = "Yacd Dashboard";
  include("head.php");
  ?>
</head>

<body class="yacd-page">
  <?php include('navbar.php'); ?>
  <iframe
    class="yacd-frame"
    src="http://<?php echo htmlspecialchars($host); ?>:9090/ui/#/home"
    allowfullscreen>
  </iframe>
  <?php include("javascript.php"); ?>
</body>

</html>