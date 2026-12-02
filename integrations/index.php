<?php
declare(strict_types=1);

require dirname(__DIR__) . '/auth-runtime.php';
require dirname(__DIR__) . '/store-ops-shell.php';

if (!jg_admin_is_authenticated()) {
    header('Location: ../');
    exit;
}

$adminCssVersion = (string) @filemtime(dirname(__DIR__) . '/admin.css');
$storeShellJsVersion = (string) @filemtime(dirname(__DIR__) . '/store-shell.js');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no">
    <title>Integrations | Jenang Gemi Store Ops</title>
    <meta name="robots" content="noindex,nofollow">
    <?php require dirname(__DIR__) . '/theme-init.php'; ?>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;700&display=swap">
    <link rel="stylesheet" href="../admin.css?v=<?php echo urlencode($adminCssVersion ?: '1'); ?>">
    <?php require dirname(__DIR__) . '/store-redesign-head.php'; ?>
</head>
<body class="admin-body is-dashboard is-store-home">
    <?php
    jg_store_ops_shell_open([
        'root_prefix' => '../',
        'active' => 'integrations',
        'title' => 'Integrations',
        'eyebrow' => 'Store Ops',
        'description' => 'Reserved for webhook logs, API credentials, and downstream sync configuration.',
        'indicator' => 'System links',
    ]);
    ?>
            <main class="admin-layout admin-integrations-layout">
                <section class="admin-panel admin-panel-wide">
                    <div class="admin-panel-head">
                        <span class="admin-panel-meta">Persistent Store Ops navigation enabled</span>
                    </div>
                    <a class="admin-integrations-link" href="../sku-db/">
                        <span class="admin-integrations-link-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4.5 11.2V6.5a2 2 0 0 1 2-2h4.7a2 2 0 0 1 1.4.6l6.8 6.8a2 2 0 0 1 0 2.8l-4.7 4.7a2 2 0 0 1-2.8 0l-6.8-6.8a2 2 0 0 1-.6-1.4zM8.5 8.5h.01"/></svg></span>
                        <span class="admin-integrations-link-copy">
                            <strong>SKU Database</strong>
                            <small>Products, barcodes and scan multipliers</small>
                        </span>
                        <svg class="admin-integrations-link-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
                    </a>
                </section>
            </main>
    <?php jg_store_ops_shell_close(); ?>
    <script src="../store-shell.js?v=<?php echo urlencode($storeShellJsVersion ?: '1'); ?>" defer></script>
</body>
</html>
