//Main menu acting as front-face of application. User is sent here from login. Contains the featured items, the shuffle buttons, and acts as the middle branch of all working features.


'use client';

import CatalogLinks from '@/app/components/CatalogLinks';
import AddToOrder from '@/app/components/AddToOrder';
import CatalogPicker from '@/app/components/CatalogPicker';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, isPI, formatPiTitle } from '@/app/context/AppContext';
import { getCatalogFromCSV, getFeaturedFromCSV, Product } from '@/app/data/catalog';
import { withBase } from '@/app/lib/paths';
import ScrollToTop from '../components/ScrollToTop';

type PiCapableProduct = Product & { pi?: boolean };

export default function MenuPage() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [featuredItems, setFeaturedItems] = useState<PiCapableProduct[]>([]);
  const router = useRouter();
  const { itemCount, totalQty, piQty, total } = useApp();

  const handleRandomize = async () => {
    try {
      const fullCatalog = await getCatalogFromCSV();
      const featured = await getFeaturedFromCSV(fullCatalog);
      setFeaturedItems(featured);
      sessionStorage.setItem('featuredItems', JSON.stringify(featured));
    } catch (err) {
      console.error('Error shuffling featured items:', err);
    }
  };

  useEffect(() => {
    async function loadFeatured() {
      const stored = sessionStorage.getItem('featuredItems');
      if (stored) {
        try {
          setFeaturedItems(JSON.parse(stored));
          return;
        } catch {
          // Fallback to loading fresh CSV data if parsing fails
        }
      }
      try {
        const featured = await getFeaturedFromCSV(await getCatalogFromCSV());
        setFeaturedItems(featured);
        sessionStorage.setItem('featuredItems', JSON.stringify(featured));
      } catch (err) {
        console.error('Error loading featured items:', err);
      }
    }

    loadFeatured();
  }, []);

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

  {/* Everything below in the return pertains to sidepanel and header content, design, and logic */}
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

           {/* Link for updated catalogs */}
          <CatalogLinks />


          {/* Router for reoccurring orders (Currently live as saved orders) */}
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

{/* Dev team button */}
            <button
              onClick={() => {
                setIsSidebarOpen(false);
                console.log('Dev Team clicked');
                router.push('/aboutTheDevs');
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              About the Dev Team
            </button>

              {/* Sign out router */}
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
          <div className="flex items-center justify-between relative">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="text-white text-xl p-1 focus:outline-none cursor-pointer"
              aria-label="Open Sidebar"
            >
              ☰
            </button>

            <h1 className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
              {/* Dr No's logo */}
              <img src={withBase('/DRNOSlogo.png')} alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
            </h1>

                {/* Cart logic and router (cart icon) */}
            <button onClick={() => router.push('/cart')} className="relative p-1 cursor-pointer" aria-label="Cart">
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

              {/* On submit search handle for search bar */}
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
      <main className="p-5 md:p-6 max-w-md md:max-w-3xl lg:max-w-6xl mx-auto text-left space-y-4 mt-2 pb-12">
        <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
          <div className="flex-1">
            <CatalogPicker />
          </div>

          {/* Lists every item of the chosen catalog (the Search page with no search words) */}
          <button
            type="button"
            onClick={() => router.push('/search')}
            className="w-full md:w-auto shrink-0 bg-[#1b2a4a] hover:bg-[#283e6d] text-white text-sm font-bold py-2.5 px-5 rounded-2xl shadow-sm transition active:scale-95 cursor-pointer"
          >
            Browse the whole catalog
          </button>
        </div>

            {/* Featured items text */}
        <div className="text-center">
          <div className="inline-flex items-center gap-3">
            <h2 className="text-2xl md:text-3xl font-bold text-[#1b2a4a] tracking-tight">
              Featured Items
            </h2>

            {/* Shuffle button to re-list pre-established featured Items from client CSV */}
            <button
              type="button"
              onClick={handleRandomize}
              className="bg-[#1b2a4a] hover:bg-[#283e6d] text-white text-xs font-semibold py-1.5 px-3 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <span>🔄</span> Shuffle
            </button>
          </div>
        </div>

{/* Design for PI and featured items outlines and info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {featuredItems.map((item) => {
            const itemIsPi = isPI(item.price, item.pi);
            const itemIsFeatured = Boolean(item.featured);
            const cardStyle =
              itemIsFeatured && itemIsPi
                ? 'bg-amber-50/80 border-2 border-orange-500 ring-2 ring-amber-300 hover:border-orange-600'
                : itemIsFeatured
                  ? 'bg-amber-50/70 border-2 border-amber-400 hover:border-amber-500'
                  : itemIsPi
                    ? 'bg-orange-50/40 border-2 border-orange-400 hover:border-orange-500'
                    : 'bg-white border border-slate-200 hover:border-slate-300';

            return (
              <div
                key={item.id}
                onClick={() =>
                  router.push(
                    `/product?id=${encodeURIComponent(item.id)}${item.catalog ? `&catalog=${encodeURIComponent(item.catalog)}` : ''}`
                  )
                }
                className={`h-full rounded-2xl p-4 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3 box-border ${cardStyle}`}
              >
                <div className="min-w-0 flex-1 space-y-1 text-left">
                  {(itemIsFeatured || itemIsPi) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {itemIsFeatured && (
                        <span className="inline-flex items-center gap-1 bg-amber-300 text-[#1b2a4a] text-[10px] font-bold px-2 py-0.5 rounded-full">
                          <span>★</span> Featured
                        </span>
                      )}
                      {itemIsPi && (
                        <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-800 border border-orange-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          ✱ PI Item
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-[#1b2a4a] text-sm font-semibold break-words">
                    {formatPiTitle(item.title, itemIsPi)}
                  </p>
                  <p className="text-slate-500 text-xs font-normal truncate">
                    by {item.author}
                  </p>
                  <p
                    className={
                      itemIsPi
                        ? 'text-orange-600 font-bold text-base'
                        : 'text-emerald-600 font-bold text-base'
                    }
                  >
                    {itemIsPi ? 'Price will be listed in Confirmation Email' : `$${item.price.toFixed(2)}`}
                  </p>
                </div>

                <AddToOrder product={item} />
              </div>
            );
          })}
        </div>
      </main>

      <ScrollToTop />
    </div>
  );
}