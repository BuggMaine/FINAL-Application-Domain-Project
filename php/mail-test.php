<?php
// GET mail-test.php?token=YOUR_TOKEN : sends ONE test email to STORE_EMAIL and shows whether it worked.
// Use it once after uploading, to check that this host can send mail, then set MAIL_TEST_TOKEN back to ''.
// It only ever emails STORE_EMAIL (never an address from the request), and shares the order rate limit.
$config = require __DIR__ . '/config.php';
require __DIR__ . '/lib.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$token = isset($config['MAIL_TEST_TOKEN']) ? (string)$config['MAIL_TEST_TOKEN'] : '';
if ($token === '') {
    dn_fail(404, 'Not found'); // switched off
}
$given = isset($_GET['token']) && is_string($_GET['token']) ? $_GET['token'] : '';
if (!hash_equals($token, $given)) {
    dn_fail(403, 'Wrong token');
}
if (strpos($config['STORE_EMAIL'], 'PUT-A-TEST-EMAIL-HERE') !== false || !filter_var($config['STORE_EMAIL'], FILTER_VALIDATE_EMAIL)) {
    dn_fail(500, 'STORE_EMAIL is not set in config.php');
}
if (dn_rate_limited((int)$config['RATE_LIMIT_MAX'], (int)$config['RATE_LIMIT_WINDOW'])) {
    dn_fail(429, 'Too many requests. Wait a few minutes.');
}

$when = date('F j, Y g:i A');
$text = "This is a test email from the Dr No order app.\nSent: $when\n\nIf you can read this, orders from the website will reach this inbox.\n(Check the spam folder too, and tell the web developer if it landed there.)\n";
$html = '<p>This is a test email from the Dr No order app.<br>Sent: ' . dn_h($when) . '</p><p>If you can read this, orders from the website will reach this inbox.<br>(Check the spam folder too, and tell the web developer if it landed there.)</p>';
$ok = dn_send($config['STORE_EMAIL'], 'Dr No order app: test email', $text, $html, $config['MAIL_FROM'], $config['STORE_EMAIL'], $config['ENVELOPE_FROM']);
dn_reply($ok ? 200 : 502, array(
    'sent' => (bool)$ok,
    'to' => $config['STORE_EMAIL'],
    'from' => $config['MAIL_FROM'],
    'php_version' => PHP_VERSION,
    'mail_function' => function_exists('mail'),
    'note' => $ok ? 'The host accepted the email. Now check that it arrived (and the spam folder).' : 'The host refused to send. Ask the host about mail() or set ENVELOPE_FROM in config.php.',
));
