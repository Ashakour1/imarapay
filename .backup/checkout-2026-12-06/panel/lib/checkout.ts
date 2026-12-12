import type { Tone } from "@/components/ui";

/** A hosted checkout page, as the dashboard sees it (GET /panel/payment-links). */
export type CheckoutSession = {
  id: string;
  url: string;
  mode: "test" | "live";
  source: "api" | "dashboard";
  status: "open" | "paid" | "expired";
  amount: number;
  currency: string;
  description: string | null;
  reference: string | null;
  methods: string[];
  successUrl: string | null;
  cancelUrl: string | null;
  transactionId: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
};

export const CHECKOUT_STATUS: Record<CheckoutSession["status"], { label: string; tone: Tone }> = {
  open: { label: "Waiting for payment", tone: "blue" },
  paid: { label: "Paid", tone: "green" },
  expired: { label: "Expired", tone: "gray" },
};

/** A gateway a customer can pay with (GET /panel/providers). */
export type AvailableMethod = { code: string; name: string; type: string; logo: string | null; currencies: string[]; minAmount: number; maxAmount: number | null };
