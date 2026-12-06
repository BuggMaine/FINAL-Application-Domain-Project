// Search page. Contains filters, holds items for CSVs, contains search field, and allows users to select and open product details.

'use client';

import CatalogLinks from '@/app/components/CatalogLinks';
import AddToOrder from '@/app/components/AddToOrder';
import CatalogPicker from '@/app/components/CatalogPicker';
import ScrollToTop from '../components/ScrollToTop';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

import Link from 'next/link';
import { getCatalogFromCSV, catalogLabel, Product } from '@/app/data/catalog';
import { useApp, isPI, formatPiTitle } from '@/app/context/AppContext';
import { withBase } from '@/app/lib/paths';

type PiCapableProduct = Product & { pi?: boolean };

const PAGE_SIZE = 40;

const PRICE_BANDS = [
  { key: 'u5', label: 'Under $5', min: 0.01, max: 5 },
  { key: '5-10', label: '$5 – $10', min: 5, max: 10 },
  { key: '10-25', label: '$10 – $25', min: 10, max: 25 },
  { key: 'o25', label: 'Over $25', min: 25, max: Infinity },
];

const SORTS = [
  { key: 'relevance', label: 'Best match' },
  { key: 'title', label: 'Title A–Z' },
  { key: 'low', label: 'Price: low to high' },
  { key: 'high', label: 'Price: high to low' },
];

