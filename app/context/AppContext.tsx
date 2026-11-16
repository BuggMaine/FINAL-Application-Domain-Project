'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { OrderReceipt, orderTotal } from '@/app/lib/api';
import { Product } from '../data/catalog';

export interface CartLine {
  id: string;
  title: string;
  price: number;
  coverImage?: string | null;
  quantity: number;
  standingOrder?: boolean; // "also order every next issue of this series" (sent with the order)
}

type CartItemInfo = Omit<CartLine, 'quantity' | 'standingOrder'>;

// A standing order (recurring "every next issue" order), as the back end confirmed it.
// Kept ONLY in this browser (localStorage) so the site can show it, flag the next issue and offer
// to cancel it. The shop's email is the real record. Nothing personal (no email, no name) is kept.
export interface StandingOrder {
  seriesKey: string;
  seriesTitle: string;
  nextIssue: number; // the next issue the shop will set aside
  startedOn: string; // YYYY-MM-DD, this browser's date when it was placed
}

interface AppState {
  ready: boolean;
  cart: CartLine[];
  addToCart: (item: CartItemInfo, quantity?: number) => void;
  setQuantity: (id: string, quantity: number) => void;
  removeFromCart: (id: string) => void;
  setStandingOrder: (id: string, on: boolean) => void;
  clearCart: () => void;
  resetCart: () => void;
  itemCount: number;
  totalQty: number;
  total: number;
  reoccurringOrders: Product[];
  saveCartAsReoccurring: () => void;
  removeReoccurringOrder: (id: string) => void;
  clearReoccurringOrders: () => void;
  standingOrders: StandingOrder[];
  addStandingOrders: (receipt: Pick<OrderReceipt, 'standing_orders'>) => void;
  removeStandingOrders: (seriesKeys: string[]) => void;
  markIssueOrdered: (seriesKey: string, issue: number) => void;
}

export const CART_KEY = 'drnos_cart';
export const STANDING_ORDERS_KEY = 'drnos_standing_orders'; // localStorage; no email in the key or the value
const MAX_QTY = 99;

