"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { NavIcon } from "./NavIcon";
import { NAV_COOKIE, SECTIONS, type NavItem, type NavMode } from "@/lib/nav";

/** "All tools": every page, grouped, in a panel on the right. Also switches the sidebar between Simple and All. */
export function AllTools({ items, mode }: { items: NavItem[]; mode: NavMode }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const choose = (next: NavMode) => {
    document.cookie = `${NAV_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };

  return (
    <>
      <button type="button" className="nl alltools-btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <NavIcon name="menu" />
        All tools
      </button>
      {open && (
        <div className="drawer-back" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="drawer" role="dialog" aria-modal="true" aria-label="All tools">
            <div className="row between">
              <h2 style={{ margin: 0 }}>All tools</h2>
              <button type="button" className="btn small" onClick={() => setOpen(false)} aria-label="Close">✕</button>
            </div>
            <div className="mode-sw" role="group" aria-label="Menu size">
              <button type="button" aria-pressed={mode === "simple"} onClick={() => choose("simple")}>Simple menu</button>
              <button type="button" aria-pressed={mode === "all"} onClick={() => choose("all")}>All tools</button>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              {mode === "simple" ? "The sidebar shows the pages most owners use. Every page is listed here." : "The sidebar shows every page."}
            </p>
            {SECTIONS.map((s) => {
              const list = items.filter((i) => i.section === s);
              if (!list.length) return null;
              return (
                <section key={s} className="drawer-group">
                  <h3>{s}</h3>
                  {list.map((i) => (
                    <Link key={i.key} href={i.href} className="drawer-link" onClick={() => setOpen(false)}>
                      <NavIcon name={i.icon} />
                      {i.label}
                      {i.count ? <span className="navcount">{i.count}</span> : null}
                    </Link>
                  ))}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
