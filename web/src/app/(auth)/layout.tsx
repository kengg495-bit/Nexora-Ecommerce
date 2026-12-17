import { Logo } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="auth">
      <section className="pitch">
        <Logo />
        <span className="tag">One business platform for Filipino companies</span>
        <div className="pitch-body">
          <h1>Your whole business. <span>One platform.</span></h1>
          <p>
            Sales, orders, COD remittances, costs and your team from every store and channel, together in one
            system, with profit you can trust.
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
