'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function MenuPage() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();

  const handleLogout = (e: React.MouseEvent) => {
    e.preventDefault();
    // 1. Clear the locked email from session storage
    sessionStorage.removeItem('userEmail');
    // 2. Force a clean browser reload back to the sign-in screen
    window.location.href = '/';
  };

  return (
    <div className="bg-blue-400 min-h-screen relative overflow-x-hidden">
      {/* Dark Overlay with Blur */}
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

        {/* Sidebar Content */}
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
            <p className="text-gray-500 text-[10px] text-left pt-1 leading-tight">
              Open 363 days a year. Closed Thanksgiving and Christmas. Curbside
              pick-up available.
            </p>
          </div>

          {/* Contact Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1 w-full box-border">
            <p className="text-gray-500 text-[11px] font-semibold text-left">
              Contact & Location
            </p>
            <p className="text-[#1b2a4a] text-[13px] font-medium text-left">
              (770) 422-4642
            </p>
            <p className="text-[#1b2a4a] text-[13px] font-medium text-left">
              (678) 903-3705
            </p>
            <a
              href="mailto:manager@drnos.com"
              className="text-blue-600 hover:underline text-[13px] font-medium text-left block"
            >
              manager@drnos.com
            </a>
            <p className="text-gray-600 text-[11px] text-left pt-1 leading-tight">
              3372 Canton Rd #104, Marietta GA 30066
            </p>
          </div>

          {/* Online Deals Banner */}
          <div className="p-3 space-y-1 border-2 border-amber-400 rounded-2xl w-full bg-yellow-100 box-border">
            <p className="text-amber-900 text-[12px] font-bold text-center">
              Online Deals
            </p>
            <p className="text-amber-800 text-[11px] font-medium text-center leading-tight">
              Current mailing and order discounts show here.
            </p>
          </div>

          {/* Sidepanel Links */}
          <div className="space-y-2 pt-2">
            <button className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm">
              Recurring Orders
            </button>

            <button className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm">
              About the Devs
            </button>

            <button
              onClick={handleLogout}
              className="border-2 border-red-500 text-red-600 hover:bg-red-50 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors"
            >
              Log Out
            </button>
          </div>
        </div>
      </aside>

      {/* Top Header Bar */}
      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white p-3 shadow-md">
        {/* Top Row: Sidebar Button, Title, and Cart Icon */}
        <div className="flex items-center justify-between relative">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="text-white text-xl p-1 focus:outline-none"
            aria-label="Open Sidebar"
          >
            ☰
          </button>

          <h1 className="font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
            Dr. No's
          </h1>

          <div className="w-8 text-right text-xs">
            {/* Cart Icon Placeholder */}
            Icon
          </div>
        </div>

        {/* Search Bar Row (Stacked vertically under the logo) */}
        <div className="mt-2.5 relative w-full max-w-lg mx-auto">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
            <svg
              className="h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                clipRule="evenodd"
              />
            </svg>
          </span>
          <input
            type="text"
            className="w-full pl-9 pr-8 py-1.5 text-xs bg-white text-slate-800 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 placeholder:text-gray-400 box-border"
            placeholder="Search comics, collectibles, items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ✕
            </button>
          )}
        </div>
      </header>

<header className="sticky top-0 z-10 bg-white text-black p-3 shadow-md">
</header>




      {/* Main Content Area */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 mt-2">
        <h2 className="text-2xl font-bold text-[#1b2a4a] tracking-tight text-center">
          Main Menu (placeholder)
        </h2>
      </main>
    </div>
  );
}