import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="logo">
      nex<span>o</span>ra
    </Link>
  );
}
