"use client";

import { useParams } from "next/navigation";
import { LimitFormPage } from "@/components/admin/limit-form";

export default function EditLimitPage() {
  const { currency } = useParams<{ currency: string }>();
  return <LimitFormPage currency={currency.toUpperCase()} />;
}
