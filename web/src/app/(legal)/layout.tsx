import { Logo } from "@/components/Logo";
import { SiteFooter } from "@/components/SiteFooter";

export default function LegalLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="topbar"><Logo /></header>
      <main className="prose">
        <p className="notice warn">
          <b>Draft.</b> This page is a placeholder and has not been reviewed by a lawyer. It must be reviewed before
          real customers sign up.
        </p>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
