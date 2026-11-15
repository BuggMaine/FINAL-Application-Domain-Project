<?php
// POST orders.php: complete an order. Nothing about the customer or the order is saved.
//
// The web page sends JSON: { "email": "...", "name": "...", "catalog": "KSU_Nov26", "items": [ {"id": "SKU", "quantity": 1} ] }
// Titles and prices are looked up in the catalog .csv here, so the browser cannot change a price.
// Then two emails go out (the shop first, then the customer's copy) and a reference number is returned.
// Written to work on PHP 7.2 and newer.
$config = require __DIR__ . '/config.php';
require __DIR__ . '/lib.php';

const MAX_BODY_BYTES = 51200; // 50 KB: an order is tiny
const MAX_LINES = 100;
const MAX_QTY = 99;

function dn_reply($status, $data)
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

function dn_fail($status, $message)
{
    dn_reply($status, array('error' => $message));
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if ($config['ALLOWED_ORIGIN'] !== '') {
    header('Access-Control-Allow-Origin: ' . $config['ALLOWED_ORIGIN']);
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
}
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    dn_fail(405, 'Use POST');
}
if (strpos($config['STORE_EMAIL'], 'PUT-A-TEST-EMAIL-HERE') !== false || !filter_var($config['STORE_EMAIL'], FILTER_VALIDATE_EMAIL)) {
    error_log('Dr No orders: STORE_EMAIL is not set in config.php');
    dn_fail(500, 'Ordering is not set up yet.');
}

// ---------- Spam protection (no customer details are kept) ----------
function dn_rate_limited($max, $window)
{
    if ($max <= 0) {
        return false;
    }
    $key = hash('sha256', (isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '') . '|' . __DIR__);
    $file = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'drnos_rl_' . substr($key, 0, 32) . '.txt';
    $now = time();
    $fh = @fopen($file, 'c+');
    if (!$fh) {
        return false; // cannot check, so do not block customers
    }
    flock($fh, LOCK_EX);
    $times = array_filter(array_map('intval', explode("\n", (string)stream_get_contents($fh))), function ($t) use ($now, $window) {
        return $t > $now - $window;
    });
    $limited = count($times) >= $max;
    if (!$limited) {
        $times[] = $now;
    }
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, implode("\n", $times));
    flock($fh, LOCK_UN);
    fclose($fh);
    return $limited;
}

if (dn_rate_limited((int)$config['RATE_LIMIT_MAX'], (int)$config['RATE_LIMIT_WINDOW'])) {
    dn_fail(429, 'Too many orders from this connection. Please wait a few minutes and try again.');
}

// ---------- Read and check the request ----------
$raw = file_get_contents('php://input', false, null, 0, MAX_BODY_BYTES + 1);
if ($raw === false || strlen($raw) > MAX_BODY_BYTES) {
    dn_fail(413, 'Request is too large');
}
$body = json_decode($raw, true);
if (!is_array($body)) {
    dn_fail(400, 'Request body is not valid JSON');
}

$email = isset($body['email']) && is_string($body['email']) ? strtolower(trim($body['email'])) : '';
// Spaces and , ; < > " ' ( ) are not allowed: mail software reads them as separators.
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

if (!isset($body['items']) || !is_array($body['items']) || count($body['items']) === 0) {
    dn_fail(400, 'Your cart is empty');
}
if (count($body['items']) > MAX_LINES) {
    dn_fail(400, 'An order can have at most ' . MAX_LINES . ' different items');
}

// Merge repeated SKUs, then check quantities.
$wanted = array();
foreach ($body['items'] as $line) {
    if (!is_array($line) || !isset($line['id']) || !is_string($line['id']) || trim($line['id']) === '' || strlen($line['id']) > 40) {
        dn_fail(400, 'Every item needs an id');
    }
    if (!isset($line['quantity']) || !is_int($line['quantity']) || $line['quantity'] < 1) {
        dn_fail(400, 'Each quantity must be a whole number of 1 or more');
    }
    $id = trim($line['id']);
    $wanted[$id] = (isset($wanted[$id]) ? $wanted[$id] : 0) + $line['quantity'];
}
foreach ($wanted as $id => $qty) {
    if ($qty > MAX_QTY) {
        dn_fail(400, 'You can order at most ' . MAX_QTY . ' of one item (' . $id . ')');
    }
}

