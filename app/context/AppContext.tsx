'use client';

// The cart, shared by every page. It only lives in this browser (localStorage), never on the
// server, and it holds no customer details. It is emptied when an order is completed.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { orderTotal } from '@/app/lib/api';

export interface CartLine {
  id: string; // SKU from the CSV
  title: string;
  price: number; // 0 for PI (price inquiry) items, the shop confirms those by email
  coverImage?: string | null;
  quantity: number;
}

type CartItemInfo = Omit<CartLine, 'quantity'>;

interface AppState {
  ready: boolean; // false until localStorage has been read
  cart: CartLine[];
  addToCart: (item: CartItemInfo, quantity?: number) => void;
  setQuantity: (id: string, quantity: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  itemCount: number; // different items
  totalQty: number;
  total: number;
}

const CART_KEY = 'drnos_cart';
const MAX_QTY = 99; // the back end rejects more than 99 of one item

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);

  // localStorage only exists in the browser, so it is read after the first render
  // (reading it earlier would make the server and browser HTML differ).
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (raw) setCart(JSON.parse(raw));
    } catch { /* ignore a damaged cart */ }
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* ignore */ }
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

  const removeFromCart = useCallback((id: string) => setCart((prev) => prev.filter((l) => l.id !== id)), []);
  const clearCart = useCallback(() => setCart([]), []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      cart,
      addToCart,
      setQuantity,
      removeFromCart,
      clearCart,
      itemCount: cart.length,
      totalQty: cart.reduce((s, l) => s + l.quantity, 0),
      total: orderTotal(cart),
    }),
    [ready, cart, addToCart, setQuantity, removeFromCart, clearCart]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
