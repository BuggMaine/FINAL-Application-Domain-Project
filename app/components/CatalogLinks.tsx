'use client';

import { useEffect, useState } from 'react';
import { CatalogLink, getCatalogLinks } from '@/app/data/catalogLinks';

// Buttons that open Buck's outside catalog links (from catalog-links.csv) in a new tab.
//  - variant "sidebar": small buttons for the side panel.
//  - variant "buttons": the big red buttons on the main page. `fallback` is shown if the file is missing or empty.
// Shows nothing if there are no links.
export default function CatalogLinks({ variant = 'sidebar', fallback = [] }: { variant?: 'sidebar' | 'buttons'; fallback?: CatalogLink[] }) {
  const [links, setLinks] = useState<CatalogLink[] | null>(null);
  useEffect(() => {
    let alive = true;
    getCatalogLinks().then((l) => { if (alive) setLinks(l); });
    return () => { alive = false; };
  }, []);
  const shown = links === null ? [] : links.length > 0 ? links : fallback;
  if (shown.length === 0) return null;

  if (variant === 'buttons') {
    return (
      <div className="w-full pt-2 flex flex-col gap-3 text-center">
        <header><h1 className="text-lg font-bold text-[#1b2a4a]">Catalogs:</h1></header>
        {shown.map((l) => (
          <a key={l.name + l.url} href={l.url} target="_blank" rel="noopener noreferrer"
            className="bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-4 rounded-2xl text-xs text-center block transition shadow-md [-webkit-text-stroke:0.2px_black]">
            {l.name}
          </a>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-2 w-full">
      <p className="text-[#1b2a4a] text-[11px] font-bold">Catalogs</p>
      {shown.map((l) => (
        <a key={l.name + l.url} href={l.url} target="_blank" rel="noopener noreferrer"
          className="block w-full text-center bg-white border border-slate-200 text-[#1b2a4a] text-sm font-semibold py-2 px-3 rounded-xl shadow-sm hover:bg-slate-50">
          {l.name}
        </a>
      ))}
    </div>
  );
}