// ---------- Look every item up in the catalog ----------
$catalogs = dn_list_catalogs($config['CATALOG_DIR']);
$file = null;
$requested = isset($body['catalog']) && is_string($body['catalog']) ? $body['catalog'] : '';
foreach ($catalogs as $c) {
    if ($requested === '' ? $c === $catalogs[0] : $c['name'] === $requested) {
        $file = $c['file'];
        break;
    }
}
if ($file === null) {
    dn_fail(400, $requested === '' ? 'No catalog is available right now.' : 'Unknown catalog.');
}
$catalog = dn_load_catalog($file);
if ($catalog === null) {
    error_log('Dr No orders: could not read the catalog file');
    dn_fail(500, 'The catalog could not be read. Please try again later.');
}
$missing = array();
foreach ($wanted as $id => $qty) {
    if (!isset($catalog[(string)$id])) {
        $missing[] = (string)$id;
    }
}
if ($missing) {
    dn_fail(400, 'No longer in the catalog: ' . implode(', ', array_slice($missing, 0, 5)) . '. Remove ' . (count($missing) === 1 ? 'it' : 'them') . ' from your cart and try again.');
}

$items = array();
$cents = 0;
foreach ($wanted as $id => $qty) {
    $entry = $catalog[(string)$id];
    $items[] = array('id' => (string)$id, 'title' => $entry['title'], 'quantity' => $qty, 'unit_price' => $entry['price']);
    if ($entry['price'] !== null) {
        $cents += (int)round($entry['price'] * 100) * $qty;
    }
}
$total = $cents / 100;

// e.g. DN-261106-7QK2. Only a label for the emails; it is not stored.
$chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I, easy to read over the phone
$suffix = '';
for ($i = 0; $i < 4; $i++) {
    $suffix .= $chars[random_int(0, strlen($chars) - 1)];
}
$reference = 'DN-' . date('ymd') . '-' . $suffix;
$when = date('F j, Y g:i A');
$shop = $config['SHOP_NAME'];

// ---------- Build the emails ----------
function dn_h($text)
{
    return htmlspecialchars((string)$text, ENT_QUOTES, 'UTF-8');
}
function dn_money($amount)
{
    return '$' . number_format($amount, 2);
}
function dn_price_text($item)
{
    return $item['unit_price'] === null ? 'Price to be confirmed' : dn_money($item['unit_price']) . ' each';
}
function dn_items_table($items)
{
    $rows = '';
    foreach ($items as $i) {
        $rows .= '<tr><td style="padding:4px 8px">' . dn_h($i['title']) . '</td><td style="padding:4px 8px;text-align:center">' . $i['quantity']
            . '</td><td style="padding:4px 8px">' . dn_h(dn_price_text($i)) . '</td></tr>';
    }
    return '<table style="border-collapse:collapse" border="1"><tr><th style="padding:4px 8px">Item</th><th style="padding:4px 8px">Qty</th><th style="padding:4px 8px">Price</th></tr>' . $rows . '</table>';
}

$unpriced = array();
foreach ($items as $i) {
    if ($i['unit_price'] === null) {
        $unpriced[] = $i['title'];
    }
}
$unpricedNote = 'Some items do not have a price yet ("Price to be confirmed"). They are not included in the total above.';

// Email to the shop
$who = $name !== '' ? $name . ' <' . $email . '>' : $email;
$shopText = "New online order $reference\nPlaced: $when\nCustomer: $who\n(Reply to this email to reach the customer.)\n\nItems (SKU in brackets):\n";
foreach ($items as $i) {
    $shopText .= '  - ' . $i['quantity'] . ' x ' . $i['title'] . ' - ' . dn_price_text($i) . ' [' . $i['id'] . "]\n";
}
$shopText .= "\nTotal of priced items: " . dn_money($total) . "\n";
if ($unpriced) {
    $shopText .= "\nPRICE INQUIRY (PI) items - please email the price to the customer: " . implode('; ', $unpriced) . "\n";
}
$shopHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p><strong>New online order ' . dn_h($reference) . '</strong><br>Placed: ' . dn_h($when)
    . '<br>Customer: ' . dn_h($who) . ' <em>(reply to this email to reach the customer)</em></p>' . dn_items_table($items)
    . '<p><strong>Total of priced items:</strong> ' . dn_money($total) . '</p>'
    . ($unpriced ? '<p><strong>PI items - please email the price to the customer:</strong> ' . dn_h(implode('; ', $unpriced)) . '</p>' : '')
    . '</div>';
