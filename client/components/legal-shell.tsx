import Link from "next/link";
import type { ReactNode } from "react";
import { Container } from "./ui";
import { mail } from "@/lib/brand";

export const legalNav = [
  { href: "/legal/compliance", label: "Compliance" },
  { href: "/legal/privacy", label: "Privacy policy" },
  { href: "/legal/terms", label: "Terms of service" },
  { href: "/legal/cookies", label: "Cookie policy" },
  { href: "/legal/acceptable-use", label: "Acceptable use" },
  { href: "/legal/dpa", label: "Data processing" },
];

type LegalBlock = {
  paragraphs?: string[];
  items?: string[];
  ordered?: boolean;
  after?: string[];
};

export type LegalSection = LegalBlock & {
  id: string;
  title: string;
  subsections?: (LegalBlock & { title: string })[];
};

export function LegalShell({
  title,
  intro,
  updated,
  sections,
}: {
  title: string;
  intro: string;
  updated: string;
  sections: LegalSection[];
}) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">Legal</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-ink-900 sm:text-5xl">{title}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-ink-600">{intro}</p>
        <p className="mt-4 text-sm text-ink-500">Last updated {updated}</p>
        <div className="mt-12 grid gap-10 lg:grid-cols-12">
          <aside className="lg:col-span-4">
            <div className="rounded-2xl border border-ink-100 bg-ink-50/50 p-5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
              <p className="text-xs font-semibold tracking-wider text-ink-500 uppercase">Legal documents</p>
              <ul className="mt-3 space-y-2">
                {legalNav.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="text-sm text-ink-700 hover:text-brand-700">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-xs font-semibold tracking-wider text-ink-500 uppercase">On this page</p>
              <ul className="mt-3 space-y-2">
                {sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="text-sm text-ink-700 hover:text-brand-700">
                      {section.title}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-6 text-sm font-semibold text-ink-900">Questions?</p>
              <p className="mt-1 text-sm leading-6 text-ink-600">Email us and we&apos;ll respond within two business days.</p>
              <a href={`mailto:${mail("info")}`} className="mt-3 inline-flex text-sm font-semibold text-brand-700">
                {mail("info")}
              </a>
            </div>
          </aside>
          <div className="space-y-12 lg:col-span-8">
            {sections.map((section) => (
              <article key={section.id} id={section.id} className="scroll-mt-24">
                <h2 className="text-2xl font-semibold tracking-tight text-ink-900">{section.title}</h2>
                {renderBlock(section)}
                {section.subsections?.map((sub) => (
                  <div key={sub.title} className="mt-8">
                    <h3 className="text-lg font-semibold text-ink-900">{sub.title}</h3>
                    {renderBlock(sub)}
                    {renderParagraphs(sub.after)}
                  </div>
                ))}
                {renderParagraphs(section.after)}
              </article>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

const renderParagraphs = (paragraphs?: string[]) =>
  paragraphs?.map((paragraph) => (
    <p key={paragraph} className="mt-4 text-base leading-7 text-ink-600">
      {linkify(paragraph)}
    </p>
  ));

// "Label: text" items get a bold label, as in definitions and tables.
const renderItem = (item: string) => {
  const match = item.match(/^([^:]{1,40}): (.*)$/);
  if (!match) return linkify(item);
  return (
    <>
      <span className="font-semibold text-ink-900">{match[1]}:</span> {linkify(match[2])}
    </>
  );
};

const renderBlock = (block: LegalBlock) => {
  const List = block.ordered ? "ol" : "ul";
  return (
    <>
      {renderParagraphs(block.paragraphs)}
      {block.items ? (
        <List className={`mt-4 space-y-2 pl-5 text-sm leading-6 text-ink-700 ${block.ordered ? "list-decimal" : "list-disc"}`}>
          {block.items.map((item) => (
            <li key={item}>{renderItem(item)}</li>
          ))}
        </List>
      ) : null}
    </>
  );
};

// Names of other legal documents that become links when they appear in the text.
const docLinks: Record<string, string> = {
  "Terms of Service": "/legal/terms",
  "Data Processing Agreement": "/legal/dpa",
  "Acceptable Use Policy": "/legal/acceptable-use",
};

const linkClass = "font-medium text-brand-700 hover:text-brand-800";

function linkify(text: string): ReactNode {
  const parts = text.split(/([a-z.]+@getimarapay\.com|https:\/\/\S+|Terms of Service|Data Processing Agreement|Acceptable Use Policy)/g);
  return parts.map((part, index) => {
    if (part.startsWith("https://")) {
      return (
        <a key={index} href={part} className={linkClass}>
          {part}
        </a>
      );
    }
    if (part.includes("@getimarapay.com")) {
      return (
        <a key={index} href={`mailto:${part}`} className={linkClass}>
          {part}
        </a>
      );
    }
    if (docLinks[part]) {
      return (
        <Link key={index} href={docLinks[part]} className={linkClass}>
          {part}
        </Link>
      );
    }
    return <span key={index}>{part}</span>;
  });
}
