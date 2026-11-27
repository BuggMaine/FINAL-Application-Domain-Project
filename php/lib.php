<?php
// Shared helpers: reading the catalog CSV files. Written to work on PHP 7.2 and newer.
//
// Column positions of Buck's catalog CSV (no header row). If the export layout ever changes,
// this is the one place to edit (the website has the same list in app/data/catalog.ts).
define('DN_COL_SKU', 0);
define('DN_COL_TITLE', 1);
define('DN_COL_ISSUE', 2);
define('DN_COL_KEYWORD', 3);   // series name without the issue number
define('DN_COL_AUTHOR', 4);
define('DN_COL_ILLUSTRATOR', 5);
define('DN_COL_TYPE', 6);
define('DN_COL_PUBLISHER', 7);
define('DN_COL_DESCRIPTION', 8);
define('DN_COL_PRICE', 9);     // a number, "PI" (price inquiry) or empty
define('DN_COL_IMAGE', 10);

/** Reads CSV text into an array of rows. Handles quotes, "" inside quotes, and CR, LF or CRLF line ends. */
function dn_parse_csv($text)
{
    if (substr($text, 0, 3) === "\xEF\xBB\xBF") {
        $text = substr($text, 3); // byte order mark
    }
    // Buck's newer export is separated by TABS and its text is not wrapped in quotes (descriptions can start with a
    // quotation mark). A tab-separated file is read with quotes switched off; a comma-separated one is read as before.
    $firstLine = strtok(substr($text, 0, 20000), "\r\n");
    $tabbed = $firstLine !== false && substr_count($firstLine, "\t") >= 5;
    $delimiter = $tabbed ? "\t" : ',';
    $rows = array();
    $row = array();
    $field = '';
    $inQuotes = false;
    $len = strlen($text);
    for ($i = 0; $i < $len; $i++) {
        $c = $text[$i];
        if ($inQuotes) {
            if ($c === '"') {
                if ($i + 1 < $len && $text[$i + 1] === '"') {
                    $field .= '"';
                    $i++;
                } else {
                    $inQuotes = false;
                }
            } else {
                $field .= $c;
            }
        } elseif ($c === '"' && !$tabbed) {
            $inQuotes = true;
        } elseif ($c === $delimiter) {
            $row[] = $field;
            $field = '';
        } elseif ($c === "\r" || $c === "\n") {
            if ($c === "\r" && $i + 1 < $len && $text[$i + 1] === "\n") {
                $i++;
            }
            $row[] = $field;
            $field = '';
            if (count($row) > 1 || $row[0] !== '') {
                $rows[] = $row;
            }
            $row = array();
        } else {
            $field .= $c;
        }
    }
    if ($field !== '' || count($row) > 0) {
        $row[] = $field;
        $rows[] = $row;
    }
    return $rows;
}

/** Sort key so that "KSU_Nov26" comes after "KSU_Oct26": year * 12 + month, or 0 if the name has no month. */
function dn_catalog_month_key($name)
{
    $months = array('jan' => 1, 'feb' => 2, 'mar' => 3, 'apr' => 4, 'may' => 5, 'jun' => 6,
                    'jul' => 7, 'aug' => 8, 'sep' => 9, 'oct' => 10, 'nov' => 11, 'dec' => 12);
    if (preg_match('/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[_\- ]?(\d{2})(?!\d)/i', $name, $m)) {
        return (2000 + (int)$m[2]) * 12 + $months[strtolower($m[1])];
    }
    return 0;
}

/** Catalog files in a folder, newest first: array of array('name' => 'KSU_Nov26', 'file' => full path, 'modified' => time). */
function dn_list_catalogs($dir)
{
    $found = array();
    $files = glob(rtrim($dir, '/\\') . DIRECTORY_SEPARATOR . '*.csv');
    if ($files === false) {
        return array();
    }
    foreach ($files as $file) {
        $name = basename($file, '.csv');
        if (strtolower($name) === 'catalog-links' || strtolower($name) === 'featured') {
            continue; // special non-catalog CSVs (web links and featured items)
        }
        if (!preg_match('/^[A-Za-z0-9_\-]{1,60}$/', $name)) {
            continue; // only plain names can be requested by the website
        }
        $found[] = array('name' => $name, 'file' => $file, 'modified' => (int)filemtime($file));
    }
    usort($found, function ($a, $b) {
        $ka = dn_catalog_month_key($a['name']);
        $kb = dn_catalog_month_key($b['name']);
        if ($ka !== $kb) {
            return $kb - $ka;
        }
        return $b['modified'] - $a['modified'];
    });
    return $found;
}

/** Reads one catalog file into array(sku => array('title', 'price' (float or null), 'keyword' (series name), 'issue' (number, 0 if none))). Last duplicate SKU wins. */
function dn_load_catalog($file)
{
    $text = @file_get_contents($file);
    if ($text === false) {
        return null;
    }
    $catalog = array();
    foreach (dn_parse_csv($text) as $row) {
        $sku = isset($row[DN_COL_SKU]) ? trim($row[DN_COL_SKU]) : '';
        $title = isset($row[DN_COL_TITLE]) ? trim($row[DN_COL_TITLE]) : '';
        if ($sku === '' || $title === '') {
            continue;
        }
        $raw = isset($row[DN_COL_PRICE]) ? trim($row[DN_COL_PRICE]) : '';
        $price = (is_numeric($raw) && (float)$raw > 0) ? round((float)$raw, 2) : null; // "PI" or blank = no price yet
        $keyword = isset($row[DN_COL_KEYWORD]) ? trim($row[DN_COL_KEYWORD]) : '';
        $issue = isset($row[DN_COL_ISSUE]) && ctype_digit(trim($row[DN_COL_ISSUE])) ? (int)trim($row[DN_COL_ISSUE]) : 0;
        $catalog[$sku] = array('title' => $title, 'price' => $price, 'keyword' => $keyword, 'issue' => $issue);
    }
    return $catalog;
}

// ---------- Shared by orders.php and order-change.php ----------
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


/** Start of every endpoint: JSON headers, CORS, POST only, STORE_EMAIL set, not rate limited. */
function dn_begin_post($config, $limitMessage)
{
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
    if (dn_rate_limited((int)$config['RATE_LIMIT_MAX'], (int)$config['RATE_LIMIT_WINDOW'])) {
        dn_fail(429, $limitMessage);
    }
}

// ---------- Build the emails ----------
function dn_h($text)
{
    return htmlspecialchars((string)$text, ENT_QUOTES, 'UTF-8');
}
function dn_money($amount)
{
    return '$' . number_format($amount, 2);
}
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
