"use client";

import { can, useAdmin } from "@/lib/admin";
import { PageHeader } from "@/components/ui";
import { ButtonLink } from "@/components/admin/page-parts";
import { MerchantList } from "@/components/admin/merchant-list";

export default function MerchantsPage() {
  const { me } = useAdmin();
  return (
    <>
      <PageHeader
        title="All merchants"
        description="Every business on ImaraPay. Search by name, owner email or registration number."
        action={can(me.role, "compliance") ? <ButtonLink href="/admin/merchants/new">Add merchant</ButtonLink> : null}
      />
      <MerchantList />
    </>
  );
}
