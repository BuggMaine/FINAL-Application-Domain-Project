// Loads the catalog. The website is plain files (no server of its own), so the browser downloads
// the catalog .csv from the app's folder (e.g. /OrderApp/KSU_Nov26.csv) and reads it here.
//
// Every catalog is its own CSV in the app's folder. Which one is shown:
//   1. ?catalog=KSU_Nov26 in the address (remembered for the rest of the visit in this tab)
//   2. otherwise the newest one, as listed by catalogs.php
//   3. otherwise NEXT_PUBLIC_DEFAULT_CATALOG (used when catalogs.php is not available, e.g. in development)
import Papa from 'papaparse';
import { BASE_PATH, PHP_URL } from '@/app/lib/paths';

export interface Product {
  id: string;
  issue: number;
  title: string;
  keyword?: string; // series name without the issue number (Buck's "Title Keyword" column)
  author: string;
  illustrator: string;
  type: string;
  publisher?: string;
  description: string;
  price: number;
  coverImage?: string;
}

// Column positions in Buck's CSV (there is no header row). If the export layout changes, edit only this list.
// orders.php has the same list (php/lib.php).
const COL = {
  sku: 0,
  title: 1,
  issue: 2,
  keyword: 3,
  author: 4,
  illustrator: 5,
  type: 6,
  publisher: 7,
  description: 8,
  price: 9, // a number, "PI" (price inquiry) or empty. PI and empty become price 0.
  image: 10, // looks like: <img src=%%%https://.../cover.jpg%%%>
};

const CATALOG_KEY = 'drnos_catalog';
const VALID_NAME = /^[A-Za-z0-9_-]{1,60}$/;
const DEFAULT_CATALOG = process.env.NEXT_PUBLIC_DEFAULT_CATALOG || 'KSU_Nov26';

// Turns one CSV row into a Product. Rows without a SKU or title are skipped (returns null).
function toProduct(row: string[]): Product | null {
  const id = (row[COL.sku] ?? '').trim();
  const title = (row[COL.title] ?? '').trim();
  if (!id || !title) return null;
  const price = parseFloat(row[COL.price]);
  const image = (row[COL.image] ?? '').match(/src=%%%(.*?)%%%/);
  return {
    id,
    issue: parseInt(row[COL.issue], 10) || 0,
    title,
    keyword: (row[COL.keyword] ?? '').trim() || undefined,
    author: row[COL.author] || 'Unknown Author',
    illustrator: row[COL.illustrator] || 'Unknown Illustrator',
    type: row[COL.type] || 'Unknown Type',
    publisher: row[COL.publisher] || 'Unknown Publisher',
    description: row[COL.description] || 'No description available.',
    price: Number.isFinite(price) && price > 0 ? price : 0,
    coverImage: image ? image[1].replace(/^http:\/\//, 'https://') : undefined, // an https page cannot show http images
  };
}

// The name of the catalog to show (see the order of choices at the top of this file).
let namePromise: Promise<string> | null = null;
export function getCatalogName(): Promise<string> {
  if (!namePromise) namePromise = resolveCatalogName();
  return namePromise;
}

async function resolveCatalogName(ignoreChosen = false): Promise<string> {
  try {
    if (ignoreChosen) sessionStorage.removeItem(CATALOG_KEY); // the chosen catalog did not load: go back to the newest
    const fromUrl = new URLSearchParams(window.location.search).get('catalog');
    if (!ignoreChosen && fromUrl && VALID_NAME.test(fromUrl)) {
      sessionStorage.setItem(CATALOG_KEY, fromUrl);
      return fromUrl;
    }
    const remembered = sessionStorage.getItem(CATALOG_KEY);
    if (!ignoreChosen && remembered && VALID_NAME.test(remembered)) return remembered;
  } catch {
    /* sessionStorage can be blocked: fall through to the newest catalog */
  }
  try {
    const res = await fetch(`${PHP_URL}/catalogs.php`, { cache: 'no-store' });
    if (res.ok) {
      const list = await res.json();
      if (typeof list?.latest === 'string' && VALID_NAME.test(list.latest)) return list.latest;
    }
  } catch {
    /* no list available: use the default */
  }
  return DEFAULT_CATALOG;
}

// One download and one read per catalog per page load, shared by every page.
const loaded = new Map<string, Promise<Product[]>>();

// Returns every item of the chosen catalog (the same shape the pages have always used).
export async function getCatalogFromCSV(): Promise<Product[]> {
  const name = await getCatalogName();
  const items = await loadOnce(name);
  if (items.length > 0) return items;

  // The chosen catalog is missing (a wrong ?catalog= in a link, say): fall back to the newest one.
  namePromise = resolveCatalogName(true);
  const fallback = await namePromise;
  return fallback === name ? items : loadOnce(fallback);
}

function loadOnce(name: string): Promise<Product[]> {
  let products = loaded.get(name);
  if (!products) {
    products = loadCatalog(name);
    loaded.set(name, products);
    products.then((items) => items.length === 0 && loaded.delete(name)); // do not remember a failure
  }
  return products;
}

async function loadCatalog(name: string): Promise<Product[]> {
  try {
    const res = await fetch(`${BASE_PATH}/${name}.csv`, { cache: 'no-cache' }); // re-checks with the server, so a replaced file shows up
    if (!res.ok) {
      console.error(`Catalog ${name}.csv could not be loaded (HTTP ${res.status})`);
      return [];
    }
    const parsed = Papa.parse<string[]>(await res.text(), { header: false, skipEmptyLines: true });
    const items = new Map<string, Product>(); // a repeated SKU keeps the last row, like the order sender does
    for (const row of parsed.data) {
      const product = toProduct(row);
      if (product) items.set(product.id, product);
    }
    return Array.from(items.values());
  } catch (error) {
    console.error('Catalog load error:', error);
    return [];
  }
}

// Loads featured.csv live from the server every time using BASE_PATH so edits show up instantly.
export async function getFeaturedFromCSV(fallbackCatalog?: Product[]): Promise<Product[]> {
  let featured: Product[] = [];
  try {
    const res = await fetch(`${BASE_PATH}/featured.csv?t=` + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const text = await res.text();
      // Guard against accidentally parsing HTML if the file isn't found
      if (!text.trim().startsWith('<!DOCTYPE') && !text.trim().startsWith('<html')) {
        const parsed = Papa.parse<string[]>(text, { header: false, skipEmptyLines: true });
        const items = new Map<string, Product>();
        for (const row of parsed.data) {
          const product = toProduct(row);
          if (product) items.set(product.id, product);
        }
        featured = Array.from(items.values());
      }
    }
  } catch (error) {
    console.error('Featured load error:', error);
  }

  const pool = featured.length > 0 ? featured : (fallbackCatalog ?? (await getCatalogFromCSV()));
  const shuffled = [...pool].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, 4);
}