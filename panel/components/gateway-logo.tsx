import Image from "next/image";

/** Operator logo, or a monogram when we don't have the artwork yet. */
export function GatewayLogo({ name, logo, size = "md" }: { name: string; logo: string | null; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-14 w-14 rounded-2xl" : "h-10 w-10 rounded-xl";
  return (
    <span className={`grid shrink-0 place-items-center bg-white ring-1 ring-ink-100 ${box}`}>
      {logo ? (
        <Image src={logo} alt="" width={96} height={64} className="h-1/2 w-auto max-w-[75%] object-contain" style={{ width: "auto" }} />
      ) : (
        <span className={`font-bold tracking-tight text-navy-800 ${size === "lg" ? "text-sm" : "text-[11px]"}`}>{name.slice(0, 4).toUpperCase()}</span>
      )}
    </span>
  );
}
