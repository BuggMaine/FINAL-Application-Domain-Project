'use client';

import CatalogLinks from '@/app/components/CatalogLinks';
import AddToOrder from '@/app/components/AddToOrder';
import CatalogPicker from '@/app/components/CatalogPicker';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { getCatalogFromCSV, catalogLabel, Product } from '@/app/data/catalog';
import { useApp, isPI, formatPiTitle } from '@/app/context/AppContext';
import { withBase } from '@/app/lib/paths';

type PiCapableProduct = Product & { pi?: boolean };

// ---------------------------------------------------------------------------
// Search filters
// All filter choices live in the page address (?q=...&cat=...&pub=...&author=...&illus=...&price=...&pi=only|hide&sort=...)
// With no search words the page lists the whole catalog ("Browse all").
// so pressing Back from a product page returns to the same filtered list.
// ---------------------------------------------------------------------------
const PAGE_SIZE = 40; // how many results to draw at a time (the catalog has ~2,000 items)

// Price ranges. An item with price 0 is a price inquiry ("PI" in the CSV) and is in none of them.
const PRICE_BANDS = [
  { key: 'u5', label: 'Under $5', min: 0.01, max: 5 },
  { key: '5-10', label: '$5 – $10', min: 5, max: 10 },
  { key: '10-25', label: '$10 – $25', min: 10, max: 25 },
  { key: 'o25', label: 'Over $25', min: 25, max: Infinity },
];

// Sort options.
const SORTS = [
  { key: 'relevance', label: 'Best match' },
  { key: 'title', label: 'Title A–Z' },
  { key: 'low', label: 'Price: low to high' },
  { key: 'high', label: 'Price: high to low' },
];

// The catalog route fills blank cells with "Unknown Author", "Unknown Type" and so on.
// Treat those as empty so they are not searched, counted or shown.
const clean = (value?: string) => (!value || value.startsWith('Unknown ') ? '' : value);
const categoryOf = (item: PiCapableProduct) => clean(item.type) || 'Other';
const publisherOf = (item: PiCapableProduct) => clean(item.publisher);
const isPriceInquiry = (item: PiCapableProduct) => isPI(item.price, item.pi);

// "Spider-Man", "spider man" and "SPIDERMAN" should all find the same books.
const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

type FacetKey = 'cat' | 'pub';

// A cell can hold several names ("Mark Waid, Chris Samnee"). Split them so each person can be suggested on their own.
const namesIn = (value?: string) => clean(value).split(',').map((n) => n.trim()).filter(Boolean);

// The names that appear most often in a column, for the suggestion lists of the Author and Illustrator filters
function popularNames(items: PiCapableProduct[], valueOf: (item: PiCapableProduct) => string | undefined) {
  const counts = new Map<string, number>();
  for (const item of items) for (const name of namesIn(valueOf(item))) counts.set(name, (counts.get(name) ?? 0) + 1);
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
}

type PiMode = '' | 'only' | 'hide';

