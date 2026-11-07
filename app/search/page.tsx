'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { getCatalogFromCSV, Product } from '@/app/data/catalog';
import { useApp } from '@/app/context/AppContext';

function SearchContent() {
  const searchParams = useSearchParams(); // Get the current search parameters from the URL
  const router = useRouter(); // Get the router for programmatic navigation
  const query = searchParams.get('q') || ''; // Get the search query from the URL
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(query); // Sync search input with current query
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const { addToCart, itemCount, totalQty, total } = useApp();

  // Fetch the real CSV catalog on load
  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCatalogFromCSV();
        setCatalog(data);
      } catch (err) {
        console.error('Failed to load CSV catalog for search:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleLogout = (e: React.MouseEvent) => { // Handle logout and clear session data
    e.preventDefault();
    sessionStorage.clear();
    window.location.href = '/';
  };

  const handleSearchSubmit = (e: React.FormEvent) => { // Handle search form submission
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  const lowerQuery = query.toLowerCase(); // Convert the search query to lowercase for matching
  //Create filter system to remove spaces or dashes for more accurate searching

  // Filter the real catalog items based on title, author, or type
  const filteredProducts = catalog.filter((item) => {
    const title = item.title?.toLowerCase() || '';
    const author = item.author?.toLowerCase() || '';
    const type = item.type?.toLowerCase() || '';

    return (
      title.includes(lowerQuery) ||
      author.includes(lowerQuery) ||
      type.includes(lowerQuery)
    );
  });

  // Generate related searches with authors found in the results
  const relatedSearches = Array.from(
    new Set(filteredProducts.map((item) => item.author).filter(Boolean))
  ).slice(0, 4);

  //Need to reevaluate. What if top 4 searches are from the same author?

  if (loading) {
    return (
      <div className="min-h-screen bg-blue-400 text-white flex items-center justify-center text-xs">
        Loading catalog search...
      </div>
    );
  }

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
            <button
              onClick={() => {
                setIsSidebarOpen(false);
                console.log('Reoccurring Orders clicked');
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              Reoccurring Orders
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

          <h1 className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
            <a href="/mainMenu">
              <img src="/DRNOSlogo.png" alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
            </a>
          </h1>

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

      {/* White Subheader Bar */}
      <div className="bg-white border-b border-slate-200 px-5 py-2 shadow-sm text-slate-800 flex items-center justify-between text-xs font-semibold max-w-md mx-auto rounded-b-xl">
        <span>Items: {itemCount}</span>
        <span>Qty: {totalQty}</span>
        <span>Total: ${total.toFixed(2)}</span>
      </div>

      {/* Main Content */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 mt-2 pb-12">
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="bg-[#1b2a4a] text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm hover:bg-[#1b2a4a]/80 transition"
          >
            ← Back
          </button>
        </div>

        <h1 className="text-xl font-bold text-[#1b2a4a]">Search Results for "{query}"</h1>
        <p className="text-xs text-slate-800">Found {filteredProducts.length} items</p>

        {/* Related Searches Pills */}
        {relatedSearches.length > 0 && (
          <div className="mb-4">
            <span className="text-xs text-[#1b2a4a] font-semibold block mb-2">Related Searches:</span>
            <div className="flex flex-wrap gap-2">
              {relatedSearches.map((term, index) => (
                <Link
                  key={index}
                  href={`/search?q=${encodeURIComponent(term as string)}`}
                  className="bg-white hover:bg-slate-100 text-xs px-3 py-1.5 rounded-full border border-slate-200 transition text-[#1b2a4a] font-medium shadow-sm"
                >
                  {term}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Item Listings Grid */}
        <div className="grid grid-cols-1 gap-4">
          {filteredProducts.map((item, index) => (
            <div
              key={`${item.id}-${index}`}
              onClick={() => router.push(`/product/${item.id}`)}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between box-border"
            >
              <div className="space-y-1 text-left">
                <p className="text-[#1b2a4a] text-sm font-semibold">{item.title}</p>
                <p className="text-slate-500 text-xs font-normal">by {item.author || 'Unknown'}</p>
                <p className="text-emerald-600 font-bold text-base">
                  ${Number(item.price || 0).toFixed(2)}
                </p>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  addToCart({ 
                    id: item.id, 
                    title: item.title, 
                    price: item.price, 
                    coverImage: item.coverImage 
                  });
                }}
                className="bg-red-600 text-white text-xs font-medium px-3.5 py-2 rounded-xl hover:bg-red-700 transition active:scale-95 shrink-0"
              >
                Add to Cart
              </button>
            </div>
          ))}
        </div>

        {filteredProducts.length === 0 && (
          <div className="text-center py-16 bg-white rounded-2xl p-6 shadow-sm">
            <p className="text-slate-600 text-xs mb-2">No items found matching your search.</p>
            <button 
              onClick={() => router.push('/mainMenu')} 
              className="text-xs text-blue-600 underline font-medium"
            >
              Return to Main Menu
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-6 text-white text-xs">Loading search...</div>}>
      <SearchContent />
    </Suspense>
  );
}