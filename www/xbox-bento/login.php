<?php
include('auth.php');

if (!empty($_SESSION['xbox_logged_in'])) {
    header('Location: index.php');
    exit;
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $pass = $_POST['password'] ?? '';
    if (password_verify($pass, get_stored_password())) {
        session_regenerate_id(true);
        $_SESSION['xbox_logged_in'] = true;
        header('Location: index.php');
        exit;
    } else {
        $error = 'Password salah!';
    }
}
?>
<!doctype html>
<html lang="en">
<head>
    <?php
        $title = "Login";
        include("head.php");
    ?>
</head>
<body>
<div class="container login">
    <div class="row w-100 justify-content-center">
        <div class="col-lg-4 col-md-6 col-sm-10">
            <div class="card shadow">
                <div class="card-header bg-primary text-white text-center">
                    <h4 class="mb-0"><i class="fa fa-lock"></i> X-box Login</h4>
                </div>
                <div class="card-body p-4">
                    <?php if ($error): ?>
                        <div class="alert alert-danger py-2 text-center" role="alert">
                            <?php echo htmlspecialchars($error); ?>
                        </div>
                    <?php endif; ?>
                    <form method="POST" action="login.php">
                        <div class="mb-3">
                            <label class="form-label">Password</label>
                            <input type="password" name="password" class="form-control" placeholder="Masukkan password (default: admin)" required autofocus>
                        </div>
                        <button type="submit" class="btn btn-primary w-100">Login</button>
                    </form>
                </div>
            </div>
        </div>
    </div>
</div>
<?php include("javascript.php"); ?>
</body>
</html>
