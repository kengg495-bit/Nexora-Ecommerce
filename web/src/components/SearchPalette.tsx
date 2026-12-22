"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { matchPages, type SearchPage } from "@/lib/search";
import { searchBusiness, type SearchHit } from "@/app/b/[businessId]/search-actions";

type Row = { href: string; title: string; detail: string; group: string };

/** Ctrl K (⌘K on a Mac) search: pages, orders and products. Also opens from the Search button in the side menu. */
export function SearchPalette({ businessId, pages }: { businessId: string; pages: SearchPage[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const ask = useRef(0);

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function show() {
    setQ("");
    setHits([]);
    setLoading(false);
    setActive(0);
    setOpen(true);
    setTimeout(() => input.current?.focus(), 0);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function type(value: string) {
    setQ(value);
    setActive(0);
    clearTimeout(timer.current);
    const text = value.trim();
    const n = ++ask.current;
    if (text.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(() => {
      searchBusiness(businessId, text)
        .then((res) => { if (n === ask.current) setHits(res); })
        .catch(() => { if (n === ask.current) setHits([]); })
        .finally(() => { if (n === ask.current) setLoading(false); });
    }, 200);
  }

  const rows: Row[] = useMemo(() => [
    ...matchPages(pages, q, q.trim() ? 5 : 8).map((p) => ({ href: p.href, title: p.label, detail: p.section ?? "", group: "Pages" })),
    ...hits.filter((h) => h.kind === "order").map((h) => ({ ...h, group: "Orders" })),
    ...hits.filter((h) => h.kind === "product").map((h) => ({ ...h, group: "Products" })),
  ], [pages, q, hits]);

  const current = Math.min(active, Math.max(rows.length - 1, 0));

  function go(r: Row | undefined) {
    if (!r) return;
    setOpen(false);
    router.push(r.href);
  }

  function onInputKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(current + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(current - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); go(rows[current]); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
  }

  return (
    <>
      <button type="button" className="searchbtn" onClick={show} aria-haspopup="dialog">
        <span>Search</span>
        <kbd>Ctrl K</kbd>
      </button>
      {open && (
        <div className="palette-back" onMouseDown={() => setOpen(false)}>
          <div className="palette" role="dialog" aria-modal="true" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}>
            <input
              ref={input}
              type="search"
              value={q}
              onChange={(e) => type(e.target.value)}
              onKeyDown={onInputKey}
              placeholder="Order no., buyer, tracking, product or page"
              aria-label="Search"
              aria-controls="palette-list"
              aria-activedescendant={rows[current] ? `pal-${current}` : undefined}
              autoComplete="off"
            />
            <ul id="palette-list" role="listbox" aria-label="Results">
              {rows.map((r, i) => (
                <li key={`${r.group}-${r.href}-${i}`} id={`pal-${i}`} role="option" aria-selected={i === current}
                  onMouseEnter={() => setActive(i)} onClick={() => go(r)}>
                  {(i === 0 || rows[i - 1].group !== r.group) && <div className="palette-group">{r.group}</div>}
                  <div className="palette-row">
                    <b>{r.title}</b>
                    {r.detail && <span className="small muted">{r.detail}</span>}
                  </div>
                </li>
              ))}
            </ul>
            <div className="palette-foot small muted" aria-live="polite">
              {loading ? "Searching…" : q.trim().length >= 2 && hits.length === 0 ? "No orders or products found." : "↑ ↓ to move · Enter to open · Esc to close"}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
