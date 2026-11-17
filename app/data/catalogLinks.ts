import Papa from 'papaparse';
import { withBase } from '@/app/lib/paths';

// Buck's list of outside catalog links. It lives next to the catalog CSVs as `catalog-links.csv`
// (two columns: name, url; a header row is fine; a name with commas should be in quotes but still works without). Because the browser reads it each visit, Buck can
// change a moved link by editing one row on the server. No rebuild needed.
export interface CatalogLink {
  name: string;
  url: string;
}

export async function getCatalogLinks(): Promise<CatalogLink[]> {
  try {
    const res = await fetch(withBase('/catalog-links.csv'), { cache: 'no-store' });
    if (!res.ok) return [];
    const rows = Papa.parse<string[]>(await res.text(), { header: false, skipEmptyLines: true }).data;
    const links: CatalogLink[] = [];
    for (const row of rows) {
      // The web link is the last cell of the row; everything before it is the name. So a name that contains
      // commas still works even if it was not put in quotes.
      const url = (row[row.length - 1] ?? '').trim();
      const name = row.slice(0, -1).join(',').trim();
      // Skips the header row and anything that is not a real web link (no javascript: links).
      if (name && /^https?:\/\//i.test(url)) links.push({ name, url });
    }
    return links;
  } catch {
    return [];
  }
}
