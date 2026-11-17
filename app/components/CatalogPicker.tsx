'use client';

import { useEffect, useState } from 'react';
import { listCatalogs, setCatalogChoice } from '@/app/data/catalog';

// Lets the customer pick which catalog file on the server to shop from (e.g. KSU Nov 2026 or an older month).
// The list comes from catalogs.php, so a new file Buck uploads shows up here by itself.
export default function CatalogPicker() {
  const [catalogs, setCatalogs] = useState<{ name: string; label: string; current: boolean }[]>([]);

  useEffect(() => {
    let alive = true;
    listCatalogs().then((list) => { if (alive) setCatalogs(list); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (catalogs.length === 0) return null;
  const current = catalogs.find((c) => c.current) ?? catalogs[0];

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm flex items-center justify-between gap-3">
      <label htmlFor="catalog-picker" className="text-[#1b2a4a] text-sm font-bold shrink-0">Catalog</label>
      {catalogs.length === 1 ? (
        <span className="text-slate-700 text-sm font-semibold">{current.label}</span>
      ) : (
        <select
          id="catalog-picker"
          value={current.name}
          onChange={(e) => { setCatalogChoice(e.target.value); window.location.reload(); }}
          className="min-w-0 flex-1 max-w-[14rem] border border-slate-300 rounded-xl bg-white text-slate-800 text-sm font-semibold py-1.5 px-2"
        >
          {catalogs.map((c, i) => (
            <option key={c.name} value={c.name}>{c.label}{i === 0 ? ' (newest)' : ''}</option>
          ))}
        </select>
      )}
    </div>
  );
}
