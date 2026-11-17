<?php
// POST order-change.php: the customer changes something they already sent. Two kinds of request:
//   1. (default) REMOVE items from an order they sent.
//   2. "kind": "stop-series": STOP a recurring series (take it off the shop's recurring list).
// Nothing is saved. The shop gets an email (reply-to = customer) and the customer gets a copy.
//
// The web page sends JSON:
//   { "email": "...", "name": "...", "reference": "DN-261116-ABCD", "catalog": "KSU_Nov26",
//     "items": [ {"id": "SKU", "title": "text shown in the app", "quantity": 1} ] }
// Stopping a series sends { "email", "name", "kind": "stop-series", "series": [ {"keyword": "IRON MAN"} ] }.
// The shop does not keep orders here, so it checks the reference against the original order email.
// This is only a request: the shop makes the change and confirms by email.
// Written to work on PHP 7.2 and newer.
$config = require __DIR__ . '/config.php';
require __DIR__ . '/lib.php';

const MAX_BODY_BYTES = 51200;
const MAX_LINES = 100;
const MAX_QTY = 99;

dn_begin_post($config, 'Too many requests from this connection. Please wait a few minutes and try again.');

$raw = file_get_contents('php://input', false, null, 0, MAX_BODY_BYTES + 1);
if ($raw === false || strlen($raw) > MAX_BODY_BYTES) {
    dn_fail(413, 'Request is too large');
}
$body = json_decode($raw, true);
if (!is_array($body)) {
    dn_fail(400, 'Request body is not valid JSON');
}

$email = isset($body['email']) && is_string($body['email']) ? strtolower(trim($body['email'])) : '';
if (!preg_match('/^[^\s@,;<>"\'()]+@[^\s@,;<>"\'()]+\.[^\s@,;<>"\'()]+$/', $email) || strlen($email) > 150) {
    dn_fail(400, 'Enter a valid email address, like name@example.com');
}

$name = '';
if (isset($body['name']) && $body['name'] !== '' && $body['name'] !== null) {
    if (!is_string($body['name'])) {
        dn_fail(400, 'Name must be text');
    }
    $name = trim(preg_replace('/[\r\n\t]+/', ' ', $body['name']));
    if ((function_exists('mb_strlen') ? mb_strlen($name, 'UTF-8') : strlen($name)) > 100) {
        dn_fail(400, 'Name must be at most 100 characters');
    }
}

// ---------- Stop recurring series ----------
if (isset($body['kind']) && $body['kind'] === 'stop-series') {
    if (!isset($body['series']) || !is_array($body['series']) || count($body['series']) === 0 || count($body['series']) > 20) {
        dn_fail(400, 'Choose at least one series to stop');
    }
    $series = array();
    foreach ($body['series'] as $s) {
        $kw = is_array($s) && isset($s['keyword']) && is_string($s['keyword']) ? trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $s['keyword'])) : '';
        if ($kw === '' || strlen($kw) > 150) {
            dn_fail(400, 'Every series needs a name');
        }
        $series[strtoupper($kw)] = $kw;
    }
    $series = array_values($series);
    $when = date('F j, Y g:i A');
    $shop = $config['SHOP_NAME'];
    $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $suffix = '';
    for ($i = 0; $i < 4; $i++) {
        $suffix .= $chars[random_int(0, strlen($chars) - 1)];
    }
    $stopRef = 'DN-S-' . date('ymd') . '-' . $suffix;
    $who = $name !== '' ? $name . ' <' . $email . '>' : $email;
    $list = '';
    $li = '';
    foreach ($series as $kw) {
        $list .= '  - ' . $kw . "\n";
        $li .= '<li>' . dn_h($kw) . '</li>';
    }
    $shopText = "Stop recurring order $stopRef\nSent: $when\nCustomer: $who\n(Reply to this email to reach the customer.)\n\nPlease REMOVE these series from this customer's recurring list:\n$list";
    $shopHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p><strong>Stop recurring order ' . dn_h($stopRef) . '</strong><br>Sent: ' . dn_h($when)
        . '<br>Customer: ' . dn_h($who) . ' <em>(reply to this email to reach the customer)</em></p><p>Please <strong>REMOVE</strong> these series from this customer\'s recurring list:</p><ul>' . $li . '</ul></div>';
    $greeting = $name !== '' ? "Hi $name," : 'Hi,';
    $note = "We have asked $shop to stop setting aside new issues of these series for you. Issues you already ordered are not affected. $shop will confirm by email. We do not keep your email or your order on our server, so please keep this message.";
    $custText = "$greeting\n\nYour request to stop these recurring series was sent:\n$list\nReference: $stopRef\nDate: $when\n\n$note\n\n$shop\n";
    $custHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p>' . dn_h($greeting) . '</p><p>Your request to stop these recurring series was sent:</p><ul>' . $li . '</ul>'
        . '<p><strong>Reference:</strong> ' . dn_h($stopRef) . '<br><strong>Date:</strong> ' . dn_h($when) . '</p><p>' . dn_h($note) . '</p><p>' . dn_h($shop) . '</p></div>';
    if (!dn_send($config['STORE_EMAIL'], 'Stop recurring order ' . $stopRef, $shopText, $shopHtml, $config['MAIL_FROM'], $email, $config['ENVELOPE_FROM'])) {
        error_log("Dr No stop-series $stopRef: could not email the shop");
        dn_fail(502, 'We could not send your request to the shop. Nothing was changed. Please try again in a few minutes.');
    }
    $receiptSent = dn_send($email, "Your $shop request to stop recurring orders $stopRef", $custText, $custHtml, $config['MAIL_FROM'], $config['STORE_EMAIL'], $config['ENVELOPE_FROM']);
    error_log('Dr No stop-series ' . $stopRef . ': ' . count($series) . ' series, receipt ' . ($receiptSent ? 'sent' : 'NOT sent')); // no customer details are logged
    dn_reply(201, array('reference' => $stopRef, 'receipt_sent' => (bool)$receiptSent, 'series' => $series));
}

// ---------- Remove items from a sent order ----------
// Same shape the order sender hands out: DN-yymmdd-XXXX
$reference = isset($body['reference']) && is_string($body['reference']) ? strtoupper(trim($body['reference'])) : '';
if (!preg_match('/^DN-\d{6}-[A-Z0-9]{4}$/', $reference)) {
    dn_fail(400, 'That order reference does not look right.');
}

if (!isset($body['items']) || !is_array($body['items']) || count($body['items']) === 0) {
    dn_fail(400, 'Choose at least one item to remove');
}
if (count($body['items']) > MAX_LINES) {
    dn_fail(400, 'Too many items in one request');
}

// Titles come from the catalog when the item is still in it; otherwise the title the app showed is used (text only).
$catalogs = dn_list_catalogs($config['CATALOG_DIR']);
$requested = isset($body['catalog']) && is_string($body['catalog']) ? $body['catalog'] : '';
$catalog = null;
foreach ($catalogs as $c) {
    if ($c['name'] === $requested) {
        $catalog = dn_load_catalog($c['file']);
        break;
    }
}

$items = array();
foreach ($body['items'] as $line) {
    if (!is_array($line) || !isset($line['id']) || !is_string($line['id']) || trim($line['id']) === '' || strlen($line['id']) > 40) {
        dn_fail(400, 'Every item needs an id');
    }
    if (!isset($line['quantity']) || !is_int($line['quantity']) || $line['quantity'] < 1 || $line['quantity'] > MAX_QTY) {
        dn_fail(400, 'Each quantity must be a whole number from 1 to ' . MAX_QTY);
    }
    $id = trim($line['id']);
    if (is_array($catalog) && isset($catalog[$id])) {
        $title = $catalog[$id]['title'];
    } else {
        $title = isset($line['title']) && is_string($line['title']) ? $line['title'] : $id;
    }
    $title = trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $title));
    $title = function_exists('mb_substr') ? mb_substr($title, 0, 150, 'UTF-8') : substr($title, 0, 150);
    $items[$id] = array('id' => $id, 'title' => $title, 'quantity' => (isset($items[$id]) ? $items[$id]['quantity'] : 0) + $line['quantity']);
}
$items = array_values($items);

