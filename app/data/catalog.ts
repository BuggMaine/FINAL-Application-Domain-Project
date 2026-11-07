// This file is used to fetch the catalog data from the API route and define the Product interface.
export interface Product {
  id: string;
  issue: number;
  title: string;
  author: string;
  illustrator: string;
  type: string;
  publisher?: string;
  description: string;
  price: number;
  coverImage?: string;
}
// Fetches the catalog data from the API route and returns it as an array of Product objects.
export async function getCatalogFromCSV(): Promise<Product[]> {
  try {
    const res = await fetch('/api/catalog', { cache: 'no-store' }); // Disable caching to always get the latest data

    if (!res.ok) { // Check if the response is not OK (status code not in the range 200-299)
      const errorText = await res.text();
      console.error(`API returned HTTP ${res.status}:`, errorText || '(empty response body)');
      return [];
    }

    return await res.json();
  } catch (error) {
    console.error('Catalog fetch error:', error);
    return [];
  }
}
