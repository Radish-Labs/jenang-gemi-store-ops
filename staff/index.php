<?php
declare(strict_types=1);

/* People come back here from the sign-in in Executive. Everything went well: they never see this page. */

require dirname(__DIR__) . '/auth-runtime.php';

$reason = JgStaffPass::finish();
$text = [
    'cookies' => 'This browser does not keep cookies. Allow them for this address, then try again.',
    'unreachable' => 'The accounts did not answer. Try again in a moment.',
][$reason] ?? 'This took too long, or it was opened twice.';
http_response_code(400);
header('Cache-Control: no-store');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>Store Ops Login | Jenang Gemi</title>
    <meta name="robots" content="noindex,nofollow">
    <?php require dirname(__DIR__) . '/theme-init.php'; ?>
    <link rel="stylesheet" href="../admin.css?v=<?php echo urlencode((string) @filemtime(dirname(__DIR__) . '/admin.css') ?: '1'); ?>">
    <?php require dirname(__DIR__) . '/store-redesign-head.php'; ?>
</head>
<body class="admin-body is-login">
    <main class="admin-login-shell">
        <section class="admin-login-card">
            <div class="admin-login-brand"><h1>Please sign in once more</h1></div>
            <p class="admin-login-error admin-login-notice" role="alert"><?php echo htmlspecialchars($text, ENT_QUOTES, 'UTF-8'); ?></p>
            <a class="admin-primary-btn" href="../">Sign in</a>
        </section>
    </main>
</body>
</html>
