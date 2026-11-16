// Cart and checkout. The email and name typed here are sent with the order and are not kept anywhere.
'use client';

import { useState, useEffect, useLayoutEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/app/context/AppContext';
import { OrderReceipt, submitOrder } from '@/app/lib/api';
import { parseSeries } from '@/app/lib/series';

export default function CartPage() {
  const router = useRouter(); // Router for navigation
  const {
    ready, cart, setQuantity, removeFromCart, clearCart, total, itemCount, totalQty, saveCartAsReoccurring,
    setStandingOrder, standingOrders, addStandingOrders, markIssueOrdered,
  } = useApp(); // App context for cart state and actions
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // Sidebar state
  const [searchQuery, setSearchQuery] = useState(''); // Search query state
  // Always starts empty: the customer types their email for every order. It is sent with the order and never kept.
  const [email, setEmail] = useState(''); // Email state
  const [name, setName] = useState(''); // Customer name state
  const [busy, setBusy] = useState(false); // Busy state
  const [error, setError] = useState(''); // Error state
  const [done, setDone] = useState<OrderReceipt | null>(null); // Order receipt state

  // cacheComponents (next.config.ts) hides this page instead of unmounting it, so state survives
  // navigation. Clear the one-time checkout results when the page is hidden, so coming back shows the
  // cart, not the old "Order complete" screen. Name/email are kept. busy is NOT reset here: the
  // finally in complete() clears it, and clearing it mid-request could allow a duplicate order.
  useLayoutEffect(() => {
    return () => {
      setDone(null);
      setError('');
    };
  }, []);

  // Complete the order
  const complete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      // standingOrder is only sent on lines where it is ticked, so a normal order is sent exactly as before.
      const receipt = await submitOrder(
        email.trim(),
        name.trim(),
        cart.map((l) => (l.standingOrder ? { id: l.id, quantity: l.quantity, standingOrder: true } : { id: l.id, quantity: l.quantity }))
      );
      // Series this browser already had a standing order for, before this order.
      const hadStandingOrder = new Set(standingOrders.map((o) => o.seriesKey));
      addStandingOrders(receipt); // keeps the server-confirmed standing orders in this browser (none for a normal order)
      // Ordered an issue of a series already on standing order: the next one to set aside is the one after it.
      for (const item of receipt.items) {
        const s = parseSeries(item.title);
        if (s && hadStandingOrder.has(s.seriesKey)) markIssueOrdered(s.seriesKey, s.issue);
      }
      clearCart();
      setEmail('');
      setDone(receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete your order. Try again.');
    } finally {
      setBusy(false);
    }
  };

  // Handle logout
const handleLogout = (e: React.MouseEvent) => {
  e.preventDefault();
  sessionStorage.clear(); // Clears userEmail and all tab session data
  window.location.href = '/'; // Forces a full reload back to the login page
};

  // Handle search submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  // Count items with no unit price in the completed order
  const piCount = done ? done.items.filter((i) => i.unit_price === null).length : 0;

  // Ticked "every next issue" boxes, one per series (two covers of a series = one), for the summary.
  // Display only: the back end works the series out again from its own catalog file.
  const recurring = new Map<string, { seriesTitle: string; nextIssue: number }>();
  for (const line of cart) {
    const s = line.standingOrder ? parseSeries(line.title) : null;
    if (!s || s.isFinal) continue;
    const seen = recurring.get(s.seriesKey);
    if (!seen || s.nextIssue > seen.nextIssue) recurring.set(s.seriesKey, { seriesTitle: s.seriesTitle, nextIssue: s.nextIssue });
  }

  useEffect(() => {
    const savedEmail = sessionStorage.getItem('userEmail');
    if (savedEmail) {
      // Browser storage only exists after hydration, so the pre-fill has to happen in an effect.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEmail(savedEmail);
    }
  }, []);

  return (
    <div className="bg-blue-400 min-h-screen relative overflow-x-hidden">
      
      {/* Sidebar Overlay */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/25 backdrop-blur-sm z-40 transition-all"
        />
      )}

      {/* Sidebar */}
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
              Open 363 days a year. Closed Thanksgiving and Christmas. Curbside pick-up available.</p>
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
            {/* "Saved & Standing Orders" button in side panel (route is /reoccurringOrder) */}
<button
  onClick={() => {
    router.push('/reoccurringOrder');
    setIsSidebarOpen(false);
  }}
  className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
>
  Saved &amp; Standing Orders
</button>

            {/* not live on any page */}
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
        </div>

        <form onSubmit={handleSearchSubmit} className="mt-2.5 relative w-full max-w-lg mx-auto">
          <input
            type="text"
            className="w-full pl-3 pr-8 py-1.5 text-xs bg-white text-slate-800 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-gray-400 box-border"
            placeholder="Search comics, collectibles, items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </form>
      </header>

      <main className="p-5 max-w-md mx-auto space-y-4 mt-2 pb-12">
        {done ? (
          <div className="bg-white rounded-2xl p-5 shadow-sm space-y-3 text-center">
            <h2 className="text-2xl font-bold text-[#1b2a4a]">Order complete</h2>
            <p className="text-slate-700 text-sm">
              Reference: <span className="font-bold">{done.reference}</span>
            </p>
            <p className="text-slate-700 text-sm">
              {done.receipt_sent
                ? 'We emailed you a copy. Keep it: it is your record of this order.'
                : 'The shop received your order, but we could not email you a copy. Please save the reference above.'}
            </p>
            {done.standing_orders.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-left space-y-1">
                {done.standing_orders.map((s) => (
                  <p key={s.series_key} className="text-[#1b2a4a] text-sm break-words">
                    Standing order started: <span className="font-bold">{s.series_title}</span>, from #{s.starts_with_issue}
                  </p>
                ))}
                <p className="text-slate-500 text-xs">
                  The shop keeps your standing orders (in its email). This browser keeps a copy so you can see or cancel them.
                </p>
              </div>
            )}
            <p className="text-slate-700 text-sm">
              Items with a price total <span className="font-bold">${done.total.toFixed(2)}</span>
              {piCount > 0 && ` (plus ${piCount} PI ${piCount === 1 ? 'item' : 'items'}, price confirmed by the shop)`}. There
              is no payment in the app: Dr. No&apos;s will contact you by email.
            </p>
            <p className="text-slate-500 text-xs">We do not keep your email or your order. Enter your email again next time.</p>
            <button onClick={() => { setDone(null); router.push('/mainMenu'); }} className="w-full bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-700">
              Keep Shopping
            </button>
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-[#1b2a4a] text-center">Your Cart</h2>
            
            {ready && cart.length === 0 && (
              <div className="bg-white text-[#1b2a4a] text-center font-bold rounded-full shadow-md py-3 px-6">
                Your cart is empty.
              </div>
            )}

            {cart.map((line) => (
              <div key={line.id} className="bg-white rounded-2xl p-3 shadow-sm space-y-1">
                <button
                  type="button"
                  onClick={() => router.push(`/product/${line.id}`)}
                  className="text-left font-semibold hover:underline cursor-pointer focus:outline-none block w-full"
                >
                  <p className="text-[#1b2a4a] text-sm break-words">{line.title}</p>
                </button>
                <p className="text-emerald-600 text-sm font-bold">${line.price.toFixed(2)}</p>
                <div className="flex items-center gap-2">
                  <button aria-label="Decrease quantity" onClick={() => setQuantity(line.id, line.quantity - 1)} className="w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold">−</button>
                  <span className="text-sm w-6 text-center text-slate-800">{line.quantity}</span>
                  <button aria-label="Increase quantity" onClick={() => setQuantity(line.id, line.quantity + 1)} className="w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold">+</button>
                  <button onClick={() => removeFromCart(line.id)} className="ml-auto text-xs text-red-600 font-semibold underline">Remove</button>
                </div>
                {(() => {
                  // Recurring ("standing") order option: only for a numbered series issue that is not the last one.
                  const s = parseSeries(line.title);
                  if (!s) return null;
                  if (s.isFinal) return <p className="text-[11px] text-slate-400 pt-1">Last issue of this series.</p>;
                  return (
                    <label className="flex items-start gap-2 pt-2 mt-1 border-t border-slate-100 min-h-11 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!line.standingOrder}
                        onChange={(e) => setStandingOrder(line.id, e.target.checked)}
                        className="mt-0.5 h-5 w-5 shrink-0 accent-red-600 cursor-pointer"
                      />
                      <span className="text-xs text-[#1b2a4a] break-words">
                        Also order every next issue of <span className="font-bold">{s.seriesTitle}</span> (standard cover)
                      </span>
                    </label>
                  );
                })()}
              </div>
            ))}

            {cart.length > 0 && (
              <form onSubmit={complete} className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex justify-between text-[#1b2a4a] font-bold">
                  <span>Total</span>
                  <span>${total.toFixed(2)}</span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="name" className="block text-xs font-semibold text-[#1b2a4a]">Your name (required)</label>
                  <input id="name" type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)}
                    className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]" placeholder="Your name" />
                </div>

                <div className="space-y-1">
                  <label htmlFor="email" className="block text-xs font-semibold text-[#1b2a4a]">Your email (required)</label>
                  <input id="email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)}
                    className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]" placeholder="name@email.com" />
                </div>

                {recurring.size > 0 && (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5">
                    <p className="text-xs text-[#1b2a4a] break-words">
                      <span className="font-bold">Recurring orders:</span>{' '}
                      {[...recurring.values()].map((r) => `${r.seriesTitle} from #${r.nextIssue}`).join(', ')}
                    </p>
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-sm font-semibold text-red-800 bg-red-100 border border-red-300 rounded-md p-2">{error}</p>
                )}

                <button type="submit" disabled={busy} className="w-full bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-500 disabled:opacity-60">
                  {busy ? 'Placing your order...' : 'Complete Order'}
                </button>

                <p className="text-xs text-slate-500 text-center">OR</p>

                <button type="button" onClick={() => { saveCartAsReoccurring(); alert('Your order has been saved to Reoccurring Orders (Check Side Panel)'); }} disabled={busy} className="w-full bg-amber-300 text-[#1b2a4a] font-bold py-2.5 rounded-xl hover:bg-amber-200 disabled:opacity-60">
                  {busy ? 'Saving your order...' : 'Save Order'}
                </button>

                <p className="text-xs text-slate-500 text-center">
                  Your order will be saved in &quot;Saved &amp; Standing Orders&quot; on the side panel.
                </p>

              </form>
            )}

            <button onClick={() => router.push('/mainMenu')} className="mx-auto block text-white text-xs font-semibold bg-[#1b2a4a] hover:bg-[#1b2a4a]/80 py-1.5 px-3 rounded-lg transition">
              ← Back to Menu
            </button>
          </>
        )}
      </main>
    </div>
  );
}