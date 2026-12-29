<?php
declare(strict_types=1);

require dirname(__DIR__) . '/auth-runtime.php';

$personal = jg_admin_personal_accounts();
// A link on a strange site must not sign anybody out. Executive asks first in that case.
if (JgStaffPass::person() !== null && !in_array($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin', ['same-origin', 'none'], true)) {
    JgStaffPass::go(JgStaffPass::signOutAddress());
}

jg_admin_logout();
if ($personal) {
    JgStaffPass::go(JgStaffPass::signOutAddress());
}

header('Location: ../');
exit;
