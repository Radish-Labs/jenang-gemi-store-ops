<?php
declare(strict_types=1);

require __DIR__ . '/auth-runtime.php';
require __DIR__ . '/login-identity.php';
require_once __DIR__ . '/store-ops-version.php';

function jg_admin_login_return_path(mixed $value): string
{
    $path = ltrim(trim((string) $value), '/');
    if (
        $path === ''
        || str_contains($path, '..')
        || str_contains($path, '://')
        || preg_match('/^[A-Za-z0-9_\/.?&=%+-]+$/', $path) !== 1
    ) {
        return './dashboard/';
    }
    return './' . $path;
}

// With personal accounts the sign-in is in Executive, the same for every dashboard.
$returnPath = jg_admin_login_return_path($_GET['return'] ?? 'dashboard/');
if (JgStaffPass::mode() === 'on') {
    $here = JgStaffPass::state()['status'];
    if ($here === 'unknown') JgStaffPass::wait();
    $here === 'in' ? JgStaffPass::go($returnPath) : JgStaffPass::begin(substr($returnPath, 1));
}
// Nobody can say which login counts right now, so no PIN is accepted until somebody can.
if (JgStaffPass::mode() === 'unknown' && $_SERVER['REQUEST_METHOD'] === 'POST') JgStaffPass::wait('Signing in is not possible for a moment. This page tries again by itself.');

$hasError = false;
$returnPath = jg_admin_login_return_path($_POST['return_to'] ?? $_GET['return'] ?? 'dashboard/');
$employeeProfiles = jg_admin_employee_profiles_for_login();
$selectedEmployeeId = (string) ($employeeProfiles[0]['id'] ?? '');
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $submittedCode = (string) ($_POST['admin_code'] ?? '');
    $submittedEmployeeId = (string) ($_POST['employee_id'] ?? '');
    if ($employeeProfiles !== [] && array_key_exists('username', $_POST)) {
        // Autofill can choose a different account from the initially selected tile.
        $submittedEmployeeId = jg_store_login_employee_id($employeeProfiles, (string) $_POST['username']);
    }
    $selectedEmployeeId = $submittedEmployeeId;
    $loggedIn = $employeeProfiles !== []
        ? ($submittedEmployeeId !== '' && jg_admin_attempt_employee_login($submittedEmployeeId, $submittedCode))
        : jg_admin_attempt_login($submittedCode);
    if ($loggedIn) {
        header('Location: ' . $returnPath);
        exit;
    }
    $hasError = true;
}

if (jg_admin_is_authenticated()) {
    header('Location: ' . $returnPath);
    exit;
}

$adminCssVersion = (string) @filemtime(__DIR__ . '/admin.css');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, user-scalable=no">
    <title>Store Ops Login | Jenang Gemi</title>
    <meta name="robots" content="noindex,nofollow">
    <?php require __DIR__ . '/theme-init.php'; ?>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;700&display=swap">
    <link rel="stylesheet" href="./admin.css?v=<?php echo urlencode($adminCssVersion ?: '1'); ?>">
    <?php require __DIR__ . '/store-redesign-head.php'; ?>
