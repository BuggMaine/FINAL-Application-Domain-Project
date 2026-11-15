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
        } elseif ($c === '"') {
            $inQuotes = true;
        } elseif ($c === ',') {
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

/** Reads one catalog file into array(sku => array('title' => ..., 'price' => float or null)). Last duplicate SKU wins. */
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
        $catalog[$sku] = array('title' => $title, 'price' => $price);
    }
    return $catalog;
}
