'use client';

import { useEffect, useState } from 'react';
import { CatalogLink, getCatalogLinks } from '@/app/data/catalogLinks';

// Sidebar buttons that open Buck's catalog links (from catalog-links.csv) in a new tab.
// Shows nothing if the file is missing or empty.
export default function CatalogLinks() {
  const [links, setLinks] = useState<CatalogLink[]>([]);
  useEffect(() => {
    let alive = true;
    getCatalogLinks().then((l) => { if (alive) setLinks(l); });
    return () => { alive = false; };
  }, []);
  if (links.length === 0) return null;
  return (
    <div className="space-y-2 w-full">
      <p className="text-[#1b2a4a] text-[11px] font-bold">Catalogs</p>
      {links.map((l) => (
        <a key={l.name + l.url} href={l.url} target="_blank" rel="noopener noreferrer"
          className="block w-full text-center bg-white border border-slate-200 text-[#1b2a4a] text-sm font-semibold py-2 px-3 rounded-xl shadow-sm hover:bg-slate-50">
          {l.name}
        </a>
      ))}
    </div>
  );
}
