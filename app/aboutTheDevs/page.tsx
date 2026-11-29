//Page to discuss a little about the overall project and the students responsible for creating it. Defined roles, goals, and other notable things regarding the project. 

'use client';

import ScrollToTop from '../components/ScrollToTop'; 
import CatalogLinks from '@/app/components/CatalogLinks';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/app/context/AppContext';
import { withBase } from '@/app/lib/paths';

export default function AboutDevsPage() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();
  const { itemCount, totalQty, piQty, total } = useApp();

  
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

  {/* Sidebar design and functionality plugins */}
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
      > {/* Store info and other details found in side panel */}
        <div className="p-4 relative border-b border-slate-100">
          <h2 className="text-lg font-bold text-left text-[#1b2a4a]">
            Store Information
          </h2>
          {/*  condition for sidebar */}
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
 
               {/* Store deals tab (all located in the yellow box). Was spaced for clarity */}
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
            {/* Butoton function for reocurringOrder (now named Saved order, may need to be changed after future development) */}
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
              onClick={() => setIsSidebarOpen(false)}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              About the Dev Team
            </button>

              {/* button handle for logout (on the sidebar) */}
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
      <header className="fixed top-0 left-0 right-0 z-30 bg-[#1b2a4a] text-white p-3 shadow-md">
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
            {/* Dr. No's logo on top of screen */}
            <img
              src={withBase('/DRNOSlogo.png')}
              alt="Dr. No's Comics and Games SuperStore Logo"
              className="h-12 inline-block mr-2"
            />
          </button>
 
                {/* Router for cart (takes you to checkout) */}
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

            {/* search handler. Defines the pre-text, as well as search functions */}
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

      {/* Fixed White Subheader Bar */}
      <div className="fixed top-[98px] left-0 right-0 z-20 px-3">
        <div className="bg-white border-b border-slate-200 px-5 py-2 shadow-sm text-slate-800 flex items-center justify-between text-xs font-semibold max-w-md mx-auto rounded-b-xl">
          <span>Items: {itemCount}</span>
          <span>Qty: {totalQty}</span>
          {piQty > 0 && <span>PI: {piQty}</span>}
          <span>Total: ${total.toFixed(2)}</span>
        </div>
      </div>

      <div className="pt-40" />

      {/* Main Content */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 mt-2 pb-12">
        <h2 className="text-2xl font-bold text-[#1b2a4a] text-center tracking-tight">
          About The Team
        </h2>

            {/* Team context. Broken into subsections for clarity and easy edit */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
          <p className="text-[#1b2a4a] text-sm font-semibold">
            Hi there! We&apos;re the team behind Dr. No&apos;s ordering web application. We are a group of students from Kennesaw State University. We created this app as a semester project in our Application Domain class. Here&apos;s a little about ourselves and our roles towards the overall development of this project.
          </p>
          <img
            src={withBase('/KSU logo.png')}
            alt="KSU Logo"
            className="w-50 h-50 object-cover border border-slate-200 mx-auto block"
          />

          <p className="text-[#1b2a4a] text-sm font-semibold">
            Steven Thai: Steven handled much of the Back-end functionalities of the app. This included the search feature, shopping cart, catalog and CSV processing, retaining customer orders, and pretty much all data related functions. He constantly implemented, reviewed, and refined all mechanical processes of the app, ensuring everything worked properly and smoothly to Dr. No&apos;s expectations.
          </p>
          <p className="text-[#1b2a4a] text-sm font-semibold">
            Reese Mothershed: Reese implemented the designs of the application on the front-end. This included coloring, shaping, and optimizing the presentation of information on the screen. Reese kept simplicity in mind, ensuring all users of all technical backgrounds could not only use the app, but enjoy it.
          </p>
          <p className="text-[#1b2a4a] text-sm font-semibold">
            Amber Turner: Amber created the initial designs and general flow of the application. She created the prototypes used often throughout development, and frequently returned to the developed application to ensure everything was maintained consistently.
          </p>
          <p className="text-[#1b2a4a] text-sm font-semibold">
            Kartik Negi: Kartik handled testing and documentation throughout the project. He would access the live application, and identify any potential user bugs, errors, or issues. He documented these findings, and ensured development fixed them in the next wave of design.
          </p>
          <p className="text-[#1b2a4a] text-sm font-semibold">
            Frank Yaho Noudou: Frank worked on and helped with the back-end development. He ensured the CSVs were connected correctly in the system, and offered lots of great ideas and designs for the functioning catalogs, CSVs, and email system.
          </p>
          <p className="text-[#1b2a4a] text-sm font-semibold">
            Isaiah Johnson: Isaiah contributed on both the front and back-end. He aided with the creation of the initial prototypes, as well as creating the cart storing space on the back.
          </p>
        </div>

{/* bottom button to return home */}
        <button
          onClick={() => router.push('/mainMenu')}
          className="mx-auto block text-white text-xs font-semibold bg-[#1b2a4a] hover:bg-[#1b2a4a]/80 py-1.5 px-3 rounded-lg transition"
        >
          ← Back to Menu
        </button>

        <ScrollToTop />
      </main>
    </div>
  );
}