import type { Metadata } from "next";
import { LegalShell } from "@/components/legal-shell";

export const metadata: Metadata = { title: "Data processing" };

export default function DpaPage() {
  return (
    <LegalShell
      title="Data processing agreement"
      updated="May 2026"
      intro="This Data Processing Agreement (DPA) governs how ImaraPay processes personal data on behalf of our merchants. It is incorporated into our Terms of Service and applies whenever you use the ImaraPay platform to process information about your end customers."
      sections={[
        {
          id: "roles",
          title: "Roles of the parties",
          paragraphs: ["When ImaraPay processes personal data on your instructions to deliver the platform, you act as the data controller and ImaraPay acts as your data processor. When ImaraPay processes personal data for its own purposes — for example, to operate its risk and compliance programme — ImaraPay acts as an independent data controller."],
        },
        {
          id: "purpose",
          title: "Subject-matter & purpose",
          paragraphs: ["ImaraPay processes personal data to provide payment processing, settlement, reporting, and related services described in our Terms of Service. The categories of data and data subjects, and the duration of processing, are described below."],
          items: [
            "Data subjects — your end customers, your employees and authorised users, and other individuals whose information is submitted to ImaraPay.",
            "Categories of data — identifiers (name, email, phone), financial data (masked card details, mobile-money numbers, transaction amounts), and technical data (IP, device metadata).",
            "Special categories — generally none. Identity-document data (e.g. national ID images) may be processed for KYC where you choose to use that feature.",
            "Duration — for the term of your subscription plus any retention period required by law.",
          ],
        },
        {
          id: "obligations",
          title: "Processor obligations",
          paragraphs: ["ImaraPay processes personal data only on your documented instructions, including those given through the dashboard and APIs. ImaraPay ensures that personnel authorised to process personal data are bound by confidentiality, that appropriate technical and organisational measures are in place, and that any processing complies with applicable data-protection law."],
        },
        {
          id: "security",
          title: "Security measures",
          paragraphs: ["ImaraPay implements security measures appropriate to the risk, including but not limited to:"],
          items: [
            "Encryption of personal data in transit (TLS 1.3) and at rest (AES-256).",
            "Tokenisation of cardholder data; raw PANs never reach merchant systems.",
            "Role-based access control and multi-factor authentication for all production systems.",
            "Continuous logging, monitoring, and alerting; dedicated security operations.",
            "Annual penetration tests by independent firms and an active bug-bounty programme.",
            "Documented business continuity and disaster-recovery plans, tested at least annually.",
          ],
        },
        {
          id: "subprocessors",
          title: "Sub-processors",
          paragraphs: [
            "ImaraPay engages a limited number of sub-processors to deliver the platform. We impose contractual obligations on each sub-processor that are no less protective than those in this DPA. The current list of sub-processors is updated when changes occur.",
            "We notify customers of new sub-processors at least 30 days before they begin processing personal data and offer an opportunity to object on reasonable grounds.",
          ],
        },
        {
          id: "transfers",
          title: "International transfers",
          paragraphs: ["Where personal data is transferred outside the country of collection, we rely on appropriate safeguards such as Standard Contractual Clauses and equivalent mechanisms recognised by local regulators, together with supplementary technical measures (encryption, tokenisation) to protect the data."],
        },
        {
          id: "requests",
          title: "Data-subject requests",
          paragraphs: ["If a data subject contacts ImaraPay directly with a request to exercise their rights in respect of data processed on your behalf, we will refer them to you. We will assist you in responding to such requests through reasonable technical and organisational measures, including dashboard exports and APIs."],
        },
        {
          id: "incidents",
          title: "Personal-data incidents",
          paragraphs: ["ImaraPay notifies you without undue delay — and in any event within 72 hours — after becoming aware of a personal-data breach affecting your data. Our notice will describe the nature of the incident, the categories and approximate number of data subjects affected, the likely consequences, and the measures taken or proposed to address it."],
        },
        {
          id: "audits",
          title: "Audits",
          paragraphs: ["We make available the information necessary to demonstrate compliance with this DPA, including independent audit reports (such as our SOC 2 Type II report) under NDA. Where additional audit is reasonably required by your data-protection authority, we will cooperate with reasonable requests during business hours and at your cost."],
        },
        {
          id: "deletion",
          title: "Return & deletion",
          paragraphs: ["On termination of the underlying agreement, ImaraPay will return or delete personal data processed on your behalf, except to the extent retention is required by law (for example, transaction records retained under AML obligations). Backup copies are securely overwritten in accordance with our standard backup schedule."],
        },
      ]}
    />
  );
}
