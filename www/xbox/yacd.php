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
    <style>
        html, body {
            height: 100%;
            margin: 0;
            overflow: hidden;
        }
        .yacd-frame {
            width: 100%;
            height: calc(100vh - 56px);
            border: none;
            display: block;
            background: #f4f6f8;
        }
    </style>
</head>
<body>
    <?php include('navbar.php'); ?>
    <iframe 
        class="yacd-frame" 
        src="http://<?php echo htmlspecialchars($host); ?>:9090/ui/#/home" 
        allowfullscreen>
    </iframe>
    <?php include("javascript.php"); ?>
</body>
</html>
