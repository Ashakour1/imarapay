import Link from "next/link";
import { notFound } from "next/navigation";
import { loadDoc, PAGES } from "@/lib/docs";

/** One docs page: the article, "On this page" on wide screens, and previous / next links. */
export const DocPage = async ({ slug }: { slug: string }) => {
  const doc = await loadDoc(slug);
  if (!doc) notFound();

  const at = PAGES.findIndex((p) => p.slug === slug);
  const hrefOf = (s: string) => (s === "index" ? "/" : `/${s}`);
  const prev = PAGES[at - 1];
  const next = PAGES[at + 1];

  return (
    <div className="flex gap-10 px-4 py-10 sm:px-8 lg:px-12">
      <article className="min-w-0 flex-1">
        <p className="mb-3 text-sm font-medium text-brand-700">{doc.group}</p>
        <div className="doc max-w-3xl" dangerouslySetInnerHTML={{ __html: doc.html }} />
        <nav className="mt-16 grid max-w-3xl gap-3 border-t border-ink-100 pt-6 sm:grid-cols-2">
          {prev ? (
            <Link href={hrefOf(prev.slug)} className="rounded-xl border border-ink-100 px-4 py-3 hover:border-ink-200 hover:bg-ink-50">
              <span className="block text-xs text-ink-500">Previous</span>
              <span className="font-medium text-ink-900">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={hrefOf(next.slug)} className="rounded-xl border border-ink-100 px-4 py-3 text-right hover:border-ink-200 hover:bg-ink-50">
              <span className="block text-xs text-ink-500">Next</span>
              <span className="font-medium text-ink-900">{next.title}</span>
            </Link>
          ) : null}
        </nav>
      </article>
      {doc.headings.length > 1 ? (
        <aside className="sticky top-26 hidden h-fit w-52 shrink-0 xl:block">
          <p className="mb-3 text-xs font-semibold tracking-wider text-ink-400 uppercase">On this page</p>
          <ul className="grid gap-2 border-l border-ink-100 text-sm">
            {doc.headings.map((h) => (
              <li key={h.id}>
                <a href={`#${h.id}`} className="-ml-px block border-l border-transparent pl-3 text-ink-500 hover:border-ink-400 hover:text-ink-900">
                  {h.text}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
    </div>
  );
};

export const metadataFor = async (slug: string) => {
  const doc = await loadDoc(slug);
  return doc ? { title: slug === "index" ? { absolute: "ImaraPay Docs" } : doc.title, description: doc.description } : {};
};
