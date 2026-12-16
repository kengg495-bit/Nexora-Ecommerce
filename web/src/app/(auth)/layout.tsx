import { Logo } from "@/components/Logo";
import { SetupNotice } from "@/components/SetupNotice";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="narrow stack">
      <div style={{ textAlign: "center", marginBottom: 8 }}>
        <Logo />
      </div>
      <SetupNotice />
      {children}
    </div>
  );
}
