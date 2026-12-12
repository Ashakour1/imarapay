"use client";

import { PageHeader } from "@/components/ui";
import { MerchantList } from "@/components/admin/merchant-list";

export default function ReviewQueuePage() {
  return (
    <>
      <PageHeader title="Review queue" description="Businesses that submitted their documents, oldest first. Open one to check its documents and decide." />
      <MerchantList lockTab="review" />
    </>
  );
}
