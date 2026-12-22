"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "./NavIcon";
import { isCurrent, type NavItem } from "@/lib/nav";

export type { NavItem };

export function SideNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <>
      {items.map((i, n) => {
        const heading = i.section !== "Workspace" && i.section !== items[n - 1]?.section ? i.section : null;
        return (
          <div key={i.href} style={{ display: "contents" }}>
            {heading && <div className="navsec">{heading}</div>}
            <Link href={i.href} className="nl" aria-current={isCurrent(i, path) ? "page" : undefined}>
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
