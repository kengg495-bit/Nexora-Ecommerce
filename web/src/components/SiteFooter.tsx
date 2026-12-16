import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/data-deletion">Delete my data</Link>
        <span>© {new Date().getFullYear()} Nexora</span>
      </div>
    </footer>
  );
}
