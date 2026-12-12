export const DECIMALS: Record<string, number> = { USD: 2, KES: 2, UGX: 0, TZS: 2, RWF: 0, ETB: 2, SOS: 2 };

/** 2500, "USD" → "$25.00"; 92000, "UGX" → "UGX 92,000". Amounts are integers in the smallest unit. */
export function formatMoney(minor: number, currency: string, opts: { sign?: boolean } = {}): string {
  const d = DECIMALS[currency] ?? 2;
  const major = Math.abs(minor) / 10 ** d;
  const num = major.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const body = currency === "USD" ? `$${num}` : `${currency} ${num}`;
  const sign = minor < 0 ? "−" : opts.sign && minor > 0 ? "+" : "";
  return `${sign}${body}`;
}

/** "25.00" + USD → 2500 (null if the input isn't a valid amount). */
export function toMinor(input: string, currency: string): number | null {
  const d = DECIMALS[currency] ?? 2;
  const clean = input.replace(/,/g, "").trim();
  if (!new RegExp(`^\\d+(\\.\\d{0,${d}})?$`).test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  const value = Number(whole) * 10 ** d + Number((frac + "0".repeat(d)).slice(0, d) || 0);
  return value > 0 ? value : null;
}

export type Method = "evc_plus" | "zaad" | "sahal" | "mpesa" | "airtel_money" | "mtn_momo" | "card";

export const METHODS: Record<Method, { label: string; logo?: string; currencies: string[]; samplePhone: string }> = {
  evc_plus: { label: "EVC Plus", logo: "/logos/evcplus.webp", currencies: ["USD"], samplePhone: "+252615551234" },
  zaad: { label: "Zaad", currencies: ["USD"], samplePhone: "+252634441234" },
  sahal: { label: "Sahal", currencies: ["USD"], samplePhone: "+252907771234" },
  mpesa: { label: "M-Pesa", logo: "/logos/mpesa.png", currencies: ["KES"], samplePhone: "+254712341234" },
  airtel_money: { label: "Airtel Money", logo: "/logos/airtellogo.png", currencies: ["KES", "UGX", "TZS", "RWF"], samplePhone: "+256701181234" },
  mtn_momo: { label: "MTN MoMo", logo: "/logos/mtn.png", currencies: ["UGX", "RWF"], samplePhone: "+256772301234" },
  card: { label: "Card", currencies: ["USD", "KES"], samplePhone: "" },
};

/** A gateway the panel knows by name, or a plain fallback for gateways added later in the admin. */
export function methodInfo(code: string): { label: string; logo?: string; currencies: string[]; samplePhone: string } {
  return METHODS[code as Method] ?? { label: code.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()), currencies: [], samplePhone: "" };
}

/** The integration options ImaraPay gives a business; each transaction records which one it came through. */
export const INTEGRATIONS: Record<string, { label: string; short: string; body: string }> = {
  api: { label: "API integration", short: "API", body: "Your server sends a PIN prompt straight to the customer (POST /v1/payments)." },
  hosted_checkout: { label: "Hosted checkout", short: "Checkout", body: "You send the customer to the ImaraPay payment page (POST /v1/checkout/sessions)." },
  payment_links: { label: "Payment links", short: "Link", body: "You make a payment page in the dashboard and share its link by WhatsApp, SMS or email." },
};

export type TxnStatus = "created" | "pending" | "succeeded" | "failed" | "expired" | "refunded" | "partially_refunded";

export const STATUS: Record<TxnStatus, { label: string; tone: "green" | "amber" | "red" | "gray" | "blue" }> = {
  created: { label: "Created", tone: "gray" },
  pending: { label: "Pending", tone: "amber" },
  succeeded: { label: "Succeeded", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  expired: { label: "Expired", tone: "gray" },
  refunded: { label: "Refunded", tone: "blue" },
  partially_refunded: { label: "Partly refunded", tone: "blue" },
};

export type Transaction = {
  id: string;
  mode: "test" | "live";
  amount: number;
  currency: string;
  method: string; // gateway code, e.g. "evc_plus"
  integration: string | null; // "api", "hosted_checkout" or "payment_links"
  status: TxnStatus;
  fee: number;
  net: number;
  amountRefunded: number;
  customer: { id?: string | null; phone: string | null };
  riskFlags?: string[];
  reference: string | null;
  description: string | null;
  metadata: Record<string, string>;
  failure: { code: string; message: string } | null;
  providerReference: string | null;
  createdAt: string;
  succeededAt: string | null;
  expiresAt: string;
  merchant?: { id: string; name: string };
};

export type PaymentTry = {
  id: string;
  number: number;
  method: string;
  status: TxnStatus;
  amount: number;
  currency: string;
  customerPhone: string | null;
  card: { brand: string; last4: string } | null;
  failure: { code: string; message: string } | null;
  createdAt: string;
};

export type PaymentLog = {
  at: string;
  event: string; // "created", "initiate", "status_check", "callback", "refund", "staff", or the end status
  outcome: string;
  durationMs?: number;
  request?: unknown;
  response?: unknown;
  by?: string;
  note?: string | null;
};

export type TransactionDetail = Transaction & {
  merchant: { id: string; name: string };
  source: "api" | "dashboard" | "checkout";
  internal?: { providerCost: number; profit: number; adapter: string };
  refunds: { id: string; amount: number; status: string; reason: string | null; createdAt: string }[];
  attempts: { action: string; outcome: string; response?: Record<string, unknown>; durationMs: number; createdAt: string }[];
  /** Every try the customer made on the same checkout, oldest first (just this payment when there's no checkout). */
  tries: PaymentTry[];
  /** What happened to this payment, oldest first. `request`/`response` (raw gateway calls) and `by` (staff name) are for ImaraPay staff only. */
  logs: PaymentLog[];
  ledger: { kind: string; referenceId: string; type: string; provider: string | null; currency: string; amount: number; createdAt: string }[];
};
