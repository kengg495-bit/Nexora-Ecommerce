"use client";

import { useState, type ReactNode } from "react";
import { RAIL_COOKIE } from "@/lib/nav";

/**
 * The Verity AI panel on the right. On wide screens it sits beside the page and can be hidden (remembered);
 * on smaller screens it opens over the page from a button in the corner.
 */
export function RailFrame({ initialClosed, waiting, children }: { initialClosed: boolean; waiting: number; children: ReactNode }) {
  const [closed, setClosed] = useState(initialClosed);
  const [open, setOpen] = useState(false);
  const remember = (show: boolean) => {
    document.cookie = `${RAIL_COOKIE}=${show ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  };
  const hide = () => { setClosed(true); setOpen(false); remember(false); };
  const show = () => { setClosed(false); setOpen(true); remember(true); };

  return (
    <>
      <aside className={`rail${closed ? " closed" : ""}${open ? " open" : ""}`} aria-label="Verity AI">
        <button type="button" className="rail-hide" onClick={hide} aria-label="Hide Verity AI" title="Hide">✕</button>
        {children}
      </aside>
      <button type="button" className="rail-fab noprint" onClick={show} aria-label={`Open Verity AI${waiting ? `, ${waiting} waiting for your OK` : ""}`}>
        <span className="orb" aria-hidden="true" />
        Verity AI
        {waiting ? <span className="navcount">{waiting}</span> : null}
      </button>
    </>
  );
}
