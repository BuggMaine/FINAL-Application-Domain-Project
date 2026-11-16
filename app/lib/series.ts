// Keep in sync with drnos-backend/src/services/series.js
//
// Works out, from a catalog title, which series a comic belongs to and what its next issue is.
// The front end uses this for DISPLAY only (e.g. which items can be a standing order, "next issue
// is in the catalog"). The back end parses the title again from its own CSV and decides.
//
// Examples:
//   "VOID RIVALS #38 CVR D INC 1:25 ..."   -> series VOID RIVALS, issue 38, next 39
//   "SIGHT #5 (OF 5)"                      -> final issue of a limited series
//   "Dungeons & Dragons #3 (CVR A) (...)"  -> key DUNGEONS & DRAGONS (case does not matter)
//   "PERSONA 5 TP VOL 16"                  -> null (no "#<number>": not a series issue)

export interface SeriesInfo {
  seriesKey: string; // upper case, whitespace collapsed: compare series with this
  seriesTitle: string; // as written in the catalog, e.g. "ROBIN HOOD (2026)"
  issue: number;
  ofTotal: number | null; // N in "(OF N)", or null for an ongoing series
  isFinal: boolean; // issue >= ofTotal
  nextIssue: number;
}

const ISSUE_RE = /^(.*?)\s*#\s*(\d+)\b(.*)$/;
const ONE_SHOT_RE = /\bONE[\s-]?SHOT\b/i; // "(ONE SHOT)" and "(ONE-SHOT)"
const OF_TOTAL_RE = /\(\s*OF\s+(\d+)\s*\)/i; // "(OF 5)"
const COVER_RE = /\b(?:CVR|COVER)\s+([A-Z])\b/i; // "CVR D", "COVER A", "(CVR A)"
const BARE_COVER_RE = /#\s*\d+\s+([A-Z])\b(?!:)/; // IDW style: "Hello Darkness #29 D 1:10 INCV"
const RATIO_RE = /\bINC\s+1:|\b1:\d+\b|\bINCV\b/i; // "INC 1:25", IDW "1:10 INCV" = ratio variant
const VARIANT_RE = /\bVAR(?:IANT)?\b/i; // whole word, so a name like "VARGAS" does not count

/** Same normalization the back end uses for series keys. */
export function normalizeSeriesKey(text: string): string {
  return text.toUpperCase().replace(/\s+/g, ' ');
}

/**
 * @param title        catalog title (CSV column 2)
 * @param issueColumn  CSV column 1. Only a hint: if it differs from the number after "#" in the
 *                     title, the title wins (same as the back end).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function parseSeries(title: string | null | undefined, issueColumn?: string | number): SeriesInfo | null {
  const match = ISSUE_RE.exec(String(title ?? '').trim());
  if (!match) return null;

  const [, before, number, rest] = match;
  if (ONE_SHOT_RE.test(rest)) return null;

  const seriesTitle = before.trim().replace(/[\s:,-]+$/, '');
  if (!seriesTitle) return null;

  const issue = Number(number); // the title wins over column 1
  const ofMatch = OF_TOTAL_RE.exec(rest);
  const ofTotal = ofMatch ? Number(ofMatch[1]) : null;

  return {
    seriesKey: normalizeSeriesKey(seriesTitle),
    seriesTitle,
    issue,
    ofTotal,
    isFinal: ofTotal !== null && issue >= ofTotal,
    nextIssue: issue + 1,
  };
}

/**
 * True for the standard cover: "CVR A" / "COVER A" / "(CVR A)" / IDW's "#29 A Main", or no cover
 * marker at all, and no ratio ("INC 1:", "1:10") or variant ("VAR") marker. Standing orders are
 * for this cover.
 */
export function isStandardCover(title: string | null | undefined): boolean {
  const text = String(title ?? '');
  if (RATIO_RE.test(text) || VARIANT_RE.test(text)) return false;
  const cover = COVER_RE.exec(text) || BARE_COVER_RE.exec(text);
  return !cover || cover[1].toUpperCase() === 'A';
}
