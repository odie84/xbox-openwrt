<?php
if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.gc_maxlifetime', 86400);
    ini_set('session.use_strict_mode', 1);
    session_set_cookie_params([
        'lifetime' => 86400,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Strict'
    ]);
    session_start();
}

function get_auth_file() {
    return '/etc/xbox/web_auth.json';
}

function get_stored_password() {
    $file = get_auth_file();
    if (!file_exists($file)) {
        $default = ['password' => password_hash('admin', PASSWORD_DEFAULT)];
        file_put_contents($file, json_encode($default), LOCK_EX);
        @chmod($file, 0600);
        return $default['password'];
    }
    $data = json_decode(@file_get_contents($file), true);
    if (!is_array($data) || empty($data['password'])) {
        return password_hash('admin', PASSWORD_DEFAULT);
    }
    return $data['password'];
}

function check_session() {
    if (empty($_SESSION['xbox_logged_in'])) {
        header('Location: login.php');
        exit;
    }
}