function countBy(items: PiCapableProduct[], keyOf: (item: PiCapableProduct) => string) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function SearchContent() {
  const searchParams = useSearchParams(); // Get the current search parameters from the URL
  const router = useRouter(); // Get the router for programmatic navigation
  const query = searchParams.get('q') || ''; // Get the search query from the URL

  const [isSidebarOpen, setIsSidebarOpen] = useState(false); //side bar state
  const [searchQuery, setSearchQuery] = useState(query); // Sync search input with current query
  const [catalog, setCatalog] = useState<PiCapableProduct[]>([]); // Store the catalog data
  const [loading, setLoading] = useState(true); // Track loading state
  const { itemCount, totalQty, piQty, total } = useApp(); // Get cart state and actions from the app context

  // Filter choices, read from the page address
  const cat = searchParams.get('cat') || '';
  const pub = searchParams.get('pub') || '';
  const priceBand = searchParams.get('price') || '';
  const authorFilter = searchParams.get('author') || '';
  const illusFilter = searchParams.get('illus') || '';
  // PI items: all (default), only the PI ones, or hide them. An older link with hidepi=1 still means "hide".
  const piParam = searchParams.get('pi');
  const piMode: PiMode = piParam === 'only' ? 'only' : piParam === 'hide' || searchParams.get('hidepi') === '1' ? 'hide' : '';
  const sort = SORTS.some((s) => s.key === searchParams.get('sort')) ? (searchParams.get('sort') as string) : 'relevance';
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const activeFilterCount = [cat, pub, priceBand, authorFilter, illusFilter, piMode].filter(Boolean).length;

  // Change one or more filters (a null value removes it) and keep the search text
  const setFilters = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setVisibleCount(PAGE_SIZE);
    router.replace(`/search?${next.toString()}`, { scroll: false });
  };
  const clearFilters = () => setFilters({ cat: null, pub: null, price: null, author: null, illus: null, pi: null, hidepi: null });

  // Author and Illustrator are typed. The address is updated a moment after typing stops, so each letter does not refilter the list.
  const [authorInput, setAuthorInput] = useState(authorFilter);
  const [illusInput, setIllusInput] = useState(illusFilter);
  const lastSent = useRef({ author: authorFilter, illus: illusFilter });
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typeFilter = (key: 'author' | 'illus', value: string) => {
    if (key === 'author') setAuthorInput(value);
    else setIllusInput(value);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      lastSent.current[key] = value.trim();
      setFilters({ [key]: value.trim() || null });
    }, 350);
  };
  // If the address changes some other way (Clear all filters, a chip's x, Back), show that in the boxes
  useEffect(() => {
    if (authorFilter !== lastSent.current.author) { lastSent.current.author = authorFilter; setAuthorInput(authorFilter); }
    if (illusFilter !== lastSent.current.illus) { lastSent.current.illus = illusFilter; setIllusInput(illusFilter); }
  }, [authorFilter, illusFilter]);
  useEffect(() => () => { if (typingTimer.current) clearTimeout(typingTimer.current); }, []);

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

  //Logout event handler. Clears session data and redirects to the login page.
  const handleLogout = (e: React.MouseEvent) => {
    e.preventDefault();
    sessionStorage.clear(); // Clears userEmail and all tab session data
    window.location.href = withBase('/'); // Forces a full reload back to the login page
  };

  // Search form submission handler. Redirects to the search page with the query.
  const handleSearchSubmit = (e: React.FormEvent) => { // Handle search form submission
    e.preventDefault();
    // An empty search shows the whole catalog
    router.push(searchQuery.trim() ? `/search?q=${encodeURIComponent(searchQuery)}` : '/search');
  };

  // Search: every word typed must match the title, author, illustrator, publisher or type
  const { results, categories, publishers } = useMemo(() => {
    const normQuery = normalize(query);
    const terms = normQuery ? normQuery.split(' ') : [];
    const band = PRICE_BANDS.find((b) => b.key === priceBand);
    const authorNorm = normalize(authorFilter);
    const illusNorm = normalize(illusFilter);

    const scored: { item: PiCapableProduct; score: number }[] = [];
    for (const item of catalog) {
      const title = normalize(item.title || '');
      const haystack = normalize(
        [item.title, clean(item.author), clean(item.illustrator), publisherOf(item), clean(item.type)].join(' ')
      );

      // Each typed word must match the START of a word (so "man" finds "Man" and "Manga" but not "Woman").
      // Neighbouring words are also joined, so "spiderman" finds "Spider-Man" and "xmen" finds "X-Men".
      const words = haystack.split(' ');
      const searchable = words.concat(words.slice(1).map((w, i) => words[i] + w));
      if (!terms.every((t) => searchable.some((w) => w.startsWith(t)))) continue;
      let score = 1; // matched only through author, publisher or type
      if (terms.length) {
        if (title.startsWith(normQuery)) score = 4;
        else if (title.includes(normQuery)) score = 3;
        else if (terms.every((t) => title.includes(t))) score = 2;
      }
      scored.push({ item, score });
    }
    const matches = scored.map((s) => s.item);

    // Does an item pass the chosen filters? "skip" leaves one out so its own menu can show the other choices.
    const passes = (item: PiCapableProduct, skip?: FacetKey) => {
      if (skip !== 'cat' && cat && categoryOf(item) !== cat) return false;
      if (skip !== 'pub' && pub && publisherOf(item) !== pub) return false;
      if (band && !(Number(item.price) >= band.min && Number(item.price) < band.max)) return false;
      if (piMode === 'hide' && isPriceInquiry(item)) return false;
      if (piMode === 'only' && !isPriceInquiry(item)) return false;
      if (authorNorm && !normalize(clean(item.author)).includes(authorNorm)) return false;
      if (illusNorm && !normalize(clean(item.illustrator)).includes(illusNorm)) return false;
      return true;
    };

    // Comparison functions for sorting products by title and price.
    const byTitle = (a: PiCapableProduct, b: PiCapableProduct) =>
      (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' });
    const byPrice = (dir: 1 | -1) => (a: PiCapableProduct, b: PiCapableProduct) => {
      // price inquiries (no price) always go last
      if (isPriceInquiry(a) !== isPriceInquiry(b)) return isPriceInquiry(a) ? 1 : -1;
      return dir * (Number(a.price) - Number(b.price)) || byTitle(a, b);
    };

    // Filter and sort the matching products.
    const filtered = scored.filter((s) => passes(s.item));
    if (sort === 'title') filtered.sort((a, b) => byTitle(a.item, b.item));
    else if (sort === 'low') filtered.sort((a, b) => byPrice(1)(a.item, b.item));
    else if (sort === 'high') filtered.sort((a, b) => byPrice(-1)(a.item, b.item));
    else filtered.sort((a, b) => b.score - a.score || byTitle(a.item, b.item));

    // Menu choices with how many items each would give (a chosen value stays listed even at 0)
    const withChosen = (counts: Map<string, number>, chosen: string) => {
      if (chosen && !counts.has(chosen)) counts.set(chosen, 0);
      return Array.from(counts.entries());
    };
    const categories = withChosen(countBy(matches.filter((i) => passes(i, 'cat')), categoryOf), cat).sort(
      (a, b) => (a[0] === 'Other' ? 1 : b[0] === 'Other' ? -1 : b[1] - a[1] || a[0].localeCompare(b[0]))
    );
    const publishers = withChosen(countBy(matches.filter((i) => passes(i, 'pub')), publisherOf), pub).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    );
    return { results: filtered.map((s) => s.item), categories, publishers };
  }, [catalog, query, cat, pub, priceBand, piMode, authorFilter, illusFilter, sort]);

  // Suggestions for the Author and Illustrator boxes come from the whole catalog, not just the current results
  const authorNames = useMemo(() => popularNames(catalog, (i) => i.author), [catalog]);
  const illustratorNames = useMemo(() => popularNames(catalog, (i) => i.illustrator), [catalog]);
  const catalogName = catalog[0]?.catalog ? catalogLabel(catalog[0].catalog) : '';
  const browsingAll = query.trim() === '';

  const filteredProducts = results;

  // Related searches: authors found in the results, skipping blanks
  const relatedSearches = Array.from(
    new Set(filteredProducts.map((item) => clean(item.author)).filter(Boolean))
  ).slice(0, 4);

  if (loading) {
    return (
      <div className="min-h-screen bg-blue-400 text-white flex items-center justify-center text-xs">
        Loading catalog search...
      </div>
    );
  }

  // Design assets of search page including the background, colors, buttons, headers, subtext, and others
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
            {/* Saved Orders button in side panel (names do not match currently) */}
            <button
              onClick={() => {
                router.push('/reoccurringOrder');
                setIsSidebarOpen(false);
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-2 px-4 rounded-xl text-xs text-center w-full block transition-colors shadow-sm"
            >
              Saved Orders
            </button>

            {/* not live on any page */}
            <button
              onClick={() => {
                router.push('/aboutTheDevs');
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
            <a href={withBase('/mainMenu')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={withBase('/DRNOSlogo.png')} alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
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
            onChange={(e) => setSearchQuery(e.target.value)} // Update the search query as the user types
          />
        </form>
      </header>

      {/* White Subheader Bar */}
      <div className="bg-white border-b border-slate-200 px-5 py-2 shadow-sm text-slate-800 flex items-center justify-between text-xs font-semibold max-w-md mx-auto rounded-b-xl">
        <span>Items: {itemCount}</span>
        <span>Qty: {totalQty}</span>
        {piQty > 0 && <span>PI: {piQty}</span>}
        <span>Total: ${total.toFixed(2)}</span>
      </div>

      {/* Main Content */}
      <main className="p-5 max-w-md mx-auto text-left space-y-4 mt-2 pb-12">
        <CatalogPicker />
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="bg-[#1b2a4a] text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm hover:bg-[#1b2a4a]/80 transition"
          >
            ← Back
          </button>
        </div>

        {browsingAll ? (
          <>
            <h1 className="text-xl font-bold text-[#1b2a4a]">Browse the whole catalog</h1>
            <p className="text-xs text-slate-800">
              {activeFilterCount > 0
                ? `${filteredProducts.length} of ${catalog.length} items${catalogName ? ` in ${catalogName}` : ''}`
                : `${catalog.length} items${catalogName ? ` in ${catalogName}` : ''}`}
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold text-[#1b2a4a]">Search Results for &ldquo;{query}&rdquo;</h1>
            <p className="text-xs text-slate-800">
              Found {filteredProducts.length} items{' '}
              <Link href="/search" className="text-blue-700 underline font-semibold">Browse the whole catalog</Link>
            </p>
          </>
        )}

        {/* Filter and sort controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="search-filters"
            className="bg-white text-[#1b2a4a] text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm border border-slate-200 hover:bg-slate-50 transition"
          >
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''} {filtersOpen ? '▴' : '▾'}
          </button>
          <label htmlFor="search-sort" className="sr-only">Sort by</label>
          <select
            id="search-sort"
            value={sort}
            onChange={(e) => setFilters({ sort: e.target.value === 'relevance' ? null : e.target.value })}
            className="flex-1 min-w-0 bg-white text-[#1b2a4a] text-xs font-semibold px-2 py-1.5 rounded-xl shadow-sm border border-slate-200"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </div>

        {/* Filter panel for category, publisher, and price filters */}
        {filtersOpen && (
          <div id="search-filters" className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-3 text-xs text-[#1b2a4a]">
            <div className="space-y-1">
              <label htmlFor="filter-category" className="font-semibold block">Category</label>
              <select
                id="filter-category"
                value={cat}
                onChange={(e) => setFilters({ cat: e.target.value || null })}
                className="w-full bg-white px-2 py-1.5 rounded-lg border border-slate-300"
              >
                <option value="">All categories</option>
                {categories.map(([name, count]) => (
                  <option key={name} value={name}>{name} ({count})</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="filter-publisher" className="font-semibold block">Publisher</label>
              <select
                id="filter-publisher"
                value={pub}
                onChange={(e) => setFilters({ pub: e.target.value || null })}
                className="w-full bg-white px-2 py-1.5 rounded-lg border border-slate-300"
              >
                <option value="">All publishers</option>
                {publishers.map(([name, count]) => (
                  <option key={name} value={name}>{name} ({count})</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <span className="font-semibold block">Price</span>
              <div className="flex flex-wrap gap-2">
                {PRICE_BANDS.map((band) => (
                  <button
                    key={band.key}
                    type="button"
                    aria-pressed={priceBand === band.key}
                    onClick={() => setFilters({ price: priceBand === band.key ? null : band.key })}
                    className={`px-3 py-1.5 rounded-full border font-medium transition ${
                      priceBand === band.key
                        ? 'bg-[#1b2a4a] text-white border-[#1b2a4a]'
                        : 'bg-white text-[#1b2a4a] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {band.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="filter-author" className="font-semibold block">Author</label>
              <input
                id="filter-author"
                type="text"
                list="author-names"
                autoComplete="off"
                value={authorInput}
                onChange={(e) => typeFilter('author', e.target.value)}
                placeholder="Type a name, e.g. Mark Waid"
                className="w-full bg-white px-2 py-1.5 rounded-lg border border-slate-300"
              />
              <datalist id="author-names">
                {authorNames.slice(0, 500).map((name) => <option key={name} value={name} />)}
              </datalist>
            </div>

            <div className="space-y-1">
              <label htmlFor="filter-illustrator" className="font-semibold block">Illustrator</label>
              <input
                id="filter-illustrator"
                type="text"
                list="illustrator-names"
                autoComplete="off"
                value={illusInput}
                onChange={(e) => typeFilter('illus', e.target.value)}
                placeholder="Type a name, e.g. Chris Samnee"
                className="w-full bg-white px-2 py-1.5 rounded-lg border border-slate-300"
              />
              <datalist id="illustrator-names">
                {illustratorNames.slice(0, 500).map((name) => <option key={name} value={name} />)}
              </datalist>
            </div>

            <div className="space-y-1">
              <span className="font-semibold block">PI items (price to be confirmed)</span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: '', label: 'All items' },
                    { key: 'only', label: 'PI items only' },
                    { key: 'hide', label: 'Hide PI items' },
                  ] as { key: PiMode; label: string }[]
                ).map((option) => (
                  <button
                    key={option.key || 'all'}
                    type="button"
                    aria-pressed={piMode === option.key}
                    onClick={() => setFilters({ pi: option.key || null, hidepi: null })}
                    className={`px-3 py-1.5 rounded-full border font-medium transition ${
                      piMode === option.key
                        ? 'bg-[#1b2a4a] text-white border-[#1b2a4a]'
                        : 'bg-white text-[#1b2a4a] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {activeFilterCount > 0 && (
              <button type="button" onClick={clearFilters} className="text-blue-600 underline font-medium">
                Clear all filters
              </button>
            )}
          </div>
        )}

        {/* Chosen filters, so they can be removed without opening the panel */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                cat && { label: cat, clear: { cat: null } },
                pub && { label: pub, clear: { pub: null } },
                priceBand && { label: PRICE_BANDS.find((b) => b.key === priceBand)?.label ?? priceBand, clear: { price: null } },
                authorFilter && { label: `Author: ${authorFilter}`, clear: { author: null } },
                illusFilter && { label: `Illustrator: ${illusFilter}`, clear: { illus: null } },
                piMode === 'only' && { label: 'PI items only', clear: { pi: null, hidepi: null } },
                piMode === 'hide' && { label: 'PI items hidden', clear: { pi: null, hidepi: null } },
              ] as (false | '' | { label: string; clear: Record<string, null> })[]
            )
              .filter((chip) => Boolean(chip))
              .map((chip) => chip as { label: string; clear: Record<string, null> })
              .map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setFilters(chip.clear)}
                  aria-label={`Remove filter ${chip.label}`}
                  className="bg-amber-300 text-black text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm"
                >
                  {chip.label} ✕
                </button>
              ))}
          </div>
        )}

        {/* Related Searches Pills */}
        {!browsingAll && relatedSearches.length > 0 && (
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
          {filteredProducts.slice(0, visibleCount).map((item, index) => {
            const itemIsPi = isPriceInquiry(item);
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
                key={`${item.id}-${index}`}
                onClick={() =>
                  router.push(
                    `/product?id=${encodeURIComponent(item.id)}${item.catalog ? `&catalog=${encodeURIComponent(item.catalog)}` : ''}`
                  )
                }
                className={`rounded-2xl p-4 shadow-sm hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-3 box-border ${cardStyle}`}
              >
                <div className="space-y-1 text-left">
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
                  <p className="text-[#1b2a4a] text-sm font-semibold">
                    {formatPiTitle(item.title, itemIsPi)}
                  </p>
                  <p className="text-slate-500 text-xs font-normal">by {clean(item.author) || 'Unknown'}</p>
                  {publisherOf(item) && (
                    <p className="text-slate-400 text-[11px] font-normal">{publisherOf(item)}</p>
                  )}
                  <p
                    className={
                      itemIsPi
                        ? 'text-orange-600 font-bold text-base'
                        : 'text-emerald-600 font-bold text-base'
                    }
                  >
                    {itemIsPi ? 'Price to be confirmed' : `$${Number(item.price).toFixed(2)}`}
                  </p>
                </div>

                <AddToOrder product={item} />
              </div>
            );
          })}
        </div>

        {filteredProducts.length > visibleCount && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              className="flex-1 bg-white text-[#1b2a4a] text-xs font-bold py-2.5 rounded-xl shadow-sm border border-slate-200 hover:bg-slate-50 transition"
            >
              Show {Math.min(PAGE_SIZE, filteredProducts.length - visibleCount)} more ({filteredProducts.length - visibleCount} left)
            </button>
            {filteredProducts.length - visibleCount > PAGE_SIZE && (
              <button
                type="button"
                onClick={() => setVisibleCount(filteredProducts.length)}
                className="bg-[#1b2a4a] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm hover:bg-[#1b2a4a]/80 transition"
              >
                Show all
              </button>
            )}
          </div>
        )}

        {filteredProducts.length === 0 && (
          <div className="text-center py-16 bg-white rounded-2xl p-6 shadow-sm">
            <p className="text-slate-600 text-xs mb-2">{browsingAll ? 'No items match these filters.' : 'No items found matching your search.'}</p>
            {activeFilterCount > 0 && (
              <button type="button" onClick={clearFilters} className="text-xs text-blue-600 underline font-medium block mx-auto mb-2">
                Clear filters
              </button>
            )}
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