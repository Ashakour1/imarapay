import { DocPage, metadataFor } from "@/components/doc-page";

export const generateMetadata = () => metadataFor("index");

export default function Home() {
  return <DocPage slug="index" />;
}
