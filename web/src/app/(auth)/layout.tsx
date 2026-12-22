import { Logo } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="auth">
      <section className="pitch">
        <Logo />
        <span className="tag">Free Profit Leak Audit for online sellers</span>
        <div className="pitch-body">
          <h1>Find where your shop <span>leaks money.</span></h1>
          <p>
            Your real profit after COD fees, returns, platform fees, shipping and ads, and how much couriers and
            platforms still owe you. Free to start, no card.
          </p>
        </div>
      </section>
      <section className="formside">
        <div className="formcol stack">
          <SetupNotice />
          {children}
        </div>
      </section>
    </div>
  );
}
