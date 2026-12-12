import { Suspense } from "react";
import { SetPassword } from "@/components/password-flows";

export default function Page() {
  return (
    <Suspense>
      <SetPassword audience="merchant" kind="invite" />
    </Suspense>
  );
}
