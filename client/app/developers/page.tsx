import { redirect } from "next/navigation";
import { DOCS_URL } from "@/lib/links";

// The developer docs live on their own site.
export default function DevelopersPage() {
  redirect(DOCS_URL);
}
