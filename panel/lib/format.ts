import type { BusinessType, DocType, Role } from "./types";

export const COUNTRIES: Record<string, string> = {
  SO: "Somalia",
  KE: "Kenya",
  UG: "Uganda",
  TZ: "Tanzania",
  RW: "Rwanda",
  ET: "Ethiopia",
  DJ: "Djibouti",
};

export const BUSINESS_TYPES: Record<BusinessType, string> = {
  sole_trader: "Sole trader",
  company: "Registered company",
  ngo: "NGO or non-profit",
};

export const ROLES: Record<Role, { label: string; hint: string }> = {
  owner: { label: "Owner", hint: "Full access, including admins" },
  admin: { label: "Admin", hint: "Manage the business and payouts" },
  developer: { label: "Developer", hint: "API keys and integration settings" },
  viewer: { label: "Viewer", hint: "Read-only access" },
};

export const OWNER_ID_TYPES = {
  national_id: "National ID",
  passport: "Passport",
} as const;

export const DOC_TYPES: Record<DocType, { label: string; hint: string }> = {
  registration_cert: { label: "Certificate of registration", hint: "From the business registry" },
  director_id: { label: "Owner or director ID", hint: "National ID or passport, both sides" },
  proof_of_address: { label: "Proof of business address", hint: "Utility bill or lease, last 3 months" },
  tax_cert: { label: "Tax certificate", hint: "Optional for now" },
};

export const WALLETS: Record<string, string> = {
  evc_plus: "EVC Plus",
  zaad: "Zaad",
  sahal: "Sahal",
  mpesa: "M-Pesa",
  airtel_money: "Airtel Money",
  mtn_momo: "MTN MoMo",
};

export const CURRENCIES = ["USD", "KES", "UGX", "TZS", "RWF", "ETB", "SOS"];

export function formatDate(iso: string | null, withTime = false): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

/** "Just now", "5m ago", "3h ago", "4d ago", then the date. */
export function timeAgo(iso: string | null): string {
  if (!iso) return "Never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function canManage(role: Role) {
  return role === "owner" || role === "admin";
}

export function canBuild(role: Role) {
  return role !== "viewer";
}
