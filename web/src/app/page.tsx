import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";
import { SiteFooter } from "@/components/SiteFooter";
import { getUser } from "@/lib/auth";
import { isConfigured } from "@/lib/env";

const FEATURES = [
  { title: "Real profit, not just sales", body: "See what you keep after COD fees, returns (RTS), platform fees, shipping and ads." },
  { title: "Money recovery", body: "Find remittances that never came, wrong fees and lost parcels, then claim them." },
  { title: "Safe for your team", body: "Staff see orders, not your costs. Partners can read numbers but change nothing." },
  { title: "Every change recorded", body: "An activity log nobody can edit, so you always know who did what." },
];

export default async function Home() {
  const user = isConfigured ? (await getUser()).user : null;
  return (
    <>
      <header className="topbar">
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
      <main className="wrap">
        <section className="hero">
          <SetupNotice />
          <h1>
            Know your <span className="grad">real profit</span> after returns, COD and ads.
          </h1>
          <p className="muted">
            Nexora is the money dashboard for Philippine online sellers on Shopee, TikTok Shop, Lazada and Facebook.
            Free for 14 days.
          </p>
          <div className="row">
            <Link className="btn pri" href="/signup">Create my free account</Link>
            <Link className="btn" href="/login">I already have an account</Link>
          </div>
        </section>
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
