import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";
import { SiteFooter } from "@/components/SiteFooter";
import { getUser } from "@/lib/auth";
import { isConfigured } from "@/lib/env";

const FEATURES = [
  { title: "Real profit, not just sales", body: "See what you keep after COD fees, returns (RTS), platform fees, shipping and ads. Every number says if it is verified or estimated." },
  { title: "Every channel in one place", body: "Bring in orders from Shopee, TikTok Shop, Lazada, Facebook and your couriers. Verity remembers each file, so the next upload takes seconds." },
  { title: "Safe for your team", body: "Staff see orders, not your costs. Partners can read numbers but change nothing. Every change is recorded." },
  { title: "AI agents, coming next", body: "Agents that chase unpaid COD, watch your stock and pause losing ads. They do the routine work and wait for your OK." },
];

export default async function Home() {
  const user = isConfigured ? (await getUser()).user : null;
  return (
    <>
      <header className="topbar landing-top">
        <Logo />
        <div className="row">
          {user ? (
            <Link className="btn pri" href="/businesses">Open my dashboard</Link>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link className="btn pri" href="/signup">Start free</Link>
            </>
          )}
        </div>
      </header>
      <div className="landing-hero">
        <section className="hero wrap">
          <SetupNotice />
          <h1>
            Your whole business. <span className="grad">One platform.</span>
          </h1>
          <p className="muted">
            Sales, orders, COD remittances, costs and your team from every store and channel, together in one system,
            with profit you can trust. Built for Filipino companies, starting with online sellers. Free for 14 days.
          </p>
          <div className="row">
            <Link className="btn pri" href="/signup">Create my free account</Link>
            <Link className="btn" href="/login">I already have an account</Link>
          </div>
        </section>
      </div>
      <main className="wrap" style={{ paddingTop: 40 }}>
        <section className="grid">
          {FEATURES.map((f) => (
            <div className="card" key={f.title}>
              <h3>{f.title}</h3>
              <p className="muted small" style={{ margin: 0 }}>{f.body}</p>
            </div>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
