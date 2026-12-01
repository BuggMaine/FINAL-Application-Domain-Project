// Page to discuss a little about the overall project and the students responsible for creating it. Defined roles, goals, and other notable things regarding the project.

'use client';

import ScrollToTop from '../components/ScrollToTop';
import CatalogLinks from '@/app/components/CatalogLinks';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/app/context/AppContext';
import { withBase } from '@/app/lib/paths';

const TEAM_MEMBERS = [
  {
    name: 'Steven Thai',
    role: 'Back-End & Data Systems',
    bio: 'Handled back-end functionality including search, shopping cart state, catalog and CSV processing, and customer order retention—constantly reviewing and refining core processes to match Dr. No’s expectations.',
  },
  {
    name: 'Reese Mothershed',
    role: 'Front-End Implementation & UX',
    bio: 'Implemented the front-end design across the application, shaping color, layout, and on-screen presentation with simplicity in mind so customers of all technical backgrounds can easily browse and order.',
  },
  {
    name: 'Amber Turner',
    role: 'UI/UX Design & Prototyping',
    bio: 'Created the initial designs, prototypes, and overall user flow for the application, regularly reviewing live builds to keep layout and visual consistency across every screen.',
  },
  {
    name: 'Kartik Negi',
    role: 'Quality Assurance & Documentation',
    bio: 'Led testing and project documentation—exercising live builds to catch bugs, edge cases, and usability issues, then tracking fixes through each wave of development.',
  },
  {
    name: 'Frank Yaho Noudou',
    role: 'Back-End & Catalog Integration',
    bio: 'Contributed to back-end development, ensuring CSV catalogs connected reliably across the system while helping shape catalog workflows and email notifications.',
  },
  {
    name: 'Isaiah Johnson',
    role: 'Full-Stack & Cart Storage',
    bio: 'Contributed on both front-end and back-end—assisting with initial interface prototypes as well as building out persistent cart storage.',
  },
];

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
          {/* condition for sidebar */}
          <button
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
            {/* Button function for reocurringOrder (now named Saved order, may need to be changed after future development) */}
            <button
              onClick={() => {
                router.push('/reoccurringOrder');
                setIsSidebarOpen(false);
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm cursor-pointer"
            >
              Recurring Orders
            </button>

            <button
              onClick={() => setIsSidebarOpen(false)}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm cursor-pointer"
            >
              About the Dev Team
            </button>

            {/* button handle for logout (on the sidebar) */}
            <button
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
              onClick={() => setIsSidebarOpen(true)}
              className="text-white text-xl p-1 focus:outline-none cursor-pointer"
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={withBase('/DRNOSlogo.png')}
                alt="Dr. No's Comics and Games SuperStore Logo"
                className="h-12 inline-block mr-2"
              />
            </button>

            {/* Router for cart (takes you to checkout) */}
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

          {/* search handler. Defines the pre-text, as well as search functions */}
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

      <div className="pt-40" />

      {/* Main Content */}
      <main className="p-5 md:p-6 max-w-md md:max-w-3xl lg:max-w-6xl mx-auto text-left space-y-5 mt-2 pb-12">
        <h2 className="text-2xl md:text-3xl font-bold text-[#1b2a4a] text-center tracking-tight">
          About The Team
        </h2>

        {/* Team context. Broken into subsections for clarity and easy edit */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-7 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row items-center gap-5 md:gap-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBase('/KSU logo.png')}
              alt="KSU Logo"
              className="w-32 h-32 md:w-28 md:h-28 shrink-0 object-contain border border-slate-200 rounded-xl p-2 bg-white"
            />
            <div className="space-y-1.5 text-center md:text-left">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
                Kennesaw State University · Application Domain Project
              </p>
              <p className="text-[#1b2a4a] text-sm md:text-base font-medium leading-relaxed">
                Hi there! We&apos;re the student team behind Dr. No&apos;s Comics &amp; Games SuperStore ordering web application. Built as a semester capstone in our Application Domain course, here is a look at who built the app and what each member contributed.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-5 border-t border-slate-100">
            {TEAM_MEMBERS.map((member) => (
              <div
                key={member.name}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 h-full flex flex-col justify-start space-y-1.5"
              >
                <div>
                  <h3 className="text-[#1b2a4a] text-base font-bold leading-snug">
                    {member.name}
                  </h3>
                  <p className="text-xs font-semibold text-blue-700">
                    {member.role}
                  </p>
                </div>
                <p className="text-slate-700 text-xs md:text-sm font-normal leading-relaxed pt-1">
                  {member.bio}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* bottom button to return home */}
        <button
          onClick={() => router.push('/mainMenu')}
          className="mx-auto block text-white text-xs font-semibold bg-[#1b2a4a] hover:bg-[#1b2a4a]/80 py-2 px-4 rounded-lg transition cursor-pointer"
        >
          ← Back to Menu
        </button>

        <ScrollToTop />
      </main>
    </div>
  );
}