</head>
<body class="admin-body is-login">
    <main class="admin-login-shell">
        <section class="admin-login-card">
            <div class="admin-login-brand">
                <span class="admin-login-mark" aria-hidden="true">
                    <svg viewBox="0 0 1500 1500"><defs><clipPath id="admin-login-mark-clip"><path d="M750 0 1394.5 375v750L750 1500 105.5 1125V375z"/></clipPath></defs><path d="M750 0 1394.5 375v750L750 1500 105.5 1125V375z" clip-path="url(#admin-login-mark-clip)" stroke-width="150"/><path d="M145 399 750 750M750 750v702M1350 399 750 750M1052 205 431 564" stroke-width="75"/></svg>
                </span>
                <h1>Jenang Gemi Store Ops</h1>
            </div>
            <form method="post" class="admin-login-form" autocomplete="on" data-employee-login-form>
                <input type="hidden" name="return_to" value="<?php echo htmlspecialchars(ltrim($returnPath, './'), ENT_QUOTES, 'UTF-8'); ?>">
                <?php if (($_GET['reason'] ?? '') === 'auth_required'): ?>
                    <p class="admin-login-error admin-login-notice" role="alert">Your Store Ops session needs to be renewed before starting an order.</p>
                <?php endif; ?>
                <?php if ($employeeProfiles !== []): ?>
                    <?php
                    $selectedTileExists = false;
                    foreach ($employeeProfiles as $employee) {
                        if ((string) ($employee['id'] ?? '') === $selectedEmployeeId) {
                            $selectedTileExists = true;
                        }
                    }
                    ?>
                    <div class="admin-employee-login-grid" role="radiogroup" aria-label="Employee profile">
                        <i class="admin-employee-login-ring" data-employee-login-ring aria-hidden="true"></i>
                        <?php foreach ($employeeProfiles as $index => $employee): ?>
                            <?php
                            $employeeId = (string) ($employee['id'] ?? '');
                            $employeeName = (string) ($employee['display_name'] ?? $employeeId);
                            $isSelected = $employeeId === $selectedEmployeeId;
                            ?>
                            <button
                                type="button"
                                class="admin-employee-tile<?php echo $isSelected ? ' is-active' : ''; ?>"
                                data-employee-login-id="<?php echo htmlspecialchars($employeeId, ENT_QUOTES, 'UTF-8'); ?>"
                                data-employee-login-name="<?php echo htmlspecialchars($employeeName, ENT_QUOTES, 'UTF-8'); ?>"
                                aria-pressed="<?php echo $isSelected ? 'true' : 'false'; ?>"
                                style="--tile-index: <?php echo (int) $index; ?>"
                            >
                                <span aria-hidden="true"><?php echo htmlspecialchars(substr($employeeName, 0, 1), ENT_QUOTES, 'UTF-8'); ?></span>
                                <strong data-no-i18n><?php echo htmlspecialchars($employeeName, ENT_QUOTES, 'UTF-8'); ?></strong>
                            </button>
                        <?php endforeach; ?>
                    </div>
                    <input type="hidden" name="employee_id" data-employee-id-input value="<?php echo htmlspecialchars($selectedEmployeeId, ENT_QUOTES, 'UTF-8'); ?>">
                    <div class="admin-login-account<?php echo $selectedTileExists ? ' is-collapsed' : ''; ?>" id="login-account" data-login-account>
                        <label for="username">Account</label>
                        <input id="username" name="username" type="text" data-employee-username-input autocomplete="username" autocapitalize="none" spellcheck="false" required value="<?php echo htmlspecialchars($selectedEmployeeId, ENT_QUOTES, 'UTF-8'); ?>" data-no-i18n>
                    </div>
                    <div class="admin-login-pin">
                        <label for="admin_code">PIN or Password</label>
                        <input id="admin_code" name="admin_code" type="password" inputmode="numeric" placeholder="PIN or password" autocomplete="current-password" required autofocus>
                        <button type="submit" class="admin-primary-btn admin-login-go" aria-label="Access Store Ops" title="Access Store Ops">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                        </button>
                    </div>
                <?php else: ?>
                    <input type="hidden" name="employee_id" value="">
                    <div class="admin-login-account">
                        <label for="username">Account</label>
                        <input id="username" name="username" type="text" autocomplete="username" value="Store Admin" readonly>
                    </div>
                    <div class="admin-login-pin">
                        <label for="admin_code">Security Code</label>
                        <input id="admin_code" name="admin_code" type="password" inputmode="numeric" pattern="[0-9]*" placeholder="Enter 6-digit security code" autocomplete="current-password" required autofocus>
                        <button type="submit" class="admin-primary-btn admin-login-go" aria-label="Access Store Ops" title="Access Store Ops">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                        </button>
                    </div>
                <?php endif; ?>
                <?php if ($hasError): ?>
                    <p class="admin-login-error" role="alert">PIN atau security code tidak valid.</p>
                <?php endif; ?>
                <?php if ($employeeProfiles !== []): ?>
                    <button type="button" class="admin-login-account-toggle" data-login-account-toggle aria-controls="login-account" aria-expanded="<?php echo $selectedTileExists ? 'false' : 'true'; ?>"><?php echo $selectedTileExists ? 'Use another account ID' : 'Hide account ID'; ?></button>
                <?php endif; ?>
            </form>
        </section>
        <p class="admin-login-build">Build <?php echo htmlspecialchars(JG_STORE_OPS_BUILD, ENT_QUOTES, 'UTF-8'); ?></p>
    </main>
    <script src="./login.js?v=<?php echo urlencode((string) @filemtime(__DIR__ . '/login.js')); ?>" defer></script>
</body>
</html>
