import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppTopbar } from "@/components/AppTopbar";
import { myBusinesses, ROLE_LABEL } from "@/lib/auth";

export const metadata: Metadata = { title: "Your businesses" };

export default async function BusinessesPage() {
  const { user, list } = await myBusinesses();
  if (list.length === 0) redirect("/onboarding");
  if (list.length === 1) redirect(`/b/${list[0].business.id}`);
  return (
    <>
      <AppTopbar email={user.email} />
      <div className="prose stack">
        <div className="row between">
          <h1>Your businesses</h1>
          <Link className="btn" href="/onboarding">+ Add a business</Link>
        </div>
        <div className="grid">
          {list.map(({ business, role }) => (
            <Link key={business.id} href={`/b/${business.id}`} className="card" style={{ color: "inherit" }}>
              <h3>{business.name}</h3>
              <span className="pill brand">{ROLE_LABEL[role]}</span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
