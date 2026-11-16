// Checks services/series.js: fixed examples first, then a pass over every row of the catalog CSV.
// Run: npm run test:series   (no server needed, nothing is written anywhere)
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { parseSeries, isStandardCover } = require('../src/services/series');

let passed = 0;
let failed = 0;

function test(label, fn) {
  try {
    fn();
    console.log(`  PASS  ${label}`);
    passed++;
  } catch (err) {
    console.log(`  FAIL  ${label}\n        ${err.message.split('\n').join('\n        ')}`);
    failed++;
  }
}

// Checks only the fields given in `expected`.
function expectSeries(title, expected, issueColumn) {
  const s = parseSeries(title, issueColumn);
  assert.ok(s, `expected a series for "${title}", got null`);
  for (const [field, value] of Object.entries(expected)) {
    assert.deepEqual(s[field], value, `${field} for "${title}"`);
  }
}

console.log('1. Examples');

test('VOID RIVALS #38 ratio variant: series, 38, next 39, not standard cover', () => {
  const t = 'VOID RIVALS #38 CVR D INC 1:25 NATE BELLEGARDE & JOHN VAR';
  expectSeries(t, { seriesKey: 'VOID RIVALS', seriesTitle: 'VOID RIVALS', issue: 38, nextIssue: 39, ofTotal: null, isFinal: false });
  assert.equal(isStandardCover(t), false);
});

test('SIGHT #5 (OF 5): final issue', () => {
  expectSeries('SIGHT #5 (OF 5)', { seriesKey: 'SIGHT', issue: 5, ofTotal: 5, isFinal: true, nextIssue: 6 });
});

test('SATANIC PANIC #3 (OF 4): next 4, not final', () => {
  expectSeries('SATANIC PANIC #3 (OF 4)', { seriesKey: 'SATANIC PANIC', issue: 3, ofTotal: 4, isFinal: false, nextIssue: 4 });
});

test('Dungeons & Dragons #3 (CVR A): key DUNGEONS & DRAGONS, standard cover', () => {
  const t = 'Dungeons & Dragons #3 (CVR A) (Esad Ribic)';
  expectSeries(t, { seriesKey: 'DUNGEONS & DRAGONS', seriesTitle: 'Dungeons & Dragons', issue: 3, nextIssue: 4 });
  assert.equal(isStandardCover(t), true);
});

test('Same key regardless of case and spacing', () => {
  assert.equal(parseSeries('DUNGEONS  &   DRAGONS #4 CVR A').seriesKey, parseSeries('Dungeons & Dragons #3 (CVR A)').seriesKey);
});

test('ROBIN HOOD (2026) #3: year kept in the series', () => {
  const t = 'ROBIN HOOD (2026) #3 CVR H INC 1:10 CHRIS ELIOPOULO VIRGIN VAR';
  expectSeries(t, { seriesKey: 'ROBIN HOOD (2026)', seriesTitle: 'ROBIN HOOD (2026)', issue: 3, nextIssue: 4 });
  assert.equal(isStandardCover(t), false);
});

test('AVENGERS: INCURSIONS #1 COVER A: series keeps inner ":", standard cover', () => {
  const t = 'AVENGERS: INCURSIONS #1 COVER A BY FRANCESCO MOBILI';
  expectSeries(t, { seriesKey: 'AVENGERS: INCURSIONS', issue: 1, nextIssue: 2 });
  assert.equal(isStandardCover(t), true);
});

test('STREET FIGHTER X KAMEN AMERICA #1 (ONE SHOT): null', () => {
  assert.equal(parseSeries('STREET FIGHTER X KAMEN AMERICA #1 (ONE SHOT)'), null);
});

test('PERSONA 5 TP VOL 16: null', () => {
  assert.equal(parseSeries('PERSONA 5 TP VOL 16'), null);
});

test('8 BIT SLASHER TP: null', () => {
  assert.equal(parseSeries('8 BIT SLASHER TP'), null);
});

console.log('2. Edge cases');

test('"(ONE-SHOT)" with a hyphen is also null', () => {
  assert.equal(parseSeries('EXQUISITE CORPSES BOOK OF THE DEAD #1 (ONE-SHOT) CVR G INC 1:100 TULA LOTAY VIRGIN VAR (MR)'), null);
});

