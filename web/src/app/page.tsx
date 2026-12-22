import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";
import { SiteFooter } from "@/components/SiteFooter";
import { getUser } from "@/lib/auth";
import { isConfigured } from "@/lib/env";

const AUDIT_SIGNUP = "/signup?goal=audit";

const STEPS = [
  { title: "Create a free account", body: "One minute. No card." },
  { title: "Upload last month's export", body: "The order file from Shopee, TikTok Shop or Lazada, or your own sheet. No file yet? Try a sample shop." },
  { title: "See your Profit Leak Audit", body: "Your real profit and where it leaks: returns (RTS), money couriers and platforms still owe you, losing products and ads." },
];

// What the audit shows, as it appears for Verity's sample shop (made-up orders, not a real seller).
const EXAMPLE = [
  { label: "Delivered sales", value: "₱30,724" },
  { label: "You really kept", value: "₱8,270" },
  { label: "Lost to returns (RTS)", value: "₱1,110" },
  { label: "You can still claim", value: "₱1,055" },
];

const FEATURES = [
  { title: "Real profit, not just sales", body: "See what you keep after COD fees, returns (RTS), platform fees, shipping and ads. Every number says if it is verified or estimated." },
  { title: "Every channel in one place", body: "Bring in orders from Shopee, TikTok Shop, Lazada, Facebook and your couriers. Verity remembers each file, so the next upload takes seconds." },
  { title: "Money back from couriers", body: "Verity finds parcels that were returned but never came back, and fees you were charged twice, and writes the claim message for you." },
  { title: "Safe for your team", body: "Staff see orders, not your costs. Partners can read numbers but change nothing. Every change is recorded." },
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
              <Link className="btn pri" href={AUDIT_SIGNUP}>Get my free audit</Link>
            </>
          )}
        </div>
      </header>
      <div className="landing-hero">
        <section className="hero wrap">
          <SetupNotice />
          <p className="pill brand">Free Profit Leak Audit for ecommerce businesses</p>
          <h1>
            Find where your shop <span className="grad">leaks money.</span>
          </h1>
          <p className="muted">
            Upload last month&apos;s Shopee or TikTok export. In about 10 minutes, see your real profit after COD fees,
            returns, platform fees, shipping and ads, and how much couriers and platforms still owe you. No card.
          </p>
          <div className="row">
            {user ? (
              <Link className="btn pri" href="/businesses">Open my dashboard</Link>
            ) : (
              <>
                <Link className="btn pri" href={AUDIT_SIGNUP}>Get my free audit</Link>
                <Link className="btn" href="/login">I already have an account</Link>
              </>
            )}
          </div>
        </section>
      </div>
      <main className="wrap stack" style={{ paddingTop: 40, gap: 40 }}>
        <section aria-labelledby="how">
          <h2 id="how">How the free audit works</h2>
          <ol className="how-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card">
                <span className="how-n" aria-hidden>{i + 1}</span>
                <h3>{s.title}</h3>
                <p className="muted small" style={{ margin: 0 }}>{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="card stack" aria-labelledby="example">
          <div>
            <h2 id="example" style={{ margin: 0 }}>What the audit shows</h2>
            <p className="small muted" style={{ margin: "4px 0 0" }}>Based on Verity&apos;s sample shop: one month of made-up COD orders.</p>
          </div>
          <div className="example-found">Verity found <b>₱2,165</b> this shop can save or claim back.</div>
          <div className="grid">
            {EXAMPLE.map((e) => (
              <div key={e.label}>
                <div className="small muted">{e.label}</div>
                <div style={{ fontSize: 24, fontWeight: 700 }}>{e.value}</div>
              </div>
            ))}
          </div>
          {!user && <div><Link className="btn pri" href={AUDIT_SIGNUP}>Find my own leaks</Link></div>}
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
