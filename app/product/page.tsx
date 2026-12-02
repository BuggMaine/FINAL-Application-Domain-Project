// Product list for selected items. Contains the image, author, illustrator, description, and checkout info. Can be accessed from search window, featured items in Main menu, the cart, and recurring order (currently saved order)

'use client';

import CatalogLinks from '@/app/components/CatalogLinks';
import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useApp, isPI, formatPiTitle } from '@/app/context/AppContext';
import { getCatalogFromCSV, getCatalogItems, Product } from '@/app/data/catalog';
import { withBase } from '@/app/lib/paths';
import ScrollToTop from '../components/ScrollToTop';

type PiCapableProduct = Product & { pi?: boolean };

function ProductDetailContent() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [product, setProduct] = useState<PiCapableProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);

  const searchParams = useSearchParams();
  const id = searchParams.get('id') ?? '';
  const fromCatalog = searchParams.get('catalog') ?? '';

  const router = useRouter();
  const { addToCart, itemCount, totalQty, piQty, total } = useApp();

  useEffect(() => {
    async function loadProduct() {
      try {
        let found = (fromCatalog ? await getCatalogItems(fromCatalog) : []).find((item) => String(item.id) === String(id));
        if (!found) found = (await getCatalogFromCSV()).find((item) => String(item.id) === String(id));
        setProduct(found || null);
      } catch (err) {
        console.error('Error loading product details:', err);
      } finally {
        setLoading(false);
      }
    }

    if (id) {
      loadProduct();
    } else {
      setLoading(false);
    }
  }, [id, fromCatalog]);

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

  if (loading) {
    return (
      <div className="bg-blue-400 min-h-screen flex items-center justify-center text-white font-semibold">
        Loading product details...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="bg-blue-400 min-h-screen p-5 text-center text-white space-y-4">
        <h2 className="text-2xl font-bold">Product Not Found</h2>
        <button
          type="button"
          onClick={() => router.push('/mainMenu')}
          className="bg-red-600 text-white font-bold py-2 px-4 rounded-md hover:bg-red-500 cursor-pointer"
        >
          Back to Menu
        </button>
      </div>
    );
  }

  const itemIsPi = isPI(product.price, product.pi);
  const itemIsFeatured = Boolean(product.featured);
