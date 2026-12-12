import { Suspense } from "react";
import { HostedCheckout } from "./checkout";

export const metadata = { title: "Pay securely", robots: { index: false, follow: false } };

/** The hosted payment page a business sends its customer to: /c/cs_… */
export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-ink-50" />}>
      <HostedCheckout />
    </Suspense>
  );
}
