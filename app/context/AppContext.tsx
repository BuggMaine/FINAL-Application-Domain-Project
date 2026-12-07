'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

export interface ParsedPrice {
  price: number;
  pi: boolean;
}

export function parseSpreadsheetPrice(rawValue: unknown): ParsedPrice {
  const raw = String(rawValue ?? '').trim();
  if (!raw) {
    return { price: 0, pi: false };
  }

  const hasPiToken = /\bPI\b/i.test(raw);
  const numericMatch = raw.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  const parsedNumber = numericMatch ? Number(numericMatch[0]) : 0;
  const price = Number.isFinite(parsedNumber) && parsedNumber > 0 ? parsedNumber : 0;

  return {
    price,
    pi: hasPiToken,
  };
}

export const isPI = (price: number | undefined | null, piFlag?: boolean): boolean =>
  Boolean(piFlag) ||
  price === undefined ||
  price === null ||
  Number.isNaN(Number(price)) ||
  Number(price) <= 0;

export const lineTotal = (
  price: number | undefined | null,
  quantity: number,
  piFlag?: boolean
): number => {
  if (piFlag) return 0;
  if (price === undefined || price === null || Number.isNaN(Number(price)) || Number(price) <= 0) {
    return 0;
  }
  return Number(price) * quantity;
};

export const formatPiTitle = (title: string, flaggedAsPi?: boolean): string => {
  const clean = title.trim();
  if (!flaggedAsPi) return clean;
  return clean.endsWith('*') ? clean : `${clean}*`;
};

export interface CartItemInfo {
  id: string;
  title: string;
  price: number;
  coverImage?: string;
  keyword?: string;
  issue?: number;
  catalog?: string;
  featured?: boolean;
  pi?: boolean;
}

export interface CartItem extends CartItemInfo {
  quantity: number;
}

export interface ReoccurringOrderItem extends CartItemInfo {
  quantity?: number;
  addedAt: string;
}

export interface SentOrderItem {
  id: string;
  title: string;
  quantity: number;
  unit_price: number | null;
  removalRequested?: boolean;
}

export interface SentOrder {
  reference: string;
  catalog: string;
  email: string;
  name: string;
  placedAt: string;
  items: SentOrderItem[];
}

export interface RecurringSeries {
  keyword: string;
  lastIssue: number;
  email: string;
  name: string;
}

export type ItemStyleVariant = 'featured-pi' | 'featured' | 'pi' | 'standard';

export function getItemStyleVariant(
  featured?: boolean,
  price?: number | undefined | null,
  piFlag?: boolean
): ItemStyleVariant {
  const itemIsFeatured = Boolean(featured);
  const itemIsPi = isPI(price, piFlag);
  if (itemIsFeatured && itemIsPi) return 'featured-pi';
  if (itemIsFeatured) return 'featured';
  if (itemIsPi) return 'pi';
  return 'standard';
}

export function getCardBorderClass(variant: ItemStyleVariant): string {
  switch (variant) {
    case 'featured-pi':
      return 'border-2 border-orange-500 ring-2 ring-amber-300 bg-amber-50/40';
    case 'featured':
      return 'border-2 border-amber-400';
    case 'pi':
      return 'border-2 border-orange-400';
    default:
      return 'border border-slate-200';
  }
}

interface PersistedState {
  cart: CartItem[];
  reoccurringOrders: ReoccurringOrderItem[];
  sentOrders: SentOrder[];
  recurringSeries: RecurringSeries[];
  orderNote: string;
}

const EMPTY_PERSISTED: PersistedState = {
  cart: [],
  reoccurringOrders: [],
  sentOrders: [],
  recurringSeries: [],
  orderNote: '',
};

const STORAGE_PREFIX = 'drnos_v1_';

function storageKey(email: string): string {
  return STORAGE_PREFIX + email.trim().toLowerCase();
}

// The cart, the Recurring Orders list and the sent orders are kept on this device (localStorage), under the
// customer's email, so they are still there after the browser or tab is closed and the same email is entered again.
// Nothing is sent to the server. Data saved by an older version of the app lived in sessionStorage; it is read
// once from there when nothing is saved yet, and from then on it is written to localStorage.
function readRaw(email: string): string | null {
  try {
    const fromDevice = localStorage.getItem(storageKey(email));
    if (fromDevice) return fromDevice;
  } catch {
    // localStorage unavailable (privacy mode): fall back to the tab's own storage below
  }
  try {
    return sessionStorage.getItem(storageKey(email));
  } catch {
    return null;
  }
}

