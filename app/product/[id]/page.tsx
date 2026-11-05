'use client';

import { useState, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { catalogDatabase } from '@/app/data/catalog';

function ProductDetailContent() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const params = useParams();
  const router = useRouter();

  const handleLogout = (e: React.MouseEvent) => {
    e.preventDefault();
    sessionStorage.removeItem('userEmail');
    window.location.href = '/';
  };

  const product = catalogDatabase.find((p) => p.id === params.id);

  return (
    <div className="bg-blue-400 min-h-screen relative overflow-x-hidden">
      {/* Sidebar overlay */}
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
          {/* Hours */}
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
          </div>

          {/* Contact */}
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
                className="text-[#1b2a4a] text-[13px] font-medium break-all hover:underline hover:text-blue-600"
              >
                manager@drnos.com
              </a>
            </p>

            <p className="text-left text-[12px] text-slate-500 font-normal">
              3372 Canton Rd #104, Marietta GA 300066
            </p>
          </div>

          {/* Deals */}
          <div className="bg-yellow-300 border border-amber-300 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <p className="text-black text-[11px] font-bold text-center">
              Online Deals
            </p>
            <p className="text-black text-[12px] font-medium text-center">
              Current mailing and order discounts show here.
            </p>
          </div>

          {/* Actions */}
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

          <h1
            onClick={() => router.push('/mainMenu')}
            className="font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap cursor-pointer"
          >
            Dr. No's
          </h1>

          <button
            onClick={() => console.log('Cart clicked')}
            className="text-white p-1.5 hover:bg-slate-800 rounded-xl transition relative flex items-center justify-center"
            aria-label="Shopping Cart"
          >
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
          </button>
        </div>

        <div className="mt-2.5 relative w-full max-w-lg mx-auto">
          <input
            type="text"
            className="w-full pl-3 pr-8 py-1.5 text-xs bg-white text-slate-800 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-gray-400 box-border"
            placeholder="Search comics, collectibles, items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </header>

      {/* White Subheader Bar */}
      <div className="bg-white border-b border-slate-200 px-5 py-2 shadow-sm text-slate-800 flex items-center justify-between text-xs font-semibold max-w-md mx-auto rounded-b-xl">
        <span>Items: 0</span>
        <span>Total: $0.00</span>
      </div>

      {/* Main product view */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 pb-12 mt-2">
        {!product ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-md">
            <h2 className="text-lg font-bold text-[#1b2a4a]">Product Not Found</h2>
            <p className="text-slate-500 text-xs">
              The item you are looking for does not exist in our catalog.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-md space-y-4">
            {product.coverImage && (
              <img
                src={product.coverImage}
                alt={product.title}
                className="w-full h-64 object-contain rounded-xl bg-slate-50 border border-slate-100"
              />
            )}

            <div className="space-y-1">
              <h2 className="text-xl font-bold text-[#1b2a4a]">{product.title}</h2>
              <p className="text-slate-500 text-xs font-medium">by {product.author}</p>
              <p className="text-emerald-600 font-bold text-lg pt-1">
                ${product.price.toFixed(2)}
              </p>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-slate-700 text-xs leading-relaxed">
                {product.description}
              </p>
            </div>

            <button
              onClick={() => console.log(`Added ${product.title} to cart`)}
              className="w-full bg-[#1b2a4a] text-white font-semibold py-3 px-4 rounded-xl text-sm transition hover:bg-slate-800 active:scale-[0.98]"
            >
              Add to Cart
            </button>
          </div>
        )}

        {/* Back to menu button */}
        <div className="w-full pt-1">
          <button
            onClick={() => router.back()}
            className="w-full bg-[#1b2a4a] hover:bg-slate-800 text-white font-semibold py-3 px-4 rounded-2xl text-xs text-center block transition shadow-md"
          >
            ← Back
          </button>
        </div>
      </main>
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-blue-400 min-h-screen flex items-center justify-center text-white">
          Loading product details...
        </div>
      }
    >
      <ProductDetailContent />
    </Suspense>
  );
}