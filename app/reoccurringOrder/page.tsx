'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/app/context/AppContext';
import { getCatalogFromCSV, Product } from '@/app/data/catalog';
import { cancelStandingOrders, CancelReceipt } from '@/app/lib/api';
import { parseSeries, isStandardCover } from '@/app/lib/series';

// "My Standing Orders": the standing orders kept in THIS browser (localStorage, no email or name).
// The shop's email is the real record; this list is a reminder and the way to ask for a cancellation.
function StandingOrdersSection() {
  const { ready, standingOrders, removeStandingOrders, addToCart } = useApp();
  const [catalog, setCatalog] = useState<Product[] | null>(null); // null = still loading
  const [selected, setSelected] = useState<string[]>([]); // series keys ticked for cancelling
  const [email, setEmail] = useState(''); // kept in this component only, never stored
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<CancelReceipt | null>(null);
  const [added, setAdded] = useState<string[]>([]); // product ids added to the cart from here

  // This month's catalog, to show "#N is in this month's catalog".
  useEffect(() => {
    let alive = true;
    getCatalogFromCSV().then((items) => {
      if (alive) setCatalog(items);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Pre-fill the email typed on the landing page (sessionStorage, same as the cart). Not saved anywhere.
  useEffect(() => {
    const savedEmail = sessionStorage.getItem('userEmail');
    // Browser storage only exists after hydration, so the pre-fill has to happen in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedEmail) setEmail(savedEmail);
  }, []);

  // For each standing order: the lowest issue >= nextIssue in the catalog, standard cover preferred.
  const inCatalog = useMemo(() => {
    const best = new Map<string, { product: Product; issue: number; standard: boolean }>();
    if (!catalog) return best;
    const wanted = new Map(standingOrders.map((o) => [o.seriesKey, o.nextIssue]));
    for (const product of catalog) {
      const s = parseSeries(product.title);
      if (!s) continue;
      const next = wanted.get(s.seriesKey);
      if (next === undefined || s.issue < next) continue;
      const standard = isStandardCover(product.title);
      const current = best.get(s.seriesKey);
      if (!current || s.issue < current.issue || (s.issue === current.issue && standard && !current.standard)) {
        best.set(s.seriesKey, { product, issue: s.issue, standard });
      }
    }
    return best;
  }, [catalog, standingOrders]);

  const toggle = (seriesKey: string, on: boolean) =>
    setSelected((prev) => (on ? [...prev, seriesKey] : prev.filter((k) => k !== seriesKey)));

  const cancel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDone(null);
    const chosen = standingOrders.filter((o) => selected.includes(o.seriesKey));
    if (chosen.length === 0) {
      setError('Tick at least one standing order to cancel.');
      return;
    }
    setBusy(true);
    try {
      const receipt = await cancelStandingOrders(
        email.trim(),
        name.trim(),
        chosen.map((o) => ({ seriesKey: o.seriesKey, seriesTitle: o.seriesTitle }))
      );
      // Remove only what the server confirmed it emailed to the shop.
      removeStandingOrders(receipt.cancelled.map((c) => c.series_key));
      setSelected([]);
      setDone(receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.'); // nothing removed
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 text-left">
      <h3 className="text-lg text-center font-bold text-[#1b2a4a]">My Standing Orders</h3>

      {done && (
        <div className="bg-white border-2 border-emerald-500 rounded-2xl p-4 shadow-sm space-y-1" role="status">
          <p className="text-emerald-700 font-bold text-sm">Cancellation sent</p>
          <p className="text-xs text-[#1b2a4a]">
            Reference: <span className="font-mono font-bold">{done.reference}</span>
          </p>
          <p className="text-xs text-[#1b2a4a] break-words">
            Cancelled: {done.cancelled.map((c) => c.series_title).join(', ')}
          </p>
          <p className="text-xs text-slate-500">
            {done.receipt_sent
              ? 'We emailed the shop and sent you a copy.'
              : 'We emailed the shop, but we could not email your copy. Keep the reference above.'}
          </p>
        </div>
      )}

      {!ready ? null : standingOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
          <p className="text-slate-500 text-sm">No standing orders yet. Tick &apos;Also order every next issue&apos; in your cart.</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {standingOrders.map((o) => {
              const match = inCatalog.get(o.seriesKey);
              const isAdded = match ? added.includes(match.product.id) : false;
              return (
                <div key={o.seriesKey} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2 box-border">
                  <label className="flex items-start gap-2 cursor-pointer min-h-11">
                    <input
                      type="checkbox"
                      checked={selected.includes(o.seriesKey)}
                      onChange={(e) => toggle(o.seriesKey, e.target.checked)}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-red-600 cursor-pointer"
                      aria-label={`Select ${o.seriesTitle} to cancel`}
                    />
                    <span className="min-w-0">
                      <span className="block text-[#1b2a4a] text-sm font-semibold break-words">{o.seriesTitle}</span>
                      <span className="block text-xs text-slate-500">Next issue: #{o.nextIssue}</span>
                    </span>
                  </label>

                  {match && (
                    <div className="border-t border-slate-100 pt-2 space-y-1">
                      <p className="text-xs font-semibold text-emerald-700">#{match.issue} is in this month&apos;s catalog</p>
                      <button
                        type="button"
                        disabled={isAdded}
                        onClick={() => {
                          const p = match.product;
                          addToCart({ id: p.id, title: p.title, price: p.price, coverImage: p.coverImage });
                          setAdded((prev) => [...prev, p.id]);
                        }}
                        className="w-full bg-red-600 hover:bg-red-500 disabled:bg-slate-400 text-white text-xs font-bold py-2 px-4 rounded-xl transition shadow-sm"
                      >
                        {isAdded ? 'Added to cart' : 'Add to cart'}
                      </button>
                      <p className="text-[11px] text-slate-500">
                        Just a reminder: the shop already has your standing order and will set this issue aside. Add it
                        only if you want it in this order.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={cancel} className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
            <p className="text-sm font-bold text-[#1b2a4a]">Cancel standing orders</p>
            <p className="text-xs text-slate-500">
              Tick the ones to cancel above. We email the shop and send you a copy. Your email is not saved.
            </p>
            <div className="space-y-1">
              <label htmlFor="cancel-email" className="block text-xs font-semibold text-[#1b2a4a]">Your email (required)</label>
              <input id="cancel-email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)}
                className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]" placeholder="name@email.com" />
            </div>
            <div className="space-y-1">
              <label htmlFor="cancel-name" className="block text-xs font-semibold text-[#1b2a4a]">Your name</label>
              <input id="cancel-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)}
                className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]" />
            </div>
            {error && <p className="text-xs text-red-600 font-semibold" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-red-600 hover:bg-red-500 disabled:bg-slate-400 text-white text-xs font-bold py-3 px-4 rounded-xl transition shadow-sm"
            >
              {busy ? 'Sending…' : `Cancel standing order(s)${selected.length ? ` (${selected.length})` : ''}`}
            </button>
          </form>
        </>
      )}
    </section>
  );
}

export default function MenuPage() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // State to manage sidebar visibility
  const [searchQuery, setSearchQuery] = useState(''); // State to manage the search input value
  const [featuredItems, setFeaturedItems] = useState<Product[]>([]); // State to hold the 4 random featured items from the CSV
  const router = useRouter(); // Next.js router for navigation
  const { reoccurringOrders, removeReoccurringOrder, clearReoccurringOrders,addToCart, resetCart, itemCount, totalQty, total } = useApp(); // Cart context state and actions

  //Logout event handler. Clears session data and redirects to the login page.
const handleLogout = (e: React.MouseEvent) => {
  e.preventDefault();
  sessionStorage.clear(); // Clears userEmail and all tab session data
  window.location.href = '/'; // Forces a full reload back to the login page
};

  // Handle search submission to route to search page
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  // Render the saved orders page.
  return (
    <div className="bg-blue-400 min-h-screen relative overflow-x-hidden">
      {/* Sidebar Overlay */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/25 backdrop-blur-sm z-40 transition-all"
        />
      )}

      {/* Sidebar Drawer */}
      <aside
        className={`fixed top-0 left-0 h-full w-64 bg-white text-black z-50 transform transition-transform duration-300 ease-in-out overflow-y-auto box-border ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 relative border-b border-slate-100">
          <h2 className="text-lg font-bold text-left text-[#1b2a4a]">
            Store Information
          </h2>
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="absolute top-4 right-4 text-slate-500 hover:text-slate-800 text-sm font-bold bg-slate-100 hover:bg-slate-200 w-7 h-7 rounded-full flex items-center justify-center transition-colors"
            aria-label="Close Sidebar"
          >
            ✕
          </button>
        </div>

        <div className="p-3 space-y-3 box-border">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <p className="text-gray-500 text-[11px] font-semibold text-left">
              Store Hours
            </p>
            <p className="text-[#1b2a4a] text-[13px] font-medium text-left">
              Mon – Sat: 11am – 8pm
            </p>
            <p className="text-[#1b2a4a] text-[13px] font-medium text-left">
              Sunday: 12pm – 6pm
            </p>
            <p className="text-gray-500 text-[10px] text-slate-500 font-normal">
              Open 363 days a year. Closed Thanksgiving and Christmas. Curbside pick-up available.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <p className="text-gray-500 text-[11px] font-semibold text-left">
              Contact Us
            </p>
            <p className="text-[#1b2a4a] text-[13px] font-medium text-left">
              Phone: (404) 633-4030
            </p>
            <p className="text-[#1b2a4a] text-[13px] font-medium text-left">
              Phone: (678) 903-3705
            </p>
            <p className="text-left">
              <a
                href="mailto:manager@drnos.com"
                className="text-blue-600 text-[13px] font-medium break-all hover:underline hover:text-blue-600"
              >
                manager@drnos.com
              </a>
            </p>
            <p className="text-left text-[12px] text-slate-500 font-normal">
              3372 Canton Rd #104, Marietta GA 300066
            </p>
          </div>

          <div className="bg-yellow-300 border border-amber-300 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <p className="text-black text-[11px] font-bold text-center">
              Online Deals
            </p>
            <p className="text-black text-[12px] font-medium text-center">
              Current mailing and order discounts show here.
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <button
              onClick={() => {
                router.push('/mainMenu');
                setIsSidebarOpen(false);
                console.log('Reoccurring Orders clicked');
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              Back to Main Menu
            </button>

            <button
              onClick={() => {
                setIsSidebarOpen(false);
                console.log('Dev Team clicked');
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              About the Dev Team
            </button>

            <button
              onClick={handleLogout}
              className="border-2 border-red-500 text-red-600 hover:bg-red-50 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Header */}
      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white p-3 shadow-md">
        <div className="flex items-center justify-between relative">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="text-white text-xl p-1 focus:outline-none"
            aria-label="Open Sidebar"
          >
            ☰
          </button>

          <button 
            onClick={() => router.push('/mainMenu')} 
            className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap focus:outline-none cursor-pointer"
            aria-label="Back to Main Menu"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/DRNOSlogo.png" alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
          </button>

          {/* Shopping Cart Icon */}
          <button onClick={() => router.push('/cart')} className="relative p-1" aria-label="Cart">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
            {itemCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </button>
        </div>

        {/* Connected Search Form */}
        <form onSubmit={handleSearchSubmit} className="mt-2.5 w-full max-w-lg mx-auto flex flex-col items-center gap-2">
          <input
            type="text"
            className="w-full pl-3 pr-8 py-1.5 text-xs bg-white text-slate-800 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-gray-400 box-border"
            placeholder="Search comics and games..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />


        </form>
      </header>

      {/* White Subheader Bar */}
      <div className="bg-white border-b border-slate-200 px-5 py-2 shadow-sm text-slate-800 flex items-center justify-between text-xs font-semibold max-w-md mx-auto rounded-b-xl">
        <span>Items: {itemCount}</span>
        <span>Qty: {totalQty}</span>
        <span>Total: ${total.toFixed(2)}</span>
      </div>

            {/* Main Content */}
      <main className="p-5 max-w-md mx-auto text-center space-y-4 mt-2 pb-12">
        <div className="flex justify-between items-center text-center">

        </div>

            <h2 className="text-2xl text-center font-bold text-[#1b2a4a] tracking-tight">
              Saved &amp; Standing Orders
            </h2>

        <StandingOrdersSection />

        <h3 className="text-lg text-center font-bold text-[#1b2a4a] pt-2">Saved Carts</h3>

        {/* Render saved orders or an empty state */}
        {reoccurringOrders.length > 0 ? (
          <div className="space-y-3">
            <div className="space-y-2">
              {reoccurringOrders.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex items-center justify-between box-border"
                >
                  <div
                    className="space-y-1 pr-2 truncate text-center cursor-pointer"
                    onClick={() => router.push(`/product/${item.id}`)} // Navigate to the product page
                    >
                    <p className="text-[#1b2a4a] text-sm text-center font-semibold truncate">{item.title}</p>
                    <p className="text-emerald-600 font-bold text-base text-center">
                      ${item.price?.toFixed(2)}
                    </p>
                  </div>
                  <button
                    onClick={() => removeReoccurringOrder(item.id)} // Remove the saved order
                    className="text-red-600 hover:text-red-500 font-bold text-sm p-2 transition-colors"
                    title="Remove item"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

{reoccurringOrders.length > 0 && (
            <button
              onClick={clearReoccurringOrders} // Clear all saved orders
              className="w-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold py-3 px-4 rounded-xl transition shadow-sm text-center"
            >
               Clear All
            </button>
          )}

          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
            <p className="text-slate-500 text-sm">You have no saved orders.</p>
            <p className="text-slate-400 text-xs mt-1">
              Save your cart on checkout. Access it here anytime!
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
      