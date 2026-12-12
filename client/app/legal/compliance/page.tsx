import type { Metadata } from "next";
import { LegalShell } from "@/components/legal-shell";

export const metadata: Metadata = { title: "Compliance" };

export default function CompliancePage() {
  return (
    <LegalShell
      title="Compliance"
      updated="May 2026"
      intro="ImaraPay operates as a regulated payment service provider across East Africa. This page summarises our regulatory posture, financial-crime controls, and the certifications we maintain."
      sections={[
        {
          id: "licensing",
          title: "Licensing & supervision",
          paragraphs: [
            "Imara Financial Technologies, the company behind ImaraPay, is authorised as a payment service provider in Kenya, Uganda, Tanzania, Rwanda, and Somalia. Each operating entity is supervised by the relevant central bank or payments regulator and is subject to ongoing prudential, conduct, and anti-money-laundering supervision.",
            "Where we offer cross-border payouts and FX, we operate under local foreign-exchange permissions and bilateral arrangements with our banking partners. A current list of licensed entities and registration numbers is available on request.",
          ],
        },
        {
          id: "certifications",
          title: "Certifications",
          paragraphs: ["We invest in independent assurance — not because it is required, but because it is the only credible signal of operational maturity in payments.", "Auditor letters, attestation reports, and our SOC 2 Type II report are available to qualified prospects under NDA."],
          items: [
            "PCI DSS Level 1 — the highest tier of card-data security, audited annually by a Qualified Security Assessor.",
            "ISO/IEC 27001 — information security management system, certified end-to-end.",
            "SOC 2 Type II — security, availability, and confidentiality controls audited continuously.",
            "Local data-protection registration in each market, including registration with Kenya's Office of the Data Protection Commissioner.",
          ],
        },
        {
          id: "aml",
          title: "AML, CFT, and sanctions",
          paragraphs: ["We operate a risk-based anti-money-laundering and counter-financing-of-terrorism programme aligned with the Financial Action Task Force (FATF) recommendations and the requirements of each market we serve."],
          items: [
            "Documented AML, CFT, and sanctions policy reviewed annually by the board.",
            "Tiered customer due diligence and enhanced due diligence for higher-risk merchants.",
            "Real-time sanctions and politically-exposed-person screening on every merchant and counterparty.",
            "Transaction monitoring with typology-based rules and machine-learning detection.",
            "Dedicated Money Laundering Reporting Officer (MLRO) in each licensed market.",
            "Mandatory annual AML, CFT, and sanctions training for every employee.",
          ],
        },
        {
          id: "onboarding",
          title: "Merchant onboarding",
          paragraphs: [
            "Every merchant on ImaraPay completes a Know-Your-Business (KYB) review before going live. We verify legal existence, beneficial ownership, business activity, and intended use of the platform. Where required, we collect additional documentation such as operating licenses, bank statements, or proof of address.",
            "Some industries — adult content, unregulated financial services, gambling without a licence, and a small number of others — are not supported. The full list of restricted businesses is available in our Terms of Service.",
          ],
        },
        {
          id: "reporting",
          title: "Reporting & cooperation",
          paragraphs: [
            "We cooperate with regulators, financial intelligence units, and law-enforcement agencies in line with applicable law. Lawful requests are reviewed by our legal team and responded to via established channels.",
            "We do not provide customer data in response to informal requests. All requests must be served on info@getimarapay.com with appropriate legal authority.",
          ],
        },
      ]}
    />
  );
}
