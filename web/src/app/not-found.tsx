import Link from "next/link";

export default function NotFound() {
  return (
    <div className="narrow card stack" style={{ textAlign: "center" }}>
      <h1>Page not found</h1>
      <p className="muted">The link may be old or mistyped.</p>
      <Link className="btn pri" href="/">Go home</Link>
    </div>
  );
}
