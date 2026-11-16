// The only calls to the back end (drnos-backend): sending a completed order, and cancelling
// standing orders. The back end does not save anything. It checks the request and sends two emails
// (the shop and the customer).

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// One line of an order. standingOrder: true = "also order every next issue of this series".
export interface OrderLineRequest {
  id: string;
  quantity: number;
  standingOrder?: boolean;
}

// A standing order as the back end confirmed it (series worked out from its own catalog file).
export interface StandingOrderReceipt {
  series_title: string;
  series_key: string;
  starts_with_issue: number;
}

export interface OrderReceipt {
  reference: string; // e.g. DN-261106-7QK2; printed in both emails, not stored anywhere
  receipt_sent: boolean; // false if the customer's copy could not be emailed (the store still got the order)
  items: { id: string; title: string; quantity: number; unit_price: number | null }[];
  standing_orders: StandingOrderReceipt[]; // [] for a normal order
  total: number; // priced items only
}

export interface CancelReceipt {
  reference: string; // e.g. DN-C-261115-7QK2; printed in both emails, not stored anywhere
  receipt_sent: boolean; // false if the customer's copy could not be emailed (the shop still got it)
  cancelled: { series_key: string; series_title: string }[];
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// POST JSON to the back end. Its error messages are written for the customer, so they are shown as-is.
async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(json?.error || `Request failed (${res.status})`, res.status);
  return json as T;
}

export async function submitOrder(email: string, name: string, items: OrderLineRequest[]): Promise<OrderReceipt> {
  const receipt = await post<OrderReceipt>('/api/orders', { email, name, items });
  return { ...receipt, standing_orders: receipt.standing_orders ?? [] };
}

export async function cancelStandingOrders(
  email: string,
  name: string,
  series: { seriesKey: string; seriesTitle: string }[]
): Promise<CancelReceipt> {
  return post<CancelReceipt>('/api/standing-orders/cancel', { email, name, series });
}

export function formatPrice(price: number | null | undefined): string {
  return price === null || price === undefined ? 'Price to be confirmed' : `$${price.toFixed(2)}`;
}

// Total of the items that have a price (in cents, to avoid 0.1 + 0.2 rounding).
export function orderTotal(items: { price: number | null; quantity: number }[]): number {
  const cents = items
    .filter((i) => i.price !== null)
    .reduce((sum, i) => sum + Math.round((i.price as number) * 100) * i.quantity, 0);
  return cents / 100;
}
