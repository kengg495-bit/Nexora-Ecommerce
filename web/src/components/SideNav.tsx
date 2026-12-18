"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "./NavIcon";

export type NavItem = { href: string; label: string; icon: string; section?: string; count?: number };

export function SideNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <>
      {items.map((i, n) => {
        const heading = i.section && i.section !== items[n - 1]?.section ? i.section : null;
        return (
          <div key={i.href} style={{ display: "contents" }}>
            {heading && <div className="navsec">{heading}</div>}
            <Link href={i.href} className="nl" aria-current={path === i.href ? "page" : undefined}>
              <NavIcon name={i.icon} />
              {i.label}
              {i.count ? <span className="navcount" aria-label={`${i.count} waiting`}>{i.count}</span> : null}
            </Link>
          </div>
        );
      })}
    </>
  );
}
