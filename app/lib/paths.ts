// Where the app lives. On Buck's website it is a folder: https://www.drnos.com/OrderApp/
// Every link and file path that is NOT handled by Next.js itself (plain <img src>, window.location,
// fetch) must start with BASE_PATH. Use withBase('/DRNOSlogo.png') for those.
//
// Local development uses the same folder, so open http://localhost:3000/OrderApp
// To host somewhere else, set NEXT_PUBLIC_BASE_PATH (empty = the top of the site) and rebuild.

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '/OrderApp';

export const withBase = (path: string) => `${BASE_PATH}${path}`;

// Where orders.php and catalogs.php live (the same folder as the app on Buck's website).
// For local development, point it at wherever the order sender runs (see .env.local.example).
export const PHP_URL = process.env.NEXT_PUBLIC_PHP_URL ?? BASE_PATH;
