'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { orderTotal } from '@/app/lib/api';
import { Product } from '../data/catalog';
import { withBase } from '@/app/lib/paths';

export interface CartLine {
  id: string;
  title: string;
  price: number;
  coverImage?: string | null;
  quantity: number;
  keyword?: string; // series name (Title Keyword column), for the recurring option
  issue?: number;
  catalog?: string; // catalog file the item came from (an order checks each item against its own catalog)
  recurring?: boolean; // customer ticked "also order every new issue of this series"
}

// A saved item remembers how many the customer had in the cart (older saves have no quantity: treated as 1).
export type SavedItem = Product & { quantity?: number };

// PI = price inquiry: the catalog has no price (stored as 0), the shop confirms it later.
export const isPI = (price: number | null | undefined) => !(Number(price) > 0);

// Price of a whole line: unit price x quantity, worked out in cents so there are no rounding surprises.
export const lineTotal = (price: number, quantity: number) => (Math.round(price * 100) * quantity) / 100;

// A copy of an order that was sent, kept only in this browser so the customer can ask for an item to be removed.
export interface SentOrderItem {
  id: string;
  title: string;
  quantity: number;
  unit_price: number | null;
  catalog?: string;
  removalRequested?: boolean;
}
export interface SentOrder {
  reference: string;
  placedAt: string; // ISO date
  catalog: string;
  email: string;
  name: string;
  items: SentOrderItem[];
}
const MAX_SENT_ORDERS = 20; // oldest are dropped

type CartItemInfo = Omit<CartLine, 'quantity' | 'recurring'>;

// A series the customer set up as a recurring order. The shop keeps the real list (in its email);
// this copy, kept only in this browser, lets the customer see it and ask to stop it.
export interface RecurringSeries {
  keyword: string;
  lastIssue: number;
  startedOn: string; // YYYY-MM-DD
  email: string;
  name: string;
}
const MAX_RECURRING = 20;

interface AppState {
  ready: boolean;
  cart: CartLine[];
  addToCart: (item: CartItemInfo, quantity?: number) => void;
  setQuantity: (id: string, quantity: number) => void;
  removeFromCart: (id: string) => void;
  setRecurring: (id: string, on: boolean) => void;
  orderNote: string; // the customer's optional message to the shop (shared by checkout and reorder)
  setOrderNote: (note: string) => void;
  clearCart: () => void;
  resetCart: () => void;
  itemCount: number;
  totalQty: number;
  piQty: number;
  total: number;
  reoccurringOrders: SavedItem[];
  saveCartAsReoccurring: () => void;
  removeReoccurringOrder: (id: string) => void;
  clearReoccurringOrders: () => void;
  recurringSeries: RecurringSeries[];
  addRecurringSeries: (series: { series: string; last_issue: number }[], email: string, name: string) => void;
  noteIssuesOrdered: (lines: { keyword?: string; issue?: number }[]) => void;
  removeRecurringSeries: (keywords: string[]) => void;
  sentOrders: SentOrder[];
  addSentOrder: (order: SentOrder) => void;
  markRemovalRequested: (reference: string, itemIds: string[]) => void;
}

