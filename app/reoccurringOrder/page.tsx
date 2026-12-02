// Page for reoccurring orders. Currently being reworked. Orders are saved regarding series name, not series issue/volume/release. Allows users to resubmit for the current ordered comic.

'use client';

import CatalogLinks from '@/app/components/CatalogLinks';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp, lineTotal } from '@/app/context/AppContext';
import { getCatalogFromCSV, Product } from '@/app/data/catalog';
import { withBase } from '@/app/lib/paths';
import { requestItemRemoval, stopRecurringSeries } from '@/app/lib/api';
import type { SentOrder, SentOrderItem, RecurringSeries } from '@/app/context/AppContext';
import ScrollToTop from '../components/ScrollToTop';

const isCoverA = (title: string) => /\b(COVER|CVR) A\b/i.test(title);

function RecurringSection() {
  const { ready, recurringSeries, removeRecurringSeries, addToCart } = useApp();
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    getCatalogFromCSV().then((items) => { if (alive) setCatalog(items); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const nextIssue = (s: RecurringSeries): Product | null => {
    const rows = catalog.filter((p) => p.keyword && p.keyword.toUpperCase() === s.keyword.toUpperCase() && p.issue > s.lastIssue);
    if (rows.length === 0) return null;
    const lowest = Math.min(...rows.map((p) => p.issue));
    const issueRows = rows.filter((p) => p.issue === lowest);
    return issueRows.find((p) => isCoverA(p.title)) ?? issueRows[0];
  };

  const toggle = (keyword: string) =>
    setSelected((prev) => (prev.includes(keyword) ? prev.filter((k) => k !== keyword) : [...prev, keyword]));

  const stop = async () => {
    const chosen = recurringSeries.filter((s) => selected.includes(s.keyword));
    if (chosen.length === 0) { setError('Tick at least one series to stop.'); return; }
    if (!window.confirm(`Ask the shop to stop setting aside: ${chosen.map((s) => s.keyword).join(', ')}?`)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const receipt = await stopRecurringSeries(chosen[0].email, chosen[0].name, chosen.map((s) => s.keyword));
      removeRecurringSeries(chosen.map((s) => s.keyword));
      setSelected([]);
      setMessage(`Request ${receipt.reference} sent to the shop.${receipt.receipt_sent ? ' We emailed you a copy.' : ''}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your request. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 pt-4">
      <h3 className="text-lg md:text-xl text-center font-bold text-[#1b2a4a]">Recurring Series</h3>
      {message && <p role="status" className="text-sm font-semibold text-emerald-800 bg-emerald-100 border border-emerald-300 rounded-md p-2">{message}</p>}
      {error && <p role="alert" className="text-sm font-semibold text-red-800 bg-red-100 border border-red-300 rounded-md p-2">{error}</p>}
      {!ready ? null : recurringSeries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
          <p className="text-slate-500 text-sm">No recurring series yet.</p>
          <p className="text-slate-400 text-xs mt-1">In your cart, tick &quot;Add to my Recurring Order List&quot; on an issue of a series.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
            {recurringSeries.map((s) => {
              const next = nextIssue(s);
              return (
                <div key={s.keyword} className="h-full bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-2 text-left">
                  <div className="space-y-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" aria-label={`Select ${s.keyword} to stop`} checked={selected.includes(s.keyword)} onChange={() => toggle(s.keyword)} />
                      <span className="text-[#1b2a4a] text-sm font-bold break-words">{s.keyword}</span>
                    </label>
                    <p className="text-slate-600 text-xs pl-5">Last ordered: #{s.lastIssue}</p>
                    <Link href={`/search?series=${encodeURIComponent(s.keyword)}`} className="block pl-5 text-xs text-blue-700 font-semibold underline">
                      View all issues of this series
                    </Link>
                  </div>
                  {next ? (
                    <div className="flex items-center justify-between gap-2 pl-5 pt-1">
                      <p className="text-emerald-700 text-xs font-semibold">#{next.issue} is in this month&apos;s catalog</p>
                      <button
                        type="button"
                        className="text-xs text-red-600 font-semibold underline shrink-0 cursor-pointer"
                        onClick={() => addToCart({ id: next.id, title: next.title, price: next.price, coverImage: next.coverImage, keyword: next.keyword, issue: next.issue, catalog: next.catalog })}
                      >
                        Add to order
                      </button>
                    </div>
                  ) : (
                    <p className="text-slate-500 text-xs pl-5">No newer issue in this month&apos;s catalog yet.</p>
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={stop}
            disabled={busy}
            className="w-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold py-3 px-4 rounded-xl transition shadow-sm disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Sending...' : `Stop selected series${selected.length ? ` (${selected.length})` : ''}`}
          </button>
          <p className="text-xs text-white text-center">The shop keeps your recurring list. Stopping emails the shop and sends you a copy.</p>
        </>
      )}
    </section>
  );
}

function SentOrdersSection({ orders, onRequested }: { orders: SentOrder[]; onRequested: (reference: string, ids: string[]) => void }) {
  const [busyKey, setBusyKey] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const remove = async (order: SentOrder, item: SentOrderItem) => {
    if (!window.confirm(`Ask the shop to remove "${item.title}" from order ${order.reference}?`)) return;
    setBusyKey(order.reference + item.id); setError(''); setMessage('');
    try {
      const receipt = await requestItemRemoval(order.email, order.name, order.reference, order.catalog, [
        { id: item.id, title: item.title, quantity: item.quantity },
      ]);
      onRequested(order.reference, [item.id]);
      setMessage(`Request ${receipt.reference} sent to the shop.${receipt.receipt_sent ? ' We emailed you a copy.' : ''} The shop will confirm by email.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your request. Try again.');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <section className="space-y-3 pt-4">
      <h3 className="text-lg md:text-xl text-center font-bold text-[#1b2a4a]">Remove an Ordered Item</h3>
      <p className="text-xs md:text-sm text-white text-center">Orders you sent from this browser. Remove asks the shop to take that item off.</p>
      {message && <p role="status" className="text-sm font-semibold text-emerald-800 bg-emerald-100 border border-emerald-300 rounded-md p-2">{message}</p>}
      {error && <p role="alert" className="text-sm font-semibold text-red-800 bg-red-100 border border-red-300 rounded-md p-2">{error}</p>}
      {orders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
          <p className="text-slate-500 text-sm">No sent orders in this browser yet.</p>
          <p className="text-slate-400 text-xs mt-1">After you complete an order, its items show here so you can ask the shop to remove one.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div key={order.reference} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2 text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[#1b2a4a] text-sm font-bold">Order {order.reference}</p>
                <p className="text-slate-500 text-xs">{new Date(order.placedAt).toLocaleDateString()}</p>
              </div>
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <div className="min-w-0">
                    <p className="text-[#1b2a4a] text-sm font-semibold break-words">{item.title}</p>
                    <p className="text-slate-600 text-xs">
                      Qty: {item.quantity} · {item.unit_price === null || !(item.unit_price > 0) ? 'Price will be listed in Confirmation Email' : `$${lineTotal(item.unit_price, item.quantity).toFixed(2)}${item.quantity > 1 ? ` ($${item.unit_price.toFixed(2)} each)` : ''}`}
                    </p>
                  </div>
                  {item.removalRequested ? (
                    <span className="text-xs font-semibold text-slate-500 shrink-0">Removal requested</span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyKey !== ''}
                      onClick={() => remove(order, item)}
                      className="text-xs text-red-600 font-semibold underline shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      {busyKey === order.reference + item.id ? 'Sending...' : 'Remove'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function MenuPage() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();
  const { itemCount, totalQty, piQty, total, sentOrders, markRemovalRequested } = useApp();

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
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="absolute top-4 right-4 text-slate-500 hover:text-slate-800 text-sm font-bold bg-slate-100 hover:bg-slate-200 w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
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
              Timely orders qualify for discount (see below)
            </p>
            <p className="text-black text-[12px] font-medium text-left">
              There must be 15 items ordered in a month to qualify for a discount
            </p>
            <p className="text-black text-[12px] font-medium text-left">
              Order must be paid in full to activate the order. Items will not be pulled unless paid beforehand!
            </p>
            <p className="text-black text-[12px] font-medium text-left">
              10% discount: order must be paid in full by the 22nd of that order month.
            </p>
            <p className="text-black text-[12px] font-medium text-left">
              5% discount: order must be paid in full by the 15th of the following month.
            </p>
            <p className="text-black text-[12px] font-medium text-left">
              No discount is offered on items ordered from the archived catalogs.
            </p>
          </div>

          <CatalogLinks />

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <button
              type="button"
              onClick={() => {
                router.push('/reoccurringOrder');
                setIsSidebarOpen(false);
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm cursor-pointer"
            >
              Recurring Orders
            </button>

            <button
              type="button"
              onClick={() => {
                router.push('/aboutTheDevs');
                setIsSidebarOpen(false);
                console.log('Dev Team clicked');
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm cursor-pointer"
            >
              About the Dev Team
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="border-2 border-red-500 text-red-600 hover:bg-red-50 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Fixed Header */}
      <header className="fixed top-0 left-0 right-0 z-30 bg-[#1b2a4a] text-white p-3 md:px-6 shadow-md">
        <div className="max-w-md md:max-w-3xl lg:max-w-6xl mx-auto">
          <div className="flex items-center justify-between relative">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="text-white text-xl p-1 focus:outline-none cursor-pointer"
              aria-label="Open Sidebar"
            >
              ☰
            </button>

            <button
              type="button"
              onClick={() => router.push('/mainMenu')}
              className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap focus:outline-none cursor-pointer"
              aria-label="Back to Main Menu"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={withBase('/DRNOSlogo.png')} alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
            </button>

            <button type="button" onClick={() => router.push('/cart')} className="relative p-1 cursor-pointer" aria-label="Cart">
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

          <form onSubmit={handleSearchSubmit} className="mt-2.5 w-full max-w-lg md:max-w-2xl mx-auto flex flex-col items-center gap-2">
            <input
              type="text"
              className="w-full pl-3 pr-8 py-1.5 md:py-2 text-xs md:text-sm bg-white text-slate-800 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-gray-400 box-border"
              placeholder="Search comics and games..."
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

      {/* Main Content */}
      <main className="p-5 md:p-6 max-w-md md:max-w-3xl lg:max-w-4xl mx-auto text-center space-y-6 mt-2 pb-12">
        <div className="space-y-1">
          <h2 className="text-2xl md:text-3xl text-center font-bold text-[#1b2a4a] tracking-tight">
            Recurring Orders
          </h2>
          <p className="text-xs md:text-sm text-white">
            Series you set aside from your cart. Open one to see every issue in this month&apos;s catalog.
          </p>
        </div>

        <div className="space-y-6">
          <RecurringSection />
          <SentOrdersSection orders={sentOrders} onRequested={markRemovalRequested} />
        </div>
      </main>
      <ScrollToTop />
    </div>
  );
}