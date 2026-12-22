import { Logo } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="auth">
      <section className="pitch">
        <Logo />
        <span className="tag">Business automation for ecommerce</span>
        <div className="pitch-body">
          <h1>Run your ecommerce business <span>on autopilot.</span></h1>
          <p>
            Verity brings your orders, stock, costs and payouts together in one workspace. AI helpers encode orders,
            flag risky COD orders and track money owed by couriers and marketplaces, so you always know your real
            profit.
          </p>
          <ul className="pitch-points">
            <li>Real profit after fees, returns, shipping and ads</li>
            <li>AI helpers that do the routine work and ask before they act</li>
            <li>One workspace for your whole team, with the right access for each role</li>
          </ul>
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
