'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { catalogDatabase } from '@/app/data/catalog';

export default function MenuPage() {
  //  State & Navigation Hooks 
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();

  // Handlers 
  const handleLogout = (e: React.MouseEvent) => {
    e.preventDefault();
    sessionStorage.removeItem('userEmail');
    window.location.href = '/';
  };

  return (
    <div className="bg-blue-400 min-h-screen relative overflow-x-hidden">
      
      {/* Sidebar and dark colored backdrop */}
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
        {/* Sidebar Header */}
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

        {/* Sidebar Body Content */}
        <div className="p-3 space-y-3 box-border">
          {/* Store Hours Card */}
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

          {/* Contact Information Card */}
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

          {/* Special Deals Callout Box */}
          <div className="bg-yellow-300 border border-amber-300 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <p className="text-black text-[11px] font-bold text-center">
              Online Deals
            </p>
            <p className="text-black text-[12px] font-medium text-center">
              Current mailing and order discounts show here.
            </p>
          </div>

          {/* Navigation & Action Links */}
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

      {/* Top header and search bar */}
      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white p-3 shadow-md">
        <div className="flex items-center justify-between relative">
          {/* Hamburger Sidebar Trigger */}
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="text-white text-xl p-1 focus:outline-none"
            aria-label="Open Sidebar"
          >
            ☰
          </button>

          {/* Brand Title */}
          <h1 className="font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
            Dr. No's
          </h1>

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
        </div>

        {/* Live Search Input */}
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

      {/* Main content */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 mt-2 pb-12">
        <h2 className="text-2xl font-bold text-[#1b2a4a] tracking-tight text-center">
          Featured Items
        </h2>

        {/* Product Cards Grid */}
        <div className="grid grid-cols-1 gap-4">
          {catalogDatabase.map((item) => (
            <div
              key={item.id}
              onClick={() => router.push(`/product/${item.id}`)}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between box-border"
            >
              <div className="space-y-1 text-left">
                <p className="text-[#1b2a4a] text-sm font-semibold">{item.title}</p>
                <p className="text-slate-500 text-xs font-normal">by {item.author}</p>
                <p className="text-emerald-600 font-bold text-base">
                  ${item.price.toFixed(2)}
                </p>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  console.log(`Added ${item.title} to cart`);
                }}
                className="bg-red-600 text-white text-xs font-medium px-3.5 py-2 rounded-xl hover:bg-red-700 transition active:scale-95 shrink-0"
              >
                Add to Cart
              </button>
            </div>
          ))}
        </div>

        {/* Red Catalog Download Button */}
        <div className="w-full pt-2">
          <a
            href="/catalog.csv"
            className="bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-4 rounded-2xl text-xs text-center block transition shadow-md [-webkit-text-stroke:0.2px_black]"
          >
            Catalog (Will link to catalog to view)
          </a>
        </div>
      </main>
    </div>
  );
}