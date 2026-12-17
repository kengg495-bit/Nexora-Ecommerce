import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="Verity home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/verity-mark.svg" alt="" width={26} height={26} />
      Verity
    </Link>
  );
}
