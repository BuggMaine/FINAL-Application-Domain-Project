// Page for orders placed. Contains the message delivered to customer post order.

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { OrderReceipt } from '@/app/lib/api';
import { withBase } from '@/app/lib/paths';

// Confirmation page for an order successfully submitted from the cart.
export default function OrderPlaced() {
  const router = useRouter();
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('lastOrderReceipt');
      if (saved) setReceipt(JSON.parse(saved) as OrderReceipt);
    } catch (error) {
      console.error('Could not load order confirmation:', error);
    } finally {
      setLoaded(true);
    }
  }, []);

  const handleLogout = () => {
    sessionStorage.removeItem('userEmail');
    sessionStorage.removeItem('featuredItems');
    router.push('/');
  };

  const piCount = receipt?.items.filter((item) => item.unit_price === null).length ?? 0;

  return (
    <div className="bg-blue-400 min-h-screen relative overflow-x-clip flex flex-col">
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 bg-black/25 backdrop-blur-sm z-40"
        />
      )}

      <aside
        className={`fixed top-0 left-0 h-full w-64 bg-white text-black z-50 transform transition-transform duration-300 overflow-y-auto ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 relative border-b border-slate-100">
          <h2 className="text-lg font-bold text-[#1b2a4a]">Store Information</h2>
          <button
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close Sidebar"
            className="absolute top-4 right-4 text-slate-500 bg-slate-100 rounded-full w-7 h-7 cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="p-3 space-y-3">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1">
            <p className="text-gray-500 text-[11px] font-semibold">Store Hours</p>
            <p className="text-[#1b2a4a] text-[13px]">Mon – Sat: 11am – 8pm</p>
            <p className="text-[#1b2a4a] text-[13px]">Sunday: 12pm – 6pm</p>
            <p className="text-slate-500 text-[10px]">
              Open 363 days a year. Closed Thanksgiving and Christmas. Curbside pick-up available.
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1">
            <p className="text-gray-500 text-[11px] font-semibold">Contact Us</p>
            <p className="text-[#1b2a4a] text-[13px]">Phone: (404) 633-4030</p>
            <p className="text-[#1b2a4a] text-[13px]">Phone: (678) 903-3705</p>
            <a href="mailto:manager@drnos.com" className="text-blue-600 text-[13px] break-all hover:underline">
              manager@drnos.com
            </a>
            <p className="text-slate-500 text-[12px]">3372 Canton Rd #104, Marietta GA 30066</p>
          </div>
          <div className="bg-yellow-300 border border-amber-300 rounded-2xl p-3 shadow-sm text-center">
            <p className="text-black text-[11px] font-bold">Online Deals</p>
            <p className="text-black text-[12px]">Current mailing and order discounts show here.</p>
          </div>
          <button
            onClick={() => router.push('/mainMenu')}
            className="w-full border border-slate-300 bg-white text-slate-800 font-semibold py-2 rounded-xl text-xs cursor-pointer"
          >
            ← Back to Menu
          </button>
          <button
            onClick={handleLogout}
            className="w-full border-2 border-red-500 text-red-600 font-semibold py-2 rounded-xl text-xs cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-10 bg-[#1b2a4a] text-white p-3 md:px-6 shadow-md">
        <div className="max-w-md md:max-w-3xl lg:max-w-6xl mx-auto flex items-center justify-between relative min-h-12 md:min-h-14">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="text-white text-xl p-1 cursor-pointer"
            aria-label="Open Sidebar"
          >
            ☰
          </button>
          <h1 className="absolute left-1/2 -translate-x-1/2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBase('/DRNOSlogo.png')}
              alt="Dr. No's Comics and Games SuperStore Logo"
              className="h-12 md:h-14"
            />
          </h1>
        </div>
      </header>

      <main className="flex-1 flex items-start md:items-center justify-center p-5 md:p-8 pb-12">
        <div className="w-full max-w-md md:max-w-xl mt-2 md:mt-0">
          {!loaded ? (
            <div className="bg-white rounded-2xl p-5 md:p-8 shadow-sm text-center text-slate-700">
              Loading confirmation...
            </div>
          ) : !receipt ? (
            <div className="bg-white rounded-2xl p-5 md:p-8 shadow-sm space-y-3 text-center">
              <h2 className="text-2xl md:text-3xl font-bold text-[#1b2a4a]">No order confirmation found</h2>
              <p className="text-slate-700 text-sm md:text-base">
                Complete checkout to view your order confirmation.
              </p>
              <button
                onClick={() => router.push('/mainMenu')}
                className="w-full bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-700 cursor-pointer"
              >
                Keep Shopping
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-5 md:p-8 shadow-sm space-y-4 md:space-y-5 text-center">
              <div
                className="mx-auto w-16 h-16 rounded-full bg-[#E3F4EA] flex items-center justify-center text-[#1F8A4C] text-4xl font-bold"
                aria-hidden="true"
              >
                ✓
              </div>
              <h2 className="text-2xl md:text-3xl font-bold text-[#1b2a4a]">Order Placed Successfully!</h2>
              <p className="text-slate-700 text-sm md:text-base">
                Thank you for shopping with Dr. No&apos;s! The shop has received your order.
              </p>

              <section className="border border-[#CBD6E6] rounded-xl p-4 md:p-5 space-y-3 text-left">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-slate-500">Order Reference</span>
                  <strong className="text-[#1b2a4a] break-all text-right">{receipt.reference}</strong>
                </div>
                <hr className="border-[#CBD6E6]" />
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-slate-500">Order Status</span>
                  <span className="text-[#1F8A4C] font-bold">Confirmed</span>
                </div>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-slate-500">Next Step</span>
                  <span className="text-[#1b2a4a] font-semibold text-right">Shop will contact you</span>
                </div>
                <hr className="border-[#CBD6E6]" />
                <h3 className="text-lg font-semibold text-[#1b2a4a]">Order Summary</h3>
                <div className="flex justify-between gap-3 font-bold">
                  <span className="text-[#1b2a4a]">Priced Items Total</span>
                  <span className="text-[#D92B20] text-xl">${receipt.total.toFixed(2)}</span>
                </div>
                {piCount > 0 && (
                  <p className="text-slate-600 text-xs">
                    Plus {piCount} price-inquiry {piCount === 1 ? 'item' : 'items'}; the shop will confirm pricing.
                  </p>
                )}
              </section>

              <div
                className={`rounded-xl p-3 text-left text-sm ${
                  receipt.receipt_sent ? 'bg-[#E3F4EA] text-[#1b2a4a]' : 'bg-[#FCE8E6] text-[#B3261E]'
                }`}
              >
                {receipt.receipt_sent
                  ? '✓ A copy of your order was emailed to you.'
                  : 'Your order was received, but a confirmation email could not be sent. Save your order reference.'}
              </div>

              <p className="text-slate-500 text-xs">
                No payment is collected in the app. Dr. No&apos;s will contact you by email.
              </p>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => router.push('/mainMenu')}
                  className="w-full sm:flex-1 bg-red-600 text-white font-bold py-2.5 rounded-xl hover:bg-red-700 cursor-pointer"
                >
                  Continue Shopping
                </button>
                <button
                  onClick={() => window.print()}
                  className="w-full sm:flex-1 border-2 border-[#1b2a4a] text-[#1b2a4a] font-bold py-2.5 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Print Confirmation
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}