test('Trailing ":" "-" "," removed from the series title', () => {
  expectSeries('B.P.R.D.: Declassified: #1 (CVR A)', { seriesTitle: 'B.P.R.D.: Declassified' });
  expectSeries('SOME SERIES - #2', { seriesTitle: 'SOME SERIES' });
  expectSeries('SOME SERIES, #2', { seriesTitle: 'SOME SERIES' });
});

test('Title wins over a different column-1 issue number', () => {
  expectSeries('ACTION COMICS #1106 CVR A CHRIS BRUNNER', { issue: 1106, nextIssue: 1107 }, '7');
});

test('No cover marker and no variant = standard cover', () => {
  assert.equal(isStandardCover('SIGHT #5 (OF 5)'), true);
});

test('Cover B, "VARIANT", "INC 1:" are not standard; "VARGAS" alone is not a variant', () => {
  assert.equal(isStandardCover('CATWOMAN #95 CVR B'), false);
  assert.equal(isStandardCover('HEIR #1 (OF 5) MCKELVIE VARIANT'), false);
  assert.equal(isStandardCover('STITCH #11 INC 1:5'), false);
  assert.equal(isStandardCover('SOME BOOK #2 CVR A JOSE VARGAS'), true);
});

test('IDW style: "#29 A Main" is standard; "#29 C Variant", "#29 D 1:10 INCV" are not', () => {
  assert.equal(isStandardCover('Hello Darkness #29 A Main (Dressed, Puebla)'), true);
  assert.equal(isStandardCover('Hello Darkness #29 C Variant (Full Art, Salcedo)'), false);
  assert.equal(isStandardCover('Hello Darkness #29 D 1:10 INCV (Full Art, Puebla)'), false);
  assert.equal(isStandardCover('My Little Pony: Friendship is Magic (2026) #3 C Connecting Cover (Full Art, Baldari)'), false);
  expectSeries('Hello Darkness #29 D 1:10 INCV (Full Art, Puebla)', { seriesKey: 'HELLO DARKNESS', issue: 29, nextIssue: 30 });
});

test('Empty or missing title is null', () => {
  assert.equal(parseSeries(''), null);
  assert.equal(parseSeries(undefined), null);
  assert.equal(parseSeries('#5 CVR A'), null); // nothing before "#"
});

// ---- Every row of the real catalog ----
console.log('3. The catalog CSV');

const dataDir = path.resolve(__dirname, '../data');
const file = process.env.CATALOG_FILE
  ? path.resolve(process.env.CATALOG_FILE)
  : path.join(dataDir, fs.readdirSync(dataDir).filter((f) => f.toLowerCase().endsWith('.csv')).sort()[0]);
const rows = parse(fs.readFileSync(file, 'utf8'), {
  relax_quotes: true,
  relax_column_count: true,
  skip_empty_lines: true,
  bom: true,
});

const hits = [];
for (const row of rows) {
  const title = String(row[2] ?? '').trim();
  const s = parseSeries(title, String(row[1] ?? '').trim());
  if (s) hits.push({ title, type: String(row[5] ?? '').trim() || '(blank)', s });
}
const finals = hits.filter((h) => h.s.isFinal);
const standard = hits.filter((h) => isStandardCover(h.title));
const byType = {};
for (const h of hits) byType[h.type] = (byType[h.type] || 0) + 1;

console.log(`  File:                    ${path.basename(file)}`);
console.log(`  Total rows:              ${rows.length}`);
console.log(`  Series issues:           ${hits.length}`);
console.log(`  Final issues:            ${finals.length}`);
console.log(`  Standard-cover issues:   ${standard.length}`);
console.log(`  Distinct series:         ${new Set(hits.map((h) => h.s.seriesKey)).size}`);
console.log(`  Series issues by type:   ${JSON.stringify(byType)}`);

const odd = hits.filter((h) => !['New Comic', '(blank)'].includes(h.type));
if (odd.length) {
  console.log('  Series issues whose type is not "New Comic" or blank (to review):');
  for (const h of odd.slice(0, 10)) console.log(`    [${h.type}] ${h.title}`);
}

console.log('  10 random examples (title -> seriesKey, next issue):');
const pool = [...hits];
for (let i = 0; i < 10 && pool.length; i++) {
  const [h] = pool.splice(Math.floor(Math.random() * pool.length), 1);
  const final = h.s.isFinal ? ' (final)' : '';
  console.log(`    ${h.title}\n      -> ${h.s.seriesKey}, next #${h.s.nextIssue}${final}`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
