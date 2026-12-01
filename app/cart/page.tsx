// Cart and checkout. The email and name typed here are sent with the order and are not kept anywhere.
'use client';

import CatalogLinks from '@/app/components/CatalogLinks';
import ScrollToTop from '../components/ScrollToTop';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, isPI, lineTotal, formatPiTitle, CartItem } from '@/app/context/AppContext';
import { OrderReceipt, submitOrder } from '@/app/lib/api';
import { withBase } from '@/app/lib/paths';
import { getCatalogName } from '@/app/data/catalog';

type CheckoutCartItem = CartItem & { recurring?: boolean };

export default function CartPage() {
  const router = useRouter();
  const {
    ready,
    cart,
    updateQuantity,
    removeFromCart,
    clearCart,
    total,
    recordSentOrder,
    addRecurringSeries,
    orderNote,
    setOrderNote,
    itemCount,
    totalQty,
    piQty,
  } = useApp();
  const [recurringById, setRecurringById] = useState<Record<string, boolean>>({});
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<OrderReceipt | null>(null);

  const items: CheckoutCartItem[] = cart.map((item) => ({
    ...item,
    recurring: Boolean(recurringById[item.id]),
  }));

  const setRecurring = (id: string, checked: boolean) => {
    setRecurringById((prev) => ({ ...prev, [id]: checked }));
  };

  const complete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const trimmedEmail = email.trim();
      const trimmedName = name.trim();
      const catalog = await getCatalogName();
      const receipt = await submitOrder(
        trimmedEmail,
        trimmedName,
        items.map((l) => ({
          id: l.id,
          quantity: l.quantity,
          ...(l.recurring ? { recurring: true } : {}),
          ...(l.catalog ? { catalog: l.catalog } : {}),
        })),
        orderNote.trim()
      );
      recordSentOrder({
        reference: receipt.reference,
        placedAt: new Date().toISOString(),
        catalog,
        email: trimmedEmail,
        name: trimmedName,
        items: receipt.items.map((i) => ({
          id: i.id,
          title: i.title,
          quantity: i.quantity,
          unit_price: i.unit_price,
        })),
      });
      if (Array.isArray(receipt.recurring)) {
        for (const r of receipt.recurring) {
          addRecurringSeries({
            keyword: r.series,
            lastIssue: r.last_issue,
            email: trimmedEmail,
            name: trimmedName,
          });
        }
      }
      setRecurringById({});
      clearCart();
      setEmail('');
      setDone(receipt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete your order. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = (e: React.MouseEvent) => {
    e.preventDefault();
    sessionStorage.clear();
    window.location.href = withBase('/');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  const piCount = done ? done.items.filter((i) => i.unit_price === null).length : 0;

  useEffect(() => {
    const savedEmail = sessionStorage.getItem('userEmail');
    if (savedEmail) {
      setEmail(savedEmail);
    }
  }, []);

  {/* Everything below until the next comment handles sidepanel and header design, logic, and content. */}
  return (
    <div className="bg-blue-400 min-h-screen relative overflow-x-clip">
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/25 backdrop-blur-sm z-40 transition-all"
        />
      )}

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

        <div className="p-4 space-y-3">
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
              Phone: (770)-422-4642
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

          <div className="bg-yellow-300 border border-amber-300 p-3 shadow-sm space-y-2 w-full box-border max-h-28 overflow-y-auto">
            <p className="text-black text-[11px] font-bold text-center">
              Online Deals
            </p>
            <p className="text-black text-[12px] font-medium text-left">
- Timely orders qualify for discount (see below)
            </p>
            <p className="text-black text-[12px] font-medium text-left">
- There must be 15 items ordered in a month to qualify for a discount
            </p>
            <p className="text-black text-[12px] font-medium text-left">
- Order must be paid in full to activate the order. Items will not be pulled unless paid beforehand!
            </p>
            <p className="text-black text-[12px] font-medium text-left">
- 10% discount: order must be paid in full by the 22nd of that order month.
            </p>
            <p className="text-black text-[12px] font-medium text-left">
- 5% discount: order must be paid in full by the 15th of the following month.
            </p>
            <p className="text-black text-[12px] font-medium text-left">
- No discount is offered on items ordered from the archived catalogs.
            </p>
          </div>

          <CatalogLinks />

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <button
              onClick={() => {
                router.push('/reoccurringOrder');
                setIsSidebarOpen(false);
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              Recurring Orders
            </button>

            <button
              onClick={() => {
                setIsSidebarOpen(false);
                router.push('/aboutTheDevs');
                console.log('Dev Team clicked');
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              About the Dev Team
            </button>

              {/* Sign out logic */}
            <button
              onClick={handleLogout}
              className="border-2 border-red-500 text-red-600 hover:bg-red-50 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Fixed Header */}
      <header className="fixed top-0 left-0 right-0 z-30 bg-[#1b2a4a] text-white p-3 md:px-6 shadow-md">
        <div className="max-w-md md:max-w-3xl lg:max-w-6xl mx-auto">
          {/* Side panel trigger */}
          <div className="flex items-center justify-between relative">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="text-white text-xl p-1 focus:outline-none cursor-pointer"
              aria-label="Open Sidebar"
            >
              ☰
            </button>

                {/* Main menu router */}
            <button
              onClick={() => router.push('/mainMenu')}
              className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap focus:outline-none cursor-pointer"
              aria-label="Back to Main Menu"
            >
              {/* Dr No's store logo */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={withBase('/DRNOSlogo.png')} alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
            </button>
          </div>

          {/* Search logic */}
          <form onSubmit={handleSearchSubmit} className="mt-2.5 relative w-full max-w-lg md:max-w-2xl mx-auto">
            <input
              type="text"
              className="w-full pl-3 pr-8 py-1.5 md:py-2 text-xs md:text-sm bg-white text-slate-800 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-gray-400 box-border"
              placeholder="Search comics, collectibles, items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </form>
        </div>
      </header>

      {/* Fixed White Subheader Bar */}
      <div className="fixed top-[100px] left-0 right-0 z-20 px-3 md:px-6">
        <div className="bg-white border-b border-slate-200 px-5 py-2 shadow-sm text-slate-800 flex items-center justify-between text-xs font-semibold max-w-md md:max-w-3xl lg:max-w-6xl mx-auto rounded-b-xl">
          <span>Items: {itemCount}</span>
          <span>Qty: {totalQty}</span>
          {piQty > 0 && <span>PI: {piQty}</span>}
          <span>Total: ${total.toFixed(2)}</span>
        </div>
      </div>

      {/* Top clearance for fixed header + subheader */}
      <div className="pt-40" />

      <main className="p-5 md:p-6 max-w-md md:max-w-3xl lg:max-w-6xl mx-auto space-y-4 mt-2 pb-12">
        {/* Receipt logic */}
        {done ? (
          <div className="bg-white rounded-2xl p-5 md:p-8 shadow-sm space-y-3 text-center max-w-xl mx-auto">
            <h2 className="text-2xl font-bold text-[#1b2a4a]">Order complete</h2>
            <p className="text-slate-700 text-sm">
              Reference: <span className="font-bold">{done.reference}</span>
            </p>
            <p className="text-slate-700 text-sm">
              {done.receipt_sent
                ? 'We emailed you a copy. Keep it: it is your record of this order.'
                : 'The shop received your order, but we could not email you a copy. Please save the reference above.'}
            </p>
            {done.recurring && done.recurring.length > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-left space-y-1">
                {done.recurring.map((r) => (
                  <p key={r.series} className="text-xs text-[#1b2a4a]">
                    Recurring order requested: <span className="font-bold">{r.series}</span>, every new issue after #{r.last_issue}.
                  </p>
                ))}
                <p className="text-xs text-slate-600">
                  The shop keeps your recurring list. Find it under &quot;Recurring Orders&quot; in the side panel, where you can also stop it.
                </p>
              </div>
            )}
            {/* Post order message */}
            <p className="text-slate-700 text-sm">
              Items with a price total <span className="font-bold">${done.total.toFixed(2)}</span>
              {piCount > 0 && ` (plus ${piCount} PI ${piCount === 1 ? 'item' : 'items'}, price confirmed by the shop)`}. There
              is no payment in the app: Dr. No&apos;s will contact you by email.
            </p>

            {/* Button that hyperlinks back to mainmenu after order is completed */}
            <p className="text-slate-500 text-xs">
              We do not keep your email or your order. Enter your email again next time.
            </p>
            <button
              onClick={() => router.push('/mainMenu')}
              className="w-full bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-700 cursor-pointer"
            >
              Keep Shopping
            </button>
          </div>
        ) : (
          <>
            <h2 className="text-2xl md:text-3xl font-bold text-[#1b2a4a] text-center lg:text-left">
              Your Cart
            </h2>
            {/* Condition for empoty carts */}
            {ready && items.length === 0 && (
              <div className="bg-white text-[#1b2a4a] text-center font-bold rounded-full shadow-md py-3 px-6">
                Your cart is empty.
              </div>
            )}

            <div className={items.length > 0 ? 'grid grid-cols-1 lg:grid-cols-[1fr_24rem] lg:items-start gap-6' : 'space-y-4'}>
              <div className="space-y-4">
                {items.map((line) => {
                  const itemIsPi = isPI(line.price, line.pi);
                  const productHref = `/product?id=${encodeURIComponent(line.id)}${line.catalog ? `&catalog=${encodeURIComponent(line.catalog)}` : ''}`;
                  return (
                    <div key={line.id} className="bg-white rounded-2xl p-3 md:p-4 shadow-sm flex items-start gap-3">
                      {/* Hyperlink for images on product covers. Links to priduct detail pages */}
                      {line.coverImage && (
                        <button
                          type="button"
                          onClick={() => router.push(productHref)}
                          className="shrink-0 focus:outline-none cursor-pointer"
                          aria-label={`View ${line.title}`}
                        >
                          {/* Imahes on product covers*/}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={line.coverImage}
                            alt={line.title}
                            className="h-20 w-14 object-contain rounded-md border border-slate-200 bg-white p-0.5 shadow-xs"
                          />
                        </button>
                      )}

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          {/* Clickable product name, redirects to product info */}
                          <button
                            type="button"
                            onClick={() => router.push(productHref)}
                            className="text-left font-semibold hover:underline cursor-pointer focus:outline-none block"
                          >
                            <p className="text-[#1b2a4a] text-sm break-words">
                              {formatPiTitle(line.title, itemIsPi)}
                            </p>
                          </button>

                          {itemIsPi && (
                            <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-800 border border-orange-300">
                              PI Item
                            </span>
                          )}
                        </div>

                        {/* Message set for PI items. sets color to orange text in cart.*/}
                        <p
                          className={
                            itemIsPi
                              ? 'text-orange-600 text-sm font-bold'
                              : 'text-emerald-600 text-sm font-bold'
                          }
                        >
                          {itemIsPi
                            ? 'Price to be confirmed'
                            : `$${lineTotal(line.price, line.quantity, line.pi).toFixed(2)}`}
                          {!itemIsPi && line.quantity > 1 && (
                            <span className="text-slate-500 text-xs font-normal">
                              {' '}
                              (${line.price.toFixed(2)} each)
                            </span>
                          )}
                        </p>

                        <div className="flex items-center gap-2">
                          {/* Buttons for changing quantity in cart (+, -) */}
                          <button
                            aria-label="Decrease quantity"
                            onClick={() => updateQuantity(line.id, line.quantity - 1)}
                            className="w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold cursor-pointer"
                          >
                            −
                          </button>
                          <span className="text-sm w-6 text-center text-slate-800">{line.quantity}</span>
                          <button
                            aria-label="Increase quantity"
                            onClick={() => updateQuantity(line.id, line.quantity + 1)}
                            className="w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold cursor-pointer"
                          >
                            +
                          </button>
                          {/* remove button */}
                          <button
                            onClick={() => removeFromCart(line.id)}
                            className="ml-auto text-xs text-red-600 font-semibold underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>

                        {/* Checklist fo rreoccurring orders. Pulls the name and sets to reoccurring if confirmed. */}
                        {line.keyword && (line.issue ?? 0) > 0 && (
                          <label className="flex items-start gap-2 pt-1 text-xs text-[#1b2a4a] cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={!!line.recurring}
                              onChange={(e) => setRecurring(line.id, e.target.checked)}
                            />
                            <span>
                              Also set aside every new issue of{' '}
                              <span className="font-bold">{line.keyword}</span> for me (recurring order)
                            </span>
                          </label>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {items.length > 0 && (
                <form onSubmit={complete} className="bg-white rounded-2xl p-4 md:p-5 shadow-sm space-y-3">
                  <div className="flex justify-between text-[#1b2a4a] font-bold">
                    <span>Total</span>
                    <span>${total.toFixed(2)}</span>
                  </div>

                  {/* Field for user name. Contains placeholder */}
                  <div className="space-y-1">
                    <label htmlFor="name" className="block text-xs font-semibold text-[#1b2a4a]">
                      Your name (required)
                    </label>
                    <input
                      id="name"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]"
                      placeholder="Your name"
                    />
                  </div>

                  {/* Field for user email on checkout. Contains placeholder */}
                  <div className="space-y-1">
                    <label htmlFor="email" className="block text-xs font-semibold text-[#1b2a4a]">
                      Your email (required)
                    </label>
                    <input
                      id="email"
                      type="email"
                      required
                      autoComplete="off"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a]"
                      placeholder="name@email.com"
                    />
                  </div>

                  <div className="space-y-1">
                    {/* For custom message boxe. Contains text field and placeholder values */}
                    <label htmlFor="note" className="block text-xs font-semibold text-[#1b2a4a]">
                      Message to the shop (optional)
                    </label>
                    <textarea
                      id="note"
                      rows={3}
                      maxLength={500}
                      value={orderNote}
                      onChange={(e) => setOrderNote(e.target.value)}
                      className="block w-full border border-[#1b2a4a] bg-white rounded-md p-2 text-[#1b2a4a] text-sm"
                      placeholder="Pickup time, variant preferences, questions..."
                    />
                    <p className="text-[11px] text-slate-400 text-right">{orderNote.length}/500</p>
                  </div>

                  <p className="text-xs text-slate-500">
                    We email your order to the shop and a copy to you. Your email and order are not saved on our server.
                  </p>

                  {error && (
                    <p
                      role="alert"
                      className="text-sm font-semibold text-red-800 bg-red-100 border border-red-300 rounded-md p-2"
                    >
                      {error}
                    </p>
                  )}

                  {/* Submit details for order. Contains loading message for stalled order, and confirmation message for completed orders. */}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-500 disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Placing your order...' : 'Complete Order'}
                  </button>
                </form>
              )}
            </div>

            {/* Return router for main menu */}
            <button
              onClick={() => router.push('/mainMenu')}
              className="mx-auto lg:mx-0 block text-white text-xs font-semibold bg-[#1b2a4a] hover:bg-[#1b2a4a]/80 py-1.5 px-3 rounded-lg transition cursor-pointer"
            >
              ← Back to Menu
            </button>
          </>
        )}
      </main>

      <ScrollToTop />
    </div>
  );
}