export const CART_KEY = 'drnos_cart';
const MAX_QTY = 99;

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [reoccurringOrders, setReoccurringOrders] = useState<SavedItem[]>([]);
  const [sentOrders, setSentOrders] = useState<SentOrder[]>([]);
  const [recurringSeries, setRecurringSeries] = useState<RecurringSeries[]>([]);
  const [orderNote, setOrderNote] = useState('');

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
      try {
        const sent = localStorage.getItem(`sentOrders_${activeEmail}`);
        setSentOrders(sent ? JSON.parse(sent) : []);
      } catch {
        setSentOrders([]);
      }
      try {
        const rec = localStorage.getItem(`recurringSeries_${activeEmail}`);
        setRecurringSeries(rec ? JSON.parse(rec) : []);
      } catch {
        setRecurringSeries([]);
      }
    } else {
      setReoccurringOrders([]);
      setSentOrders([]);
      setRecurringSeries([]);
    }
  };

  // Load cart and listen for user login/logout events on mount
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const raw = sessionStorage.getItem(CART_KEY);
      if (raw) setCart(JSON.parse(raw));
    } catch { /* ignore */ }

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

  const setRecurring = useCallback((id: string, on: boolean) => {
    setCart((prev) => prev.map((l) => (l.id === id ? { ...l, recurring: on } : l)));
  }, []);
  const removeFromCart = useCallback((id: string) => setCart((prev) => prev.filter((l) => l.id !== id)), []);
  const clearCart = useCallback(() => { setCart([]); setOrderNote(''); }, []);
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

    const productsToSave: SavedItem[] = cart.map((line) => ({
      quantity: line.quantity,
      id: line.id,
      issue: line.issue ?? 0,
      keyword: line.keyword,
      catalog: line.catalog,
      title: line.title,
      author: 'Catalog Item',
      illustrator: 'Unknown',
      type: 'Catalog Order',
      description: '',
      price: line.price,
      coverImage: line.coverImage || withBase('/DRNOSlogo.png'),
    }));

    setReoccurringOrders((prevOrders) => {
      // An item that is already saved keeps its place but takes the quantity from this cart.
      const newById = new Map(productsToSave.map((item) => [item.id, item]));
      const existingIds = new Set(prevOrders.map((item) => item.id));
      const updatedOrders = [
        ...prevOrders.map((item) => (newById.has(item.id) ? { ...item, quantity: newById.get(item.id)!.quantity } : item)),
        ...productsToSave.filter((item) => !existingIds.has(item.id)),
      ];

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

  const saveSent = (email: string | null, orders: SentOrder[]) => {
    if (!email) return;
    try { localStorage.setItem(`sentOrders_${email}`, JSON.stringify(orders)); } catch { /* ignore */ }
  };

  const addSentOrder = useCallback((order: SentOrder) => {
    const activeEmail = sessionStorage.getItem('userEmail');
    setSentOrders((prev) => {
      const updated = [order, ...prev.filter((o) => o.reference !== order.reference)].slice(0, MAX_SENT_ORDERS);
      saveSent(activeEmail, updated);
      return updated;
    });
  }, []);

  const markRemovalRequested = useCallback((reference: string, itemIds: string[]) => {
    const activeEmail = sessionStorage.getItem('userEmail');
    setSentOrders((prev) => {
      const updated = prev.map((o) =>
        o.reference === reference
          ? { ...o, items: o.items.map((i) => (itemIds.includes(i.id) ? { ...i, removalRequested: true } : i)) }
          : o
      );
      saveSent(activeEmail, updated);
      return updated;
    });
  }, []);

  const saveRecurring = (email: string | null, list: RecurringSeries[]) => {
    if (!email) return;
    try { localStorage.setItem(`recurringSeries_${email}`, JSON.stringify(list)); } catch { /* ignore */ }
  };

  // After an order: remember the series the shop confirmed (one entry per series, highest issue wins).
  const addRecurringSeries = useCallback((series: { series: string; last_issue: number }[], email: string, name: string) => {
    if (series.length === 0) return;
    const activeEmail = sessionStorage.getItem('userEmail');
    setRecurringSeries((prev) => {
      const next = [...prev];
      for (const s of series) {
        const at = next.findIndex((r) => r.keyword.toUpperCase() === s.series.toUpperCase());
        if (at >= 0) next[at] = { ...next[at], lastIssue: Math.max(next[at].lastIssue, s.last_issue), email, name };
        else next.push({ keyword: s.series, lastIssue: s.last_issue, startedOn: new Date().toISOString().slice(0, 10), email, name });
      }
      const limited = next.slice(0, MAX_RECURRING);
      saveRecurring(activeEmail, limited);
      return limited;
    });
  }, []);

  // Ordering an issue of a series that is already recurring moves "last ordered" forward.
  const noteIssuesOrdered = useCallback((lines: { keyword?: string; issue?: number }[]) => {
    const activeEmail = sessionStorage.getItem('userEmail');
    setRecurringSeries((prev) => {
      let changed = false;
      const next = prev.map((r) => {
        const top = Math.max(0, ...lines.filter((l) => l.keyword && l.keyword.toUpperCase() === r.keyword.toUpperCase()).map((l) => l.issue ?? 0));
        if (top > r.lastIssue) { changed = true; return { ...r, lastIssue: top }; }
        return r;
      });
      if (changed) saveRecurring(activeEmail, next);
      return changed ? next : prev;
    });
  }, []);

  const removeRecurringSeries = useCallback((keywords: string[]) => {
    const activeEmail = sessionStorage.getItem('userEmail');
    const gone = keywords.map((k) => k.toUpperCase());
    setRecurringSeries((prev) => {
      const next = prev.filter((r) => !gone.includes(r.keyword.toUpperCase()));
      saveRecurring(activeEmail, next);
      return next;
    });
  }, []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      cart,
      addToCart,
      setQuantity,
      removeFromCart,
      setRecurring,
      orderNote,
      setOrderNote,
      clearCart,
      resetCart,
      itemCount: cart.length,
      totalQty: cart.reduce((s, l) => s + l.quantity, 0),
      piQty: cart.filter((l) => isPI(l.price)).reduce((s, l) => s + l.quantity, 0),
      total: orderTotal(cart),
      reoccurringOrders,
      saveCartAsReoccurring,
      removeReoccurringOrder,
      clearReoccurringOrders,
      recurringSeries,
      addRecurringSeries,
      noteIssuesOrdered,
      removeRecurringSeries,
      sentOrders,
      addSentOrder,
      markRemovalRequested,
    }),
    [
      ready,
      cart,
      addToCart,
      setQuantity,
      removeFromCart,
      setRecurring,
      orderNote,
      setOrderNote,
      clearCart,
      resetCart,
      reoccurringOrders,
      saveCartAsReoccurring,
      removeReoccurringOrder,
      clearReoccurringOrders,
      recurringSeries,
      addRecurringSeries,
      noteIssuesOrdered,
      removeRecurringSeries,
      sentOrders,
      addSentOrder,
      markRemovalRequested,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}