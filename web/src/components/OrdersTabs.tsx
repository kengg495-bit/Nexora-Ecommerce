"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Tabs across the order pages (All orders, Board, My queue, Encode an order). Shown only on those pages. */
export function OrdersTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const path = usePathname();
  if (tabs.length < 2 || !tabs.some((t) => t.href === path)) return null;
  return (
    <div role="navigation" className="tabs noprint" aria-label="Order pages">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={t.href === path ? "page" : undefined}>{t.label}</Link>
      ))}
    </div>
  );
}