const cardStyle =
    itemIsFeatured && itemIsPi
      ? 'bg-yellow-100/80 border-2 border-orange-500 ring-2 ring-yellow-300'
      : itemIsFeatured
        ? 'bg-yellow-100/80 border-2 border-yellow-400'
        : itemIsPi
          ? 'bg-orange-100/80 border-2 border-orange-400'
          : 'bg-white border border-slate-200';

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
              className="focus:outline-none cursor-pointer"
              aria-label="Back to Main Menu"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={withBase('/DRNOSlogo.png')} alt="Dr. No's Logo" className="h-12 inline-block mr-2" />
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
      <div className="fixed top-[112px] left-0 right-0 z-20 px-3 md:px-6">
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
      <main className="p-5 md:p-6 max-w-md md:max-w-3xl lg:max-w-4xl mx-auto text-center space-y-4 mt-2 pb-12">
        <div className={`rounded-2xl p-5 md:p-8 shadow-sm space-y-4 md:space-y-6 ${cardStyle}`}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => router.back()}
              className="text-white text-xs font-semibold bg-[#1b2a4a] hover:bg-[#1b2a4a]/80 py-1.5 px-3 rounded-lg transition cursor-pointer"
            >
              ← Back
            </button>

            {/* This is the display for PI items and its logo. This will change the outline card containing PI items*/}
            {(itemIsFeatured || itemIsPi) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {itemIsFeatured && (
                  <span className="inline-flex items-center gap-1 bg-amber-300 text-[#1b2a4a] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    <span>★</span> Featured
                  </span>
                )}
                {itemIsPi && (
                  <span className="inline-flex items-center gap-1 bg-orange-100 text-orange-800 border border-orange-300 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                    ✱ PI Item
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] md:items-start md:gap-8 space-y-4 md:space-y-0">
            {product.coverImage && (
              <div className="flex flex-col items-center gap-1.5 pt-1 md:pt-0">
                <button
                  type="button"
                  onClick={() =>
                    window.open(product.coverImage!, '_blank', 'noopener,noreferrer')
                  }
                  title="Open full-size cover in a new tab"
                  aria-label={`Open full-size cover image for ${formatPiTitle(product.title, itemIsPi)} in a new tab`}
                  className="group relative rounded-xl overflow-hidden border border-slate-200 bg-white p-1.5 md:p-2 shadow-sm hover:border-amber-400 hover:shadow-md transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={product.coverImage}
                    alt={formatPiTitle(product.title, itemIsPi)}
                    className="mx-auto h-48 md:h-72 w-auto object-contain rounded-md group-hover:scale-[1.02] transition-transform"
                  />
                </button>
                <span className="text-[11px] text-slate-500">
                  Click cover to view full size in a new tab
                </span>
              </div>
            )}

            <div className="space-y-3 text-center md:text-left">
              <div className="space-y-1">
                <h2 className="text-[#1b2a4a] text-xl md:text-2xl font-bold">
                  {formatPiTitle(product.title, itemIsPi)}
                </h2>
                <p className="text-slate-500 text-sm md:text-base font-medium">
                  by {product.author || 'Unknown'}
                </p>
                {product.illustrator && (
                  <p className="text-slate-500 text-xs">
                    Illustrated by {product.illustrator}
                  </p>
                )}
                <p
                  className={
                    itemIsPi
                      ? 'text-orange-600 font-bold text-lg md:text-xl pt-1'
                      : 'text-emerald-600 font-bold text-lg md:text-xl pt-1'
                  }
                >
                  {itemIsPi ? 'Price will be listed in Confirmation Email' : `$${Number(product.price).toFixed(2)}`}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-3 text-slate-700 text-sm space-y-2">
                <p className="font-semibold text-xs text-slate-400 uppercase tracking-wider">Description</p>
                <p className="leading-relaxed">{product.description || 'No description available for this item.'}</p>
                <div className="flex flex-wrap justify-center md:justify-start gap-x-4 gap-y-1 text-slate-500 text-xs pt-1">
                  <span>Issue: {product.issue || 'Unknown'}</span>
                  <span>Publisher: {product.publisher || 'Unknown'}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center md:justify-start justify-center gap-3 pt-2">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Quantity:</span>
                  <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 overflow-hidden shadow-sm">
                    <button
                      type="button"
                      onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                      className="px-3 py-1.5 text-slate-700 hover:bg-slate-200 transition font-bold text-sm cursor-pointer"
                    >
                      -
                    </button>
                    <span className="px-4 py-1.5 text-xs font-bold text-[#1b2a4a] bg-white min-w-[2.5rem] text-center">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((prev) => prev + 1)}
                      className="px-3 py-1.5 text-slate-700 hover:bg-slate-200 transition font-bold text-sm cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    addToCart(
                      {
                        id: product.id,
                        title: product.title,
                        price: product.price,
                        coverImage: product.coverImage,
                        keyword: product.keyword,
                        issue: product.issue,
                        catalog: product.catalog,
                        featured: itemIsFeatured,
                        pi: itemIsPi,
                      },
                      quantity
                    )
                  }
                  className="w-full sm:w-auto sm:flex-1 bg-red-600 text-white font-bold py-2.5 px-6 rounded-xl hover:bg-red-700 transition active:scale-95 shadow-sm cursor-pointer"
                >
                  Add to Order ({quantity})
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => router.back()}
              className="text-white text-xs font-semibold bg-[#1b2a4a] hover:bg-[#1b2a4a]/80 py-1.5 px-3 rounded-lg transition cursor-pointer"
            >
              ← Back
            </button>
          </div>
        </div>
      </main>

      <ScrollToTop />
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense fallback={<div className="bg-blue-400 min-h-screen text-white p-5">Loading...</div>}>
      <ProductDetailContent />
    </Suspense>
  );
}