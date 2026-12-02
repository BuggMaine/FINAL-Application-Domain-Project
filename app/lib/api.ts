// The only call to the order sender: sending a completed order.
// On Buck's website that is orders.php (the php folder), which sits next to the app.
// It does not save anything. It checks the order and sends two emails.
import { PHP_URL } from '@/app/lib/paths';

// Where orders are sent. For local development with the Node back end, set NEXT_PUBLIC_ORDER_URL (see .env.local.example).
export const ORDER_URL = process.env.NEXT_PUBLIC_ORDER_URL || `${PHP_URL}/orders.php`;

export interface OrderReceipt {
  reference: string; // e.g. DN-261106-7QK2; printed in both emails, not stored anywhere
  receipt_sent: boolean; // false if the customer's copy could not be emailed (the store still got the order)
  items: { id: string; title: string; quantity: number; unit_price: number | null }[];
  total: number; // priced items only
  recurring?: { series: string; last_issue: number }[]; // series the shop was asked to set aside (empty for a normal order)
}

// Where item-removal requests are sent (order-change.php sits next to orders.php).
export const CHANGE_URL = process.env.NEXT_PUBLIC_CHANGE_URL || `${PHP_URL}/order-change.php`;

export interface RemovalReceipt {
  reference: string; // e.g. DN-R-261116-7QK2, printed in both emails
  order_reference: string;
  receipt_sent: boolean;
  items: { id: string; title: string; quantity: number }[];
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function submitOrder(
  email: string,
  name: string,
  items: { id: string; quantity: number; recurring?: boolean; catalog?: string }[],
  note = ''
): Promise<OrderReceipt> {
  let res: Response;
  try {
    const { getCatalogName } = await import('@/app/data/catalog');
    const catalog = await getCatalogName(); // so prices are checked against the catalog the customer was looking at
    res = await fetch(ORDER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, items, catalog, note }),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error || `Request failed (${res.status})`, res.status);
  return body as OrderReceipt;
}

// Asks the shop to remove items from an order that was already sent. The server only emails; it saves nothing.
export async function requestItemRemoval(
  email: string,
  name: string,
  reference: string,
  catalog: string,
  items: { id: string; title: string; quantity: number }[]
): Promise<RemovalReceipt> {
  let res: Response;
  try {
    res = await fetch(CHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, reference, catalog, items }),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error || `Request failed (${res.status})`, res.status);
  return body as RemovalReceipt;
}

// Asks the shop to stop setting aside new issues of these series. The server only emails; it saves nothing.
export async function stopRecurringSeries(email: string, name: string, keywords: string[]): Promise<{ reference: string; receipt_sent: boolean; series: string[] }> {
  let res: Response;
  try {
    res = await fetch(CHANGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, kind: 'stop-series', series: keywords.map((keyword) => ({ keyword })) }),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error || `Request failed (${res.status})`, res.status);
  return body;
}

export function formatPrice(price: number | null | undefined): string {
  return price === null || price === undefined ? 'Price will be listed in Confirmation Email' : `$${price.toFixed(2)}`;
}

// Total of the items that have a price (in cents, to avoid 0.1 + 0.2 rounding).
export function orderTotal(items: { price: number | null; quantity: number }[]): number {
  const cents = items
    .filter((i) => i.price !== null)
    .reduce((sum, i) => sum + Math.round((i.price as number) * 100) * i.quantity, 0);
  return cents / 100;
}