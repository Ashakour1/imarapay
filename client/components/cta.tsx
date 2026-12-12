import { ArrowIcon } from "./icons";
import { Button, Container } from "./ui";
import { QuickSignup } from "./quick-signup";
import { DOCS_URL } from "@/lib/links";

export function CtaBand() {
  return (
    <section className="bg-brand-800 py-20 sm:py-24">
      <Container>
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h2 className="text-balance text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Start accepting payments across East Africa today.
            </h2>
            <p className="mt-4 text-lg text-brand-100">
              Activate your account in minutes. No setup fees, no monthly minimums. Sandbox access included.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button href="/contact" size="md" variant="ghost">
                Talk to sales
              </Button>
              <Button href={DOCS_URL} size="md" variant="ghost">
                Read the docs
                <ArrowIcon />
              </Button>
            </div>
          </div>
          <QuickSignup />
        </div>
      </Container>
    </section>
  );
}
