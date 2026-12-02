<?php
declare(strict_types=1);

require dirname(__DIR__) . '/auth-runtime.php';
require dirname(__DIR__) . '/store-ops-version.php';

if (!jg_admin_is_authenticated()) {
    header('Location: ../?return=mobile-scanner/');
    exit;
}

$employeeName = jg_admin_current_employee_name();
$mobileScannerJsVersion = (string) @filemtime(dirname(__DIR__) . '/mobile-scanner.js');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#0a0a0a">
    <title>Mobile Scanner | Jenang Gemi Store Ops</title>
    <meta name="robots" content="noindex,nofollow">
    <link rel="apple-touch-icon" href="icons/icon-180.png">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-title" content="Scanner">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <?php require dirname(__DIR__) . '/theme-init.php'; ?>
    <?php require dirname(__DIR__) . '/store-redesign-head.php'; ?>
    <link rel="stylesheet" href="../scan-checklist.css?v=<?php echo urlencode((string) @filemtime(dirname(__DIR__) . '/scan-checklist.css')); ?>">
</head>
<body class="ms-body">
    <main class="ms" data-mobile-scanner data-endpoint="../api/mobile-scanner/">
        <header class="ms-head">
            <a class="ms-round" href="../dashboard/" aria-label="Back to Orders" title="Orders"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></a>
            <div class="ms-title">
                <h1 title="Build <?php echo htmlspecialchars(JG_STORE_OPS_BUILD, ENT_QUOTES, 'UTF-8'); ?>">Mobile scanner</h1>
                <small data-ms-order data-no-i18n>Order</small>
            </div>
            <a class="ms-round" href="../logout/" aria-label="Switch profile" title="Switch profile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/></svg></a>
        </header>

        <p class="ms-error" role="alert" data-ms-error hidden></p>

        <section class="ms-wait" data-ms-waiting>
            <span class="ms-pulse" aria-hidden="true"><i></i></span>
            <strong>Waiting for an order</strong>
            <span>On the computer signed in as <b data-ms-profile data-no-i18n><?php echo htmlspecialchars($employeeName !== '' ? $employeeName : 'Store Ops', ENT_QUOTES, 'UTF-8'); ?></b>, press <b>Lanjut</b> on an order.</span>
        </section>

        <div class="ms-dock">
            <section class="ms-install" data-ms-install aria-label="Add to home screen" hidden>
                <img src="icons/icon-192.png" alt="">
                <div>
                    <strong>Add to home screen</strong>
                    <p data-ms-install-text>Open the scanner with one tap every day.</p>
                    <p data-ms-install-ios hidden>Tap <b>Share</b> <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg> at the bottom of Safari, then <b>Add to Home Screen</b>.</p>
                    <p data-ms-install-menu hidden>Open the browser menu <b>⋮</b>, then tap <b>Add to Home screen</b> or <b>Install app</b>.</p>
                </div>
                <button type="button" class="ms-btn ms-install-go" data-ms-install-button hidden>Install</button>
                <button type="button" class="ms-install-close" data-ms-install-dismiss aria-label="Not now" title="Not now"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
            </section>
            <div data-ms-camera-permission hidden>
                <button type="button" class="ms-btn ms-btn-wide" data-ms-allow-camera><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.5-2h5L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3"/></svg>Allow camera</button>
            </div>
        </div>

        <section class="ms-active" data-ms-active hidden>
            <div class="ms-camera" data-ms-camera>
                <video data-ms-video muted playsinline autoplay></video>
                <svg class="ms-frame" viewBox="0 0 260 160" aria-hidden="true"><path d="M1.5 31.5v-14a16 16 0 0 1 16-16h14M228.5 1.5h14a16 16 0 0 1 16 16v14M258.5 128.5v14a16 16 0 0 1-16 16h-14M31.5 158.5h-14a16 16 0 0 1-16-16v-14"/></svg>
                <span class="ms-done" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>
                <div class="ms-result" data-ms-result aria-live="polite" hidden>
                    <strong data-ms-result-title></strong>
                    <span data-ms-result-detail></span>
                </div>
                <div class="ms-camera-msg" data-ms-camera-msg hidden>
                    <span data-ms-camera-text>Camera is off.</span>
                    <button type="button" class="ms-btn ms-btn-light" data-ms-start-camera>Turn on camera</button>
                </div>
            </div>
            <div class="ms-panel">
                <div class="ms-progress">
                    <span data-ms-progress>0/0</span>
                    <i class="ms-bar" aria-hidden="true"><i data-ms-bar></i></i>
                </div>
                <div class="ms-list" data-ms-items></div>
                <form class="ms-manual" data-ms-manual>
                    <input type="text" inputmode="numeric" autocomplete="off" placeholder="Type barcode" aria-label="Type barcode" data-ms-manual-input>
                    <button type="submit" class="ms-btn">Send</button>
                </form>
            </div>
        </section>
    </main>
    <script src="../scan-checklist.js?v=<?php echo urlencode((string) @filemtime(dirname(__DIR__) . '/scan-checklist.js')); ?>" defer></script>
    <script src="../camera-scanner.js?v=<?php echo urlencode((string) @filemtime(dirname(__DIR__) . '/camera-scanner.js')); ?>" defer></script>
    <script src="../mobile-scanner.js?v=<?php echo urlencode($mobileScannerJsVersion ?: '1'); ?>" defer></script>
</body>
</html>