function writeRaw(email: string, value: string) {
  try {
    localStorage.setItem(storageKey(email), value);
    return;
  } catch {
    // localStorage full or unavailable: keep it for this tab at least
  }
  try {
    sessionStorage.setItem(storageKey(email), value);
  } catch {
    // nothing else to try
  }
}

function readPersisted(email: string | null): PersistedState {
  if (!email || typeof window === 'undefined') return EMPTY_PERSISTED;
  try {
    const raw = readRaw(email);
    if (!raw) return EMPTY_PERSISTED;
    const parsed = JSON.parse(raw);
    return {
      cart: Array.isArray(parsed.cart) ? parsed.cart : [],
      reoccurringOrders: Array.isArray(parsed.reoccurringOrders) ? parsed.reoccurringOrders : [],
      sentOrders: Array.isArray(parsed.sentOrders) ? parsed.sentOrders : [],
      recurringSeries: Array.isArray(parsed.recurringSeries) ? parsed.recurringSeries : [],
      orderNote: typeof parsed.orderNote === 'string' ? parsed.orderNote : '',
    };
  } catch {
    return EMPTY_PERSISTED;
  }
}

interface AppContextType {
  userEmail: string | null;
  ready: boolean;
  setUserEmail: (email: string | null) => void;
  cart: CartItem[];
  addToCart: (product: CartItemInfo, quantity?: number) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  resetCart: () => void;
  reoccurringOrders: ReoccurringOrderItem[];
  addReoccurringOrder: (item: CartItemInfo, quantity?: number) => void;
  saveCartAsReoccurring: () => void;
  removeReoccurringOrder: (id: string) => void;
  clearReoccurringOrders: () => void;
  sentOrders: SentOrder[];
  recordSentOrder: (order: SentOrder) => void;
  markRemovalRequested: (reference: string, itemIds: string[]) => void;
  recurringSeries: RecurringSeries[];
  addRecurringSeries: (series: RecurringSeries) => void;
  removeRecurringSeries: (keywords: string[]) => void;
  orderNote: string;
  setOrderNote: (note: string) => void;
  itemCount: number;
  totalQty: number;
  piQty: number;
  total: number;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [userEmail, setUserEmailState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [reoccurringOrders, setReoccurringOrders] = useState<ReoccurringOrderItem[]>([]);
  const [sentOrders, setSentOrders] = useState<SentOrder[]>([]);
  const [recurringSeries, setRecurringSeries] = useState<RecurringSeries[]>([]);
  const [orderNote, setOrderNote] = useState<string>('');
  const activeEmailRef = useRef<string | null>(null);

  const applyPersisted = useCallback((email: string | null) => {
    const data = readPersisted(email);
    activeEmailRef.current = email;
    setCart(data.cart);
    setReoccurringOrders(data.reoccurringOrders);
    setSentOrders(data.sentOrders);
    setRecurringSeries(data.recurringSeries);
    setOrderNote(data.orderNote);
  }, []);

  useEffect(() => {
    try {
      const savedEmail = sessionStorage.getItem('userEmail');
      setUserEmailState(savedEmail);
      applyPersisted(savedEmail);
    } catch {
      // sessionStorage unavailable
    }
    setReady(true);
  }, [applyPersisted]);

  // The welcome page stores the email itself and then fires this event. Without listening for it, the cart was not
  // saved until the next full page load, so a reload (for example switching catalogs) emptied it.
  useEffect(() => {
    const onAuthChanged = () => {
      try {
        const email = sessionStorage.getItem('userEmail');
        setUserEmailState(email);
        applyPersisted(email);
      } catch {
        // sessionStorage unavailable
      }
    };
    window.addEventListener('user-auth-changed', onAuthChanged);
    return () => window.removeEventListener('user-auth-changed', onAuthChanged);
  }, [applyPersisted]);

  useEffect(() => {
    if (!ready) return;
    const email = activeEmailRef.current;
    if (!email) return;
    const payload: PersistedState = { cart, reoccurringOrders, sentOrders, recurringSeries, orderNote };
    writeRaw(email, JSON.stringify(payload));
  }, [ready, cart, reoccurringOrders, sentOrders, recurringSeries, orderNote]);

  // Prices, featured flags, and PI flags in saved/cart items from an earlier session can be stale
  // if the shop replaced a catalog CSV. Refresh them quietly from the CSV the item came from.
  const refreshedRef = useRef(false);
  useEffect(() => {
    if (!ready || refreshedRef.current) return;
    refreshedRef.current = true;
    const byCatalog = new Map<
      string,
      { id: string; price: number; featured: boolean; pi: boolean }[]
    >();
    for (const item of cart) {
      if (!item.catalog) continue;
      const list = byCatalog.get(item.catalog) ?? [];
      list.push({
        id: item.id,
        price: item.price,
        featured: Boolean(item.featured),
        pi: Boolean(item.pi),
      });
      byCatalog.set(item.catalog, list);
    }
    for (const item of reoccurringOrders) {
      if (!item.catalog) continue;
      const list = byCatalog.get(item.catalog) ?? [];
      list.push({
        id: item.id,
        price: item.price,
        featured: Boolean(item.featured),
        pi: Boolean(item.pi),
      });
      byCatalog.set(item.catalog, list);
    }
    if (byCatalog.size === 0) return;

    let cancelled = false;
    import('@/app/data/catalog')
      .then(({ getCatalogItems }) => {
        if (cancelled) return;
        for (const [catalogName, entries] of byCatalog.entries()) {
          getCatalogItems(catalogName)
            .then((products) => {
              if (cancelled || products.length === 0) return;
              const priceMap = new Map(products.map((p) => [p.id, p.price]));
              const featuredMap = new Map(products.map((p) => [p.id, p.featured]));
              const piMap = new Map(
                products.map((p) => [p.id, Boolean((p as { pi?: boolean }).pi)])
              );
              const changed = entries.some(
                (e) =>
                  (priceMap.has(e.id) && priceMap.get(e.id) !== e.price) ||
                  (featuredMap.has(e.id) && featuredMap.get(e.id) !== e.featured) ||
                  (piMap.has(e.id) && piMap.get(e.id) !== e.pi)
              );
              if (!changed) return;
              setCart((prev) =>
                prev.map((item) =>
                  item.catalog === catalogName
                    ? {
                        ...item,
                        price: priceMap.has(item.id) ? priceMap.get(item.id)! : item.price,
                        featured: featuredMap.has(item.id)
                          ? featuredMap.get(item.id)!
                          : item.featured,
                        pi: piMap.has(item.id) ? piMap.get(item.id)! : item.pi,
                      }
                    : item
                )
              );
              setReoccurringOrders((prev) =>
                prev.map((item) =>
                  item.catalog === catalogName
                    ? {
                        ...item,
                        price: priceMap.has(item.id) ? priceMap.get(item.id)! : item.price,
                        featured: featuredMap.has(item.id)
                          ? featuredMap.get(item.id)!
                          : item.featured,
                        pi: piMap.has(item.id) ? piMap.get(item.id)! : item.pi,
                      }
                    : item
                )
              );
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [ready, cart, reoccurringOrders]);

  const setUserEmail = useCallback((email: string | null) => {
    setUserEmailState(email);
    try {
      if (email) {
        sessionStorage.setItem('userEmail', email);
      } else {
        sessionStorage.removeItem('userEmail');
      }
    } catch {
      // ignore
    }
    applyPersisted(email);
  }, [applyPersisted]);

  const addToCart = useCallback((product: CartItemInfo, quantity = 1) => {
    const qtyToAdd = Math.max(1, Math.floor(Number(quantity) || 1));
    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex((item) => item.id === product.id);
      if (existingIndex > -1) {
        const updated = [...prevCart];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + qtyToAdd,
          featured: product.featured ?? updated[existingIndex].featured,
          pi: product.pi ?? updated[existingIndex].pi,
        };
        return updated;
      }
      return [...prevCart, { ...product, quantity: qtyToAdd }];
    });
  }, []);

  const removeFromCart = useCallback((id: string) => {
    setCart((prevCart) => prevCart.filter((item) => item.id !== id));
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prevCart) => prevCart.filter((item) => item.id !== id));
      return;
    }
    setCart((prevCart) =>
      prevCart.map((item) => (item.id === id ? { ...item, quantity } : item))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const resetCart = useCallback(() => {
    setCart([]);
    setOrderNote('');
  }, []);

  const addReoccurringOrder = useCallback((item: CartItemInfo, quantity = 1) => {
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    setReoccurringOrders((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                quantity: (i.quantity ?? 1) + qty,
                featured: item.featured ?? i.featured,
                pi: item.pi ?? i.pi,
              }
            : i
        );
      }
      return [...prev, { ...item, quantity: qty, addedAt: new Date().toISOString() }];
    });
  }, []);

  const saveCartAsReoccurring = useCallback(() => {
    setReoccurringOrders((prev) => {
      const next = [...prev];
      for (const item of cart) {
        const idx = next.findIndex((r) => r.id === item.id);
        if (idx > -1) {
          next[idx] = {
            ...next[idx],
            quantity: item.quantity,
            price: item.price,
            title: item.title,
            catalog: item.catalog ?? next[idx].catalog,
            featured: item.featured ?? next[idx].featured,
            pi: item.pi ?? next[idx].pi,
          };
        } else {
          next.push({
            id: item.id,
            title: item.title,
            price: item.price,
            coverImage: item.coverImage,
            keyword: item.keyword,
            issue: item.issue,
            catalog: item.catalog,
            featured: item.featured,
            pi: item.pi,
            quantity: item.quantity,
            addedAt: new Date().toISOString(),
          });
        }
      }
      return next;
    });
  }, [cart]);

  const removeReoccurringOrder = useCallback((id: string) => {
    setReoccurringOrders((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearReoccurringOrders = useCallback(() => {
    setReoccurringOrders([]);
  }, []);

  const recordSentOrder = useCallback((order: SentOrder) => {
    setSentOrders((prev) => [order, ...prev.filter((o) => o.reference !== order.reference)]);
  }, []);

  const markRemovalRequested = useCallback((reference: string, itemIds: string[]) => {
    const idSet = new Set(itemIds);
    setSentOrders((prev) =>
      prev.map((order) =>
        order.reference === reference
          ? {
              ...order,
              items: order.items.map((item) =>
                idSet.has(item.id) ? { ...item, removalRequested: true } : item
              ),
            }
          : order
      )
    );
  }, []);

  const addRecurringSeries = useCallback((series: RecurringSeries) => {
    const key = series.keyword.trim().toUpperCase();
    if (!key) return;
    setRecurringSeries((prev) => {
      const existing = prev.find((s) => s.keyword.toUpperCase() === key);
      if (existing) {
        return prev.map((s) =>
          s.keyword.toUpperCase() === key
            ? {
                ...s,
                lastIssue: Math.max(s.lastIssue, series.lastIssue),
                email: series.email || s.email,
                name: series.name || s.name,
              }
            : s
        );
      }
      return [...prev, { ...series, keyword: key }];
    });
  }, []);

  const removeRecurringSeries = useCallback((keywords: string[]) => {
    const upper = new Set(keywords.map((k) => k.toUpperCase()));
    setRecurringSeries((prev) => prev.filter((s) => !upper.has(s.keyword.toUpperCase())));
  }, []);

  const itemCount = cart.length;
  const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
  const piQty = cart.reduce(
    (sum, item) => (isPI(item.price, item.pi) ? sum + item.quantity : sum),
    0
  );
  const total = cart.reduce(
    (sum, item) => sum + lineTotal(item.price, item.quantity, item.pi),
    0
  );

  return (
    <AppContext.Provider
      value={{
        userEmail,
        ready,
        setUserEmail,
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        resetCart,
        reoccurringOrders,
        addReoccurringOrder,
        saveCartAsReoccurring,
        removeReoccurringOrder,
        clearReoccurringOrders,
        sentOrders,
        recordSentOrder,
        markRemovalRequested,
        recurringSeries,
        addRecurringSeries,
        removeRecurringSeries,
        orderNote,
        setOrderNote,
        itemCount,
        totalQty,
        piQty,
        total,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}