const clean = (value?: string) => (!value || value.startsWith('Unknown ') ? '' : value);
const categoryOf = (item: PiCapableProduct) => clean(item.type) || 'Other';
const publisherOf = (item: PiCapableProduct) => clean(item.publisher);
const isPriceInquiry = (item: PiCapableProduct) => isPI(item.price, item.pi);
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
  const searchParams = useSearchParams();
  const router = useRouter();
  const query = searchParams.get('q') || '';

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(query);
  const [catalog, setCatalog] = useState<PiCapableProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const { itemCount, totalQty, piQty, total } = useApp();

  const cat = searchParams.get('cat') || '';
  const pub = searchParams.get('pub') || '';
  const priceBand = searchParams.get('price') || '';
  const authorFilter = searchParams.get('author') || '';
  const illusFilter = searchParams.get('illus') || '';
  const seriesFilter = (searchParams.get('series') || '').trim(); // one series (the Title Keyword), opened from Recurring Orders
  // PI items: all (default), only the PI ones, or hide them. An older link with hidepi=1 still means "hide".
  const piParam = searchParams.get('pi');
  const piMode: PiMode = piParam === 'only' ? 'only' : piParam === 'hide' || searchParams.get('hidepi') === '1' ? 'hide' : '';
  const featuredOnly = searchParams.get('featured') === '1'; // only the items Buck marked with an X (Featured)
  const sort = SORTS.some((s) => s.key === searchParams.get('sort')) ? (searchParams.get('sort') as string) : 'relevance';
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const activeFilterCount = [cat, pub, priceBand, authorFilter, illusFilter, seriesFilter, piMode, featuredOnly].filter(Boolean).length;

  const setFilters = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setVisibleCount(PAGE_SIZE);
    router.replace(`/search?${next.toString()}`, { scroll: false });
  };
  const clearFilters = () => setFilters({ cat: null, pub: null, price: null, author: null, illus: null, series: null, pi: null, hidepi: null, featured: null });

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

  const handleLogout = (e: React.MouseEvent) => {
    e.preventDefault();
    sessionStorage.clear();
    window.location.href = withBase('/');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // An empty search shows the whole catalog
    router.push(searchQuery.trim() ? `/search?q=${encodeURIComponent(searchQuery)}` : '/search');
  };

  const { results, categories, publishers } = useMemo(() => {
    const normQuery = normalize(query);
    const terms = normQuery ? normQuery.split(' ') : [];
    const band = PRICE_BANDS.find((b) => b.key === priceBand);
    const authorNorm = normalize(authorFilter);
    const illusNorm = normalize(illusFilter);
    const seriesNorm = normalize(seriesFilter);

    const scored: { item: PiCapableProduct; score: number }[] = [];
    for (const item of catalog) {
      const title = normalize(item.title || '');
      const haystack = normalize(
        [item.title, clean(item.author), clean(item.illustrator), publisherOf(item), clean(item.type)].join(' ')
      );

      const words = haystack.split(' ');
      const searchable = words.concat(words.slice(1).map((w, i) => words[i] + w));
      if (!terms.every((t) => searchable.some((w) => w.startsWith(t)))) continue;
      let score = 1;
      if (terms.length) {
        if (title.startsWith(normQuery)) score = 4;
        else if (title.includes(normQuery)) score = 3;
        else if (terms.every((t) => title.includes(t))) score = 2;
      }
      scored.push({ item, score });
    }
    const matches = scored.map((s) => s.item);

    const passes = (item: PiCapableProduct, skip?: FacetKey) => {
      if (skip !== 'cat' && cat && categoryOf(item) !== cat) return false;
      if (skip !== 'pub' && pub && publisherOf(item) !== pub) return false;
      if (band && !(Number(item.price) >= band.min && Number(item.price) < band.max)) return false;
      if (featuredOnly && !item.featured) return false;
      if (piMode === 'hide' && isPriceInquiry(item)) return false;
      if (piMode === 'only' && !isPriceInquiry(item)) return false;
      if (authorNorm && !normalize(clean(item.author)).includes(authorNorm)) return false;
      if (illusNorm && !normalize(clean(item.illustrator)).includes(illusNorm)) return false;
      if (seriesNorm && normalize(item.keyword ?? '') !== seriesNorm) return false;
      return true;
    };

    const byTitle = (a: PiCapableProduct, b: PiCapableProduct) =>
      (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' });
    const byPrice = (dir: 1 | -1) => (a: PiCapableProduct, b: PiCapableProduct) => {
      if (isPriceInquiry(a) !== isPriceInquiry(b)) return isPriceInquiry(a) ? 1 : -1;
      return dir * (Number(a.price) - Number(b.price)) || byTitle(a, b);
    };

    const filtered = scored.filter((s) => passes(s.item));
    if (sort === 'title') filtered.sort((a, b) => byTitle(a.item, b.item));
    else if (sort === 'low') filtered.sort((a, b) => byPrice(1)(a.item, b.item));
    else if (sort === 'high') filtered.sort((a, b) => byPrice(-1)(a.item, b.item));
    else if (seriesFilter) filtered.sort((a, b) => (a.item.issue ?? 0) - (b.item.issue ?? 0) || byTitle(a.item, b.item)); // a series reads in issue order
    else filtered.sort((a, b) => b.score - a.score || byTitle(a.item, b.item));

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
  }, [catalog, query, cat, pub, priceBand, piMode, featuredOnly, authorFilter, illusFilter, seriesFilter, sort]);

  // Suggestions for the Author and Illustrator boxes come from the whole catalog, not just the current results
  const authorNames = useMemo(() => popularNames(catalog, (i) => i.author), [catalog]);
  const illustratorNames = useMemo(() => popularNames(catalog, (i) => i.illustrator), [catalog]);
  const catalogName = catalog[0]?.catalog ? catalogLabel(catalog[0].catalog) : '';
  const browsingAll = query.trim() === '';

  const filteredProducts = results;

  const relatedSearches = Array.from(
    new Set(filteredProducts.map((item) => clean(item.author)).filter(Boolean))
  ).slice(0, 4);

  if (loading) {
    return (
      <div className="min-h-screen bg-blue-400 text-white flex items-center justify-center text-xs md:text-sm">
        Loading catalog search...
      </div>
    );
  }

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

            <h1 className="absolute left-1/2 -translate-x-1/2 font-bold text-2xl text-red-500 [-webkit-text-stroke:0.45px_yellow] whitespace-nowrap">
              <a href={withBase('/mainMenu')}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={withBase('/DRNOSlogo.png')} alt="Dr. No's Comics and Games SuperStore Logo" className="h-12 inline-block mr-2" />
              </a>
            </h1>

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
        <CatalogPicker />
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="bg-[#1b2a4a] text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm hover:bg-[#1b2a4a]/80 transition cursor-pointer"
          >
            ← Back
          </button>
        </div>

        {browsingAll ? (
          <>
            <h1 className="text-xl md:text-2xl font-bold text-[#1b2a4a]">
              {seriesFilter ? `Series: ${seriesFilter}` : 'Browse the whole catalog'}
            </h1>
            <p className="text-xs md:text-sm text-slate-800">
              {activeFilterCount > 0
                ? `${filteredProducts.length} of ${catalog.length} items${catalogName ? ` in ${catalogName}` : ''}`
                : `${catalog.length} items${catalogName ? ` in ${catalogName}` : ''}`}
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl md:text-2xl font-bold text-[#1b2a4a]">
              Search Results for &ldquo;{query}&rdquo;
            </h1>
            <p className="text-xs md:text-sm text-slate-800">
              Found {filteredProducts.length} items{' '}
              <Link href="/search" className="text-blue-700 underline font-semibold">
                Browse the whole catalog
              </Link>
            </p>
          </>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="search-filters"
            className="bg-white text-[#1b2a4a] text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
          >
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''} {filtersOpen ? '▴' : '▾'}
          </button>
          <label htmlFor="search-sort" className="sr-only">Sort by</label>
          <select
            id="search-sort"
            value={sort}
            onChange={(e) => setFilters({ sort: e.target.value === 'relevance' ? null : e.target.value })}
            className="flex-1 md:flex-none md:w-56 min-w-0 bg-white text-[#1b2a4a] text-xs font-semibold px-2 py-1.5 rounded-xl shadow-sm border border-slate-200"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </div>

        {filtersOpen && (
          <div id="search-filters" className="bg-white border border-slate-200 rounded-2xl p-3 md:p-4 shadow-sm space-y-3 text-xs text-[#1b2a4a]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
                    className={`px-3 py-1.5 rounded-full border font-medium transition cursor-pointer ${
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
            </div>

            <div className="space-y-1">
              <span className="font-semibold block">Featured items</span>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { on: false, label: 'All items' },
                    { on: true, label: 'Featured only' },
                  ] as { on: boolean; label: string }[]
                ).map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={featuredOnly === option.on}
                    onClick={() => setFilters({ featured: option.on ? '1' : null })}
                    className={`px-3 py-1.5 rounded-full border font-medium transition cursor-pointer ${
                      featuredOnly === option.on
                        ? 'bg-[#1b2a4a] text-white border-[#1b2a4a]'
                        : 'bg-white text-[#1b2a4a] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="font-semibold block">PI items (price will be listed in confirmation email)</span>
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
                    className={`px-3 py-1.5 rounded-full border font-medium transition cursor-pointer ${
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
              <button type="button" onClick={clearFilters} className="text-blue-600 underline font-medium cursor-pointer">
                Clear all filters
              </button>
            )}
          </div>
        )}

        {activeFilterCount > 0 && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                cat && { label: cat, clear: { cat: null } },
                pub && { label: pub, clear: { pub: null } },
                seriesFilter && { label: `Series: ${seriesFilter}`, clear: { series: null } },
                priceBand && { label: PRICE_BANDS.find((b) => b.key === priceBand)?.label ?? priceBand, clear: { price: null } },
                authorFilter && { label: `Author: ${authorFilter}`, clear: { author: null } },
                illusFilter && { label: `Illustrator: ${illusFilter}`, clear: { illus: null } },
                featuredOnly && { label: 'Featured only', clear: { featured: null } },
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
                  className="bg-amber-300 text-black text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm cursor-pointer"
                >
                  {chip.label} ✕
                </button>
              ))}
          </div>
        )}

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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
          {filteredProducts.slice(0, visibleCount).map((item, index) => {
            const itemIsPi = isPriceInquiry(item);
            const itemIsFeatured = Boolean(item.featured);
            const itemAuthor = clean(item.author);
            const itemPublisher = publisherOf(item);
const cardStyle =
    itemIsFeatured && itemIsPi
      ? 'bg-yellow-100/80 border-2 border-orange-500 ring-2 ring-yellow-300'
      : itemIsFeatured
        ? 'bg-yellow-100/80 border-2 border-yellow-400'
        : itemIsPi
          ? 'bg-orange-100/80 border-2 border-orange-400'
          : 'bg-white border border-slate-200';

            return (
              <div
                key={`${item.id}-${index}`}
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
                  <p className="text-[#1b2a4a] text-sm font-semibold leading-snug break-words">
                    {formatPiTitle(item.title, itemIsPi)}
                  </p>
                  <p className="text-slate-500 text-xs font-normal truncate">
                    by {itemAuthor || 'Unknown'}
                  </p>
                  {itemPublisher && (
                    <p className="text-slate-400 text-[11px] font-normal truncate">
                      {itemPublisher}
                    </p>
                  )}
                  <p
                    className={
                      itemIsPi
                        ? 'text-orange-600 text-sm font-bold'
                        : 'text-emerald-600 text-sm font-bold'
                    }
                  >
                    {itemIsPi ? 'Price will be listed in Confirmation Email' : `$${Number(item.price).toFixed(2)}`}
                  </p>
                </div>

                <AddToOrder product={item} />
              </div>
            );
          })}
        </div>

        {filteredProducts.length > visibleCount && (
          <div className="pt-2 flex flex-col items-center gap-2">
            <p className="text-xs text-[#1b2a4a] font-medium">
              Showing {Math.min(visibleCount, filteredProducts.length)} of {filteredProducts.length} items
            </p>
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              className="bg-[#1b2a4a] hover:bg-[#283e6d] text-white text-xs font-bold px-4 py-2 rounded-xl shadow-sm transition cursor-pointer"
            >
              Show {Math.min(PAGE_SIZE, filteredProducts.length - visibleCount)} more
            </button>
          </div>
        )}
      </main>

      <ScrollToTop />
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-blue-400 text-white flex items-center justify-center text-xs md:text-sm">
          Loading catalog search...
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}