$shopSubject = 'New order ' . $reference . ($unpriced ? ' (has PI items)' : '');

// Email to the customer
$greeting = $name !== '' ? "Hi $name," : 'Hi,';
$contact = "$shop will contact you by email about your order. We do not keep your email or your order on our server, so please keep this message.";
$custText = "$greeting\n\nThank you for your order with $shop.\n\nReference: $reference\nDate:      $when\n\nItems:\n";
foreach ($items as $i) {
    $custText .= '  - ' . $i['quantity'] . ' x ' . $i['title'] . ' - ' . dn_price_text($i) . "\n";
}
$custText .= "\nTotal of priced items: " . dn_money($total) . "\n" . ($unpriced ? "\n$unpricedNote\n" : '') . "\n$contact\n\n$shop\n";
$custHtml = '<div style="font-family:Arial,sans-serif;font-size:14px"><p>' . dn_h($greeting) . '</p><p>Thank you for your order with ' . dn_h($shop) . '.</p>'
    . '<p><strong>Reference:</strong> ' . dn_h($reference) . '<br><strong>Date:</strong> ' . dn_h($when) . '</p>' . dn_items_table($items)
    . '<p><strong>Total of priced items:</strong> ' . dn_money($total) . '</p>' . ($unpriced ? '<p>' . dn_h($unpricedNote) . '</p>' : '')
    . '<p>' . dn_h($contact) . '</p><p>' . dn_h($shop) . '</p></div>';
$custSubject = "Your $shop order $reference";

// ---------- Send ----------
/** Sends a text + HTML email with mail(). Every header value here is fixed or already checked (no line breaks). */
function dn_send($to, $subject, $text, $html, $from, $replyTo, $envelopeFrom)
{
    $boundary = 'dn_' . bin2hex(random_bytes(12));
    $headers = array(
        'From: ' . $from,
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
    );
    if ($replyTo !== '') {
        $headers[] = 'Reply-To: ' . $replyTo;
    }
    $message = '--' . $boundary . "\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
        . '--' . $boundary . "\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html))
        . '--' . $boundary . "--\r\n";
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $params = $envelopeFrom !== '' ? '-f' . escapeshellarg($envelopeFrom) : '';
    return $params !== '' ? @mail($to, $encodedSubject, $message, implode("\r\n", $headers), $params)
                          : @mail($to, $encodedSubject, $message, implode("\r\n", $headers));
}

// 1. The shop. If this fails the order would be lost, so tell the customer to retry.
if (!dn_send($config['STORE_EMAIL'], $shopSubject, $shopText, $shopHtml, $config['MAIL_FROM'], $email, $config['ENVELOPE_FROM'])) {
    error_log("Dr No order $reference: could not email the shop");
    dn_fail(502, 'We could not send your order to the shop. Nothing was ordered. Please try again in a few minutes.');
}
// 2. The customer's copy. The shop already has the order, so a failure here is not fatal.
$receiptSent = dn_send($email, $custSubject, $custText, $custHtml, $config['MAIL_FROM'], $config['STORE_EMAIL'], $config['ENVELOPE_FROM']); // replies go to the shop
if (!$receiptSent) {
    error_log("Dr No order $reference: shop was emailed, customer copy failed");
}

error_log('Dr No order ' . $reference . ': ' . count($items) . ' item(s), receipt ' . ($receiptSent ? 'sent' : 'NOT sent')); // no customer details are logged
dn_reply(201, array('reference' => $reference, 'receipt_sent' => (bool)$receiptSent, 'items' => $items, 'total' => $total));
