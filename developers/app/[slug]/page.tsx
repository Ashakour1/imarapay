import { DocPage, metadataFor } from "@/components/doc-page";
import { PAGES } from "@/lib/docs";

export const dynamicParams = false; // only the pages in PAGES exist

export const generateStaticParams = () => PAGES.filter((p) => p.slug !== "index").map((p) => ({ slug: p.slug }));

export const generateMetadata = async ({ params }: PageProps<"/[slug]">) => metadataFor((await params).slug);

export default async function Page({ params }: PageProps<"/[slug]">) {
  return <DocPage slug={(await params).slug} />;
}