$when = date('F j, Y g:i A');
$shop = $config['SHOP_NAME'];
$chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
$suffix = '';
for ($i = 0; $i < 4; $i++) {
    $suffix .= $chars[random_int(0, strlen($chars) - 1)];
}
$changeRef = 'DN-R-' . date('ymd') . '-' . $suffix; // label for this request only

$who = $name !== '' ? $name . ' <' . $email . '>' : $email;
$list = '';
$rows = '';
foreach ($items as $i) {
    $list .= '  - ' . $i['quantity'] . ' x ' . $i['title'] . ' [' . $i['id'] . "]\n";
    $rows .= '<tr><td style="padding:4px 8px">' . dn_h($i['title']) . '</td><td style="padding:4px 8px;text-align:center">' . $i['quantity'] . '</td></tr>';
}
$table = '<table style="border-collapse:collapse" border="1"><tr><th style="padding:4px 8px">Item</th><th style="padding:4px 8px">Qty</th></tr>' . $rows . '</table>';

// Email to the shop
$shopText = "Item removal request $changeRef\nSent: $when\nCustomer: $who\n(Reply to this email to reach the customer.)\n\n"
    . "Original order: $reference (please check it against that order's email)\n\nPlease REMOVE from that order:\n$list";
$shopHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p><strong>Item removal request ' . dn_h($changeRef) . '</strong><br>Sent: ' . dn_h($when)
    . '<br>Customer: ' . dn_h($who) . ' <em>(reply to this email to reach the customer)</em></p>'
    . '<p>Original order: <strong>' . dn_h($reference) . '</strong> (please check it against that order\'s email)</p><p>Please <strong>REMOVE</strong> from that order:</p>' . $table . '</div>';
$shopSubject = 'Item removal request ' . $reference . ' (' . $changeRef . ')';

// Email to the customer
$greeting = $name !== '' ? "Hi $name," : 'Hi,';
$note = "We have asked $shop to remove these from your order. $shop will update your order and confirm by email; if the order has already been prepared, they will contact you. We do not keep your email or your order on our server, so please keep this message.";
$custText = "$greeting\n\nYour request to remove items from order $reference was sent.\n\nRequest reference: $changeRef\nDate: $when\n\nItems to remove:\n$list\n$note\n\n$shop\n";
$custHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p>' . dn_h($greeting) . '</p><p>Your request to remove items from order <strong>' . dn_h($reference) . '</strong> was sent.</p>'
    . '<p><strong>Request reference:</strong> ' . dn_h($changeRef) . '<br><strong>Date:</strong> ' . dn_h($when) . '</p>' . $table
    . '<p>' . dn_h($note) . '</p><p>' . dn_h($shop) . '</p></div>';
$custSubject = "Your $shop item removal request for $reference";

if (!dn_send($config['STORE_EMAIL'], $shopSubject, $shopText, $shopHtml, $config['MAIL_FROM'], $email, $config['ENVELOPE_FROM'])) {
    error_log("Dr No removal $changeRef: could not email the shop");
    dn_fail(502, 'We could not send your request to the shop. Nothing was changed. Please try again in a few minutes.');
}
$receiptSent = dn_send($email, $custSubject, $custText, $custHtml, $config['MAIL_FROM'], $config['STORE_EMAIL'], $config['ENVELOPE_FROM']);
if (!$receiptSent) {
    error_log("Dr No removal $changeRef: shop was emailed, customer copy failed");
}
error_log('Dr No removal ' . $changeRef . ': ' . count($items) . ' item(s), receipt ' . ($receiptSent ? 'sent' : 'NOT sent')); // no customer details are logged
dn_reply(201, array('reference' => $changeRef, 'order_reference' => $reference, 'receipt_sent' => (bool)$receiptSent, 'items' => $items));
