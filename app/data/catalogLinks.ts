import Papa from 'papaparse';
import { withBase } from '@/app/lib/paths';

// Buck's list of outside catalog links. It lives next to the catalog CSVs as `catalog-links.csv`
// (two columns: name, url; a header row is fine). Because the browser reads it each visit, Buck can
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
      const name = (row[0] ?? '').trim();
      const url = (row[1] ?? '').trim();
      // Skips the header row and anything that is not a real web link (no javascript: links).
      if (name && /^https?:\/\//i.test(url)) links.push({ name, url });
    }
    return links;
  } catch {
    return [];
  }
}