// Today's date in this browser, as YYYY-MM-DD.
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Reads the saved standing orders, skipping anything that does not look right (old or edited data).
function loadStandingOrders(): StandingOrder[] {
  try {
    const raw = localStorage.getItem(STANDING_ORDERS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is StandingOrder =>
        !!s &&
        typeof s.seriesKey === 'string' &&
        typeof s.seriesTitle === 'string' &&
        Number.isInteger(s.nextIssue) &&
        typeof s.startedOn === 'string'
    );
  } catch {
    return [];
  }
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [reoccurringOrders, setReoccurringOrders] = useState<Product[]>([]);
  const [standingOrders, setStandingOrders] = useState<StandingOrder[]>([]);

  // Function to load recurring orders based on active session email
  const loadUserOrders = () => {
    const activeEmail = sessionStorage.getItem('userEmail');
    if (activeEmail) {
      try {
        const saved = localStorage.getItem(`reoccurringOrders_${activeEmail}`);
        setReoccurringOrders(saved ? JSON.parse(saved) : []);
      } catch {
        setReoccurringOrders([]);
      }
    } else {
      setReoccurringOrders([]);
    }
  };

  // Load cart and listen for user login/logout events on mount
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const raw = sessionStorage.getItem(CART_KEY);
      if (raw) setCart(JSON.parse(raw));
    } catch { /* ignore */ }

    setStandingOrders(loadStandingOrders());
    loadUserOrders();
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */

    // Listen for custom login/logout triggers across the app
    const handleAuthChange = () => loadUserOrders();
    window.addEventListener('user-auth-changed', handleAuthChange);
    return () => window.removeEventListener('user-auth-changed', handleAuthChange);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { sessionStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* ignore */ }
  }, [cart, ready]);

  useEffect(() => {
    if (!ready) return;
    try {
      if (standingOrders.length > 0) localStorage.setItem(STANDING_ORDERS_KEY, JSON.stringify(standingOrders));
      else localStorage.removeItem(STANDING_ORDERS_KEY); // nothing left: leave no trace
    } catch { /* ignore */ }
  }, [standingOrders, ready]);

  const addToCart = useCallback((item: CartItemInfo, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.id === item.id);
      if (existing) {
        return prev.map((l) => (l.id === item.id ? { ...l, quantity: Math.min(MAX_QTY, l.quantity + quantity) } : l));
      }
      return [...prev, { ...item, quantity: Math.min(MAX_QTY, quantity) }];
    });
  }, []);

  const setQuantity = useCallback((id: string, quantity: number) => {
    setCart((prev) =>
      quantity <= 0
        ? prev.filter((l) => l.id !== id)
        : prev.map((l) => (l.id === id ? { ...l, quantity: Math.min(MAX_QTY, quantity) } : l))
    );
  }, []);

  const removeFromCart = useCallback((id: string) => setCart((prev) => prev.filter((l) => l.id !== id)), []);

  // Tick / untick "also order every next issue" on a cart line. Off = the flag is removed entirely.
  const setStandingOrder = useCallback((id: string, on: boolean) => {
    setCart((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        if (on) return { ...l, standingOrder: true };
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { standingOrder, ...rest } = l;
        return rest;
      })
    );
  }, []);

  // Saves what the SERVER confirmed (receipt.standing_orders), never what the browser asked for.
  // A series already in the list keeps its start date and gets the higher next issue.
  const addStandingOrders = useCallback((receipt: Pick<OrderReceipt, 'standing_orders'>) => {
    const confirmed = receipt.standing_orders ?? [];
    if (confirmed.length === 0) return;
    setStandingOrders((prev) => {
      const next = [...prev];
      for (const s of confirmed) {
        const i = next.findIndex((o) => o.seriesKey === s.series_key);
        if (i === -1) {
          next.push({ seriesKey: s.series_key, seriesTitle: s.series_title, nextIssue: s.starts_with_issue, startedOn: today() });
        } else if (s.starts_with_issue > next[i].nextIssue) {
          next[i] = { ...next[i], nextIssue: s.starts_with_issue };
        }
      }
      return next;
    });
  }, []);

  const removeStandingOrders = useCallback((seriesKeys: string[]) => {
    const remove = new Set(seriesKeys);
    setStandingOrders((prev) => prev.filter((o) => !remove.has(o.seriesKey)));
  }, []);

  // The customer ordered issue N of a series they have a standing order for: the next one is N + 1.
  const markIssueOrdered = useCallback((seriesKey: string, issue: number) => {
    setStandingOrders((prev) =>
      prev.map((o) => (o.seriesKey === seriesKey && issue + 1 > o.nextIssue ? { ...o, nextIssue: issue + 1 } : o))
    );
  }, []);
  const clearCart = useCallback(() => setCart([]), []);
  const resetCart = useCallback(() => {
    try { sessionStorage.removeItem(CART_KEY); } catch { /* ignore */ }
    setCart([]);
  }, []);

  const saveCartAsReoccurring = useCallback(() => {
    const activeEmail = sessionStorage.getItem('userEmail');
    if (!activeEmail) {
      alert('Please sign in to save a reoccurring order.');
      return;
    }

    const productsToSave: Product[] = cart.map((line) => ({
      id: line.id,
      issue: 0,
      title: line.title,
      author: 'Catalog Item',
      illustrator: 'Unknown',
      type: 'Catalog Order',
      description: '',
      price: line.price,
      coverImage: line.coverImage || '/DRNOSlogo.png',
    }));

    setReoccurringOrders((prevOrders) => {
      const existingIds = new Set(prevOrders.map((item) => item.id));
      const uniqueNewItems = productsToSave.filter((item) => !existingIds.has(item.id));
      const updatedOrders = [...prevOrders, ...uniqueNewItems];

      try {
        localStorage.setItem(`reoccurringOrders_${activeEmail}`, JSON.stringify(updatedOrders));
      } catch { /* ignore */ }

      return updatedOrders;
    });
  }, [cart]);

  const removeReoccurringOrder = useCallback((idToRemove: string) => {
    const activeEmail = sessionStorage.getItem('userEmail');
    setReoccurringOrders((prev) => {
      const updated = prev.filter((item) => item.id !== idToRemove);
      if (activeEmail) {
        try {
          localStorage.setItem(`reoccurringOrders_${activeEmail}`, JSON.stringify(updated));
        } catch { /* ignore */ }
      }
      return updated;
    });
  }, []);

  const clearReoccurringOrders = useCallback(() => {
    const activeEmail = sessionStorage.getItem('userEmail');
    setReoccurringOrders([]);
    if (activeEmail) {
      try {
        localStorage.removeItem(`reoccurringOrders_${activeEmail}`);
      } catch { /* ignore */ }
    }
  }, []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      cart,
      addToCart,
      setQuantity,
      removeFromCart,
      setStandingOrder,
      clearCart,
      resetCart,
      itemCount: cart.length,
      totalQty: cart.reduce((s, l) => s + l.quantity, 0),
      total: orderTotal(cart),
      reoccurringOrders,
      saveCartAsReoccurring,
      removeReoccurringOrder,
      clearReoccurringOrders,
      standingOrders,
      addStandingOrders,
      removeStandingOrders,
      markIssueOrdered,
    }),
    [
      ready,
      cart,
      addToCart,
      setQuantity,
      removeFromCart,
      setStandingOrder,
      clearCart,
      resetCart,
      reoccurringOrders,
      saveCartAsReoccurring,
      removeReoccurringOrder,
      clearReoccurringOrders,
      standingOrders,
      addStandingOrders,
      removeStandingOrders,
      markIssueOrdered,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}