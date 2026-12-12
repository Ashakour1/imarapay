import Image from "next/image";
import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center" aria-label="ImaraPay home">
      <Image
        src="/logo.png"
        alt="imaraPay"
        width={784}
        height={172}
        priority
        className="h-8 w-auto sm:h-9"
        style={{ width: "auto" }}
      />
    </Link>
  );
}
