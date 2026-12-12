import fs from "node:fs/promises";
import path from "node:path";
import { Marked } from "marked";

/** Where things live. Set these in .env.local / the host's environment for production. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "http://localhost:3000";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001";

/** Every page, in sidebar order. The slug is the file name in content/ ("index" is the home page). */
export const PAGES = [
  { slug: "index", title: "Introduction", group: "Getting started" },
  { slug: "authentication", title: "Authentication", group: "Getting started" },
  { slug: "testing", title: "Testing", group: "Getting started" },
  { slug: "payments", title: "Payment prompts", group: "API" },
  { slug: "checkout", title: "Hosted checkout", group: "API" },
  { slug: "transactions", title: "Transactions", group: "API" },
  { slug: "webhooks", title: "Webhooks", group: "API" },
  { slug: "requests", title: "Amounts, retries and limits", group: "Reference" },
  { slug: "errors", title: "Errors", group: "Reference" },
  { slug: "libraries", title: "Libraries and plugins", group: "Reference" },
] as const;

export type Heading = { id: string; text: string };

const idFor = (text: string) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Reads content/<slug>.md and turns it into HTML, with ids on ## headings for the "On this page" list. */
export const loadDoc = async (slug: string) => {
  const page = PAGES.find((p) => p.slug === slug);
  if (!page) return null;

  const source = (await fs.readFile(path.join(process.cwd(), "content", `${slug}.md`), "utf8"))
    .replaceAll("{{API_URL}}", API_URL)
    .replaceAll("{{DASHBOARD_URL}}", DASHBOARD_URL);

  const headings: Heading[] = [];
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        const id = idFor(text);
        if (depth === 2) headings.push({ id, text: text.replace(/<[^>]+>/g, "") });
        return `<h${depth} id="${id}"><a href="#${id}">${text}</a></h${depth}>\n`;
      },
      // Pages link to each other as "webhooks.md"; on the site that's "/webhooks".
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens);
        const local = href.match(/^([a-z-]+)\.md(#.*)?$/);
        const to = local ? `/${local[1] === "index" ? "" : local[1]}${local[2] ?? ""}` : href;
        const outside = /^https?:/.test(to) ? ' target="_blank" rel="noreferrer"' : "";
        return `<a href="${to}"${outside}>${text}</a>`;
      },
    },
  });

  const html = await marked.parse(source);
  const title = source.match(/^# (.+)$/m)?.[1] ?? page.title;
  const description = source.match(/^# .+\n+([^\n#`|>-][^\n]+)/m)?.[1]?.replace(/[`*[\]]|\(.*?\)/g, "") ?? "";
  return { ...page, title, description, html, headings };
};
