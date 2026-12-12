import type { Metadata } from "next";
import { LegalShell } from "@/components/legal-shell";

export const metadata: Metadata = { title: "Cookie policy" };

export default function CookiesPage() {
  return (
    <LegalShell
      title="Cookie policy"
      updated="December 2026"
      intro="This policy explains how ImaraPay, a product of Imara Financial Technologies, uses cookies and similar technologies, what they collect, and how you can manage your preferences."
      sections={[
        {
          id: "introduction",
          title: "1. Introduction",
          paragraphs: [
            "ImaraPay, a product of Imara Financial Technologies, is committed to maintaining transparency regarding the technologies used across its websites, applications and digital payment infrastructure.",
            "This Cookie Policy explains how ImaraPay uses cookies and similar technologies, the purposes for which these technologies may be used, the information they may collect and how users can manage their preferences.",
            "This Policy should be read together with the ImaraPay Privacy Policy and Terms of Service.",
          ],
        },
        {
          id: "purpose",
          title: "2. Purpose",
          paragraphs: ["The purpose of this Cookie Policy is to:"],
          items: [
            "Explain how cookies and similar technologies operate.",
            "Identify the categories of cookies used by ImaraPay.",
            "Explain the purposes of cookie-based information processing.",
            "Provide users with appropriate control over cookie preferences.",
            "Protect user privacy and personal information.",
            "Support compliance with applicable privacy and data protection requirements.",
            "Establish transparent practices concerning third-party tracking technologies.",
          ],
        },
        {
          id: "scope",
          title: "3. Scope",
          paragraphs: ["This Cookie Policy applies to cookies and similar technologies used across ImaraPay's digital services, including:"],
          items: [
            "Official website.",
            "Merchant dashboard.",
            "Payment gateway.",
            "Online checkout pages.",
            "Payment links.",
            "Digital invoicing platform.",
            "Crowdfunding and donation platform.",
            "Developer portal.",
            "Account registration and authentication pages.",
            "Customer support platforms.",
            "Other web-based services operated by ImaraPay.",
          ],
          after: ["Certain services described in this Policy may become available only after applicable regulatory approvals and commercial launch."],
        },
        {
          id: "definitions",
          title: "4. Definitions",
          paragraphs: ["For the purposes of this Policy:"],
          items: [
            "Cookie: A small text file stored on a user's device by a website or online service.",
            "Session Cookie: A temporary cookie that generally expires when a browser session ends.",
            "Persistent Cookie: A cookie that remains on a device until its expiration date or manual deletion.",
            "First-Party Cookie: A cookie set by the website or domain being accessed.",
            "Third-Party Cookie: A cookie set by a domain other than the website being accessed.",
            "Tracking Technology: A technology used to collect information concerning user interactions, devices or online activities.",
            "Cookie Consent: A freely given, informed, specific and unambiguous indication of a user's agreement to applicable cookie usage.",
            "Consent Management Platform: A system used to collect, record and manage user cookie preferences.",
            "Personal Information: Information relating to an identified or identifiable individual.",
          ],
        },
        {
          id: "what",
          title: "5. What are cookies?",
          paragraphs: [
            "Cookies are small data files placed on computers, smartphones, tablets and other devices when users access websites or online applications.",
            "Cookies allow websites to recognize browsers, maintain sessions, remember preferences and support security and functionality.",
            "Some cookies are necessary for websites and applications to operate correctly, while others support analytics, personalization and marketing activities.",
            "Cookies may contain identifiers or other information that can be associated with an individual, device or online account.",
          ],
        },
        {
          id: "why",
          title: "6. Why ImaraPay uses cookies",
          paragraphs: ["ImaraPay may use cookies and similar technologies for the following purposes:"],
          items: [
            "Maintaining secure user sessions.",
            "Authenticating users.",
            "Supporting account registration and login.",
            "Protecting payment transactions.",
            "Preventing fraudulent activities.",
            "Maintaining website functionality.",
            "Remembering user preferences.",
            "Supporting merchant dashboard functionality.",
            "Improving website performance.",
            "Analyzing website usage.",
            "Identifying technical problems.",
            "Managing cookie consent preferences.",
            "Supporting marketing activities where authorized.",
          ],
          after: ["Cookie usage will be limited to appropriate and documented purposes."],
        },
        {
          id: "categories",
          title: "7. Categories of cookies",
          paragraphs: ["ImaraPay may use the following categories of cookies, depending on the services available and technologies implemented."],
          subsections: [
            {
              title: "7.1 Strictly necessary cookies",
              paragraphs: [
                "Strictly necessary cookies support the essential operation, security and functionality of ImaraPay's digital services.",
                "These cookies may be used for:",
              ],
              items: [
                "User authentication.",
                "Account login and logout.",
                "Session management.",
                "Payment checkout functionality.",
                "Security verification.",
                "Cross-site request forgery protection.",
                "Load balancing.",
                "Fraud prevention where strictly necessary.",
                "Recording cookie consent preferences.",
                "Maintaining essential website functionality.",
              ],
              after: [
                "Where these cookies are strictly necessary to provide a requested service, they may be used without consent where permitted by applicable law.",
                "Users may block these cookies through their browser settings; however, certain services may become unavailable or function incorrectly.",
              ],
            },
            {
              title: "7.2 Functional cookies",
              paragraphs: ["Functional cookies support additional website features and improve the user experience.", "These cookies may be used for:"],
              items: [
                "Remembering language preferences.",
                "Remembering display preferences.",
                "Saving accessibility settings.",
                "Remembering regional preferences.",
                "Supporting personalized website functionality.",
                "Maintaining non-essential interface preferences.",
              ],
              after: ["Functional cookies that are not strictly necessary will be subject to user consent where required by applicable law."],
            },
            {
              title: "7.3 Analytics and performance cookies",
              paragraphs: [
                "Analytics cookies help ImaraPay understand how users interact with its websites and digital services.",
                "These cookies may support:",
              ],
              items: [
                "Website traffic analysis.",
                "Page performance monitoring.",
                "Visitor statistics.",
                "Navigation analysis.",
                "Technical error identification.",
                "User experience improvement.",
                "Service performance measurement.",
                "Feature usage analysis.",
              ],
              after: [
                "Where reasonably possible, ImaraPay will use aggregated, anonymized or privacy-preserving analytical information.",
                "Non-essential analytics cookies will not be activated before obtaining valid consent where required by applicable law.",
              ],
            },
            {
              title: "7.4 Marketing and advertising cookies",
              paragraphs: [
                "Where implemented, marketing cookies may be used to support promotional activities and measure the effectiveness of marketing campaigns.",
                "These cookies may support:",
              ],
              items: [
                "Advertising campaign measurement.",
                "Marketing performance analysis.",
                "Promotional content personalization.",
                "Conversion tracking.",
                "Advertising attribution.",
                "Relevant product recommendations.",
              ],
              after: [
                "Marketing cookies will be subject to appropriate consent requirements.",
                "ImaraPay will not use sensitive payment information, identity verification documents or confidential financial information for targeted advertising.",
              ],
            },
            {
              title: "7.5 Security and fraud prevention technologies",
              paragraphs: [
                "ImaraPay may use cookies and related technologies to protect users, accounts and financial transactions.",
                "These technologies may support:",
              ],
              items: [
                "Suspicious login detection.",
                "Session integrity verification.",
                "Unauthorized access prevention.",
                "Automated abuse detection.",
                "Device recognition.",
                "Transaction risk assessment.",
                "Prevention of malicious automated activity.",
              ],
              after: [
                "Security-related technologies will be assessed individually to determine whether they are strictly necessary or require consent.",
                "Security and fraud prevention purposes will not automatically exempt all tracking technologies from applicable privacy requirements.",
              ],
            },
          ],
        },
        {
          id: "summary",
          title: "8. Cookie category summary",
          items: [
            "Strictly Necessary: Essential functionality and authentication. Consent generally exempt where legally permitted.",
            "Functional: Preferences and additional functionality. Consent where required.",
            "Analytics: Website usage and performance analysis. Consent where required.",
            "Marketing: Advertising and campaign measurement. Consent where required.",
            "Security: Platform protection and fraud prevention. Consent depends on necessity and applicable law.",
          ],
          after: ["The actual classification of each cookie will depend on its specific purpose, functionality and applicable legal requirements."],
        },
        {
          id: "first-third-party",
          title: "9. First-party and third-party cookies",
          subsections: [
            {
              title: "9.1 First-party cookies",
              paragraphs: ["First-party cookies are set directly by ImaraPay's websites or authorized domains.", "They may support:"],
              items: [
                "Account authentication.",
                "Session management.",
                "Website functionality.",
                "Security controls.",
                "User preferences.",
                "Consent management.",
              ],
            },
            {
              title: "9.2 Third-party cookies",
              paragraphs: [
                "Third-party cookies may be set by authorized external service providers whose technologies are integrated into ImaraPay's digital services.",
                "These providers may include:",
              ],
              items: [
                "Payment processors.",
                "Financial institutions.",
                "Identity verification providers.",
                "Cloud infrastructure providers.",
                "Website analytics providers.",
                "Cybersecurity providers.",
                "Customer support platforms.",
                "Marketing technology providers.",
              ],
              after: [
                "Third-party cookies will be assessed according to their purposes, data processing practices and applicable consent requirements.",
                "Where third parties act as independent data controllers, their own privacy and cookie policies may also apply.",
                "ImaraPay will maintain appropriate oversight of third parties processing personal information on its behalf.",
              ],
            },
          ],
        },
        {
          id: "similar",
          title: "10. Similar tracking technologies",
          paragraphs: ["In addition to traditional cookies, ImaraPay may use other technologies that store or access information on user devices."],
          subsections: [
            {
              title: "10.1 Local storage",
              paragraphs: ["Browser-based storage that may retain information necessary for application functionality and user preferences."],
            },
            { title: "10.2 Session storage", paragraphs: ["Temporary browser storage used to maintain information during a particular browser session."] },
            {
              title: "10.3 Web beacons and tracking pixels",
              paragraphs: ["Small electronic elements that may be used to measure website interactions or communication effectiveness."],
            },
            {
              title: "10.4 Device identifiers",
              paragraphs: ["Identifiers associated with browsers or devices that may support authentication, security and fraud prevention."],
            },
            {
              title: "10.5 Device fingerprinting",
              paragraphs: [
                "Where justified and legally permitted, technical device characteristics may be evaluated for security and fraud prevention purposes.",
                "Such processing must be proportionate, documented and subject to applicable privacy and consent requirements.",
              ],
            },
            {
              title: "10.6 Software development kits",
              paragraphs: ["Software components that may support application functionality, performance monitoring or authorized analytics."],
            },
          ],
          after: ["Similar technologies will be subject to the same applicable privacy and consent principles as cookies."],
        },
        {
          id: "information",
          title: "11. Information collected through cookies",
          paragraphs: ["Depending on the technology and its purpose, information collected may include:"],
          items: [
            "Internet Protocol address.",
            "Browser type and version.",
            "Device type.",
            "Operating system.",
            "Session identifiers.",
            "Website pages visited.",
            "Navigation patterns.",
            "Date and time of access.",
            "Language preferences.",
            "Regional preferences.",
            "Referral information.",
            "Website performance information.",
            "Authentication status.",
            "Security event information.",
            "Cookie consent preferences.",
          ],
          after: ["Where cookie identifiers or related information constitute personal information, such information will be processed in accordance with the ImaraPay Privacy Policy."],
        },
        {
          id: "financial",
          title: "12. Payment and financial information protection",
          paragraphs: [
            "As a financial technology platform, ImaraPay recognizes the importance of protecting sensitive financial information.",
            "Cookies and similar technologies must not be used to store:",
          ],
          items: [
            "Account passwords.",
            "Payment card PINs.",
            "Card verification codes.",
            "Full payment card numbers.",
            "Online banking credentials.",
            "Mobile money PINs.",
            "Government-issued identity documents.",
            "Confidential financial records.",
            "Private API keys.",
            "Other sensitive authentication information.",
          ],
          after: [
            "Session identifiers and authentication tokens must be protected through appropriate security controls.",
            "Payment pages, merchant dashboards and account management interfaces will be subject to enhanced privacy and security requirements.",
            "Non-essential tracking technologies must not expose confidential transaction or account information to unauthorized third parties.",
          ],
        },
        {
          id: "consent-management",
          title: "13. Cookie consent management",
          paragraphs: [
            "ImaraPay will establish appropriate cookie consent management mechanisms for its digital services.",
            "Where consent is required, users will be provided with clear information concerning:",
          ],
          items: [
            "The categories of cookies used.",
            "The purposes of each category.",
            "Relevant third-party providers.",
            "Applicable cookie retention periods.",
            "How consent can be granted.",
            "How consent can be refused.",
            "How consent can be withdrawn.",
          ],
          after: [
            "Consent mechanisms must not use misleading interfaces, preselected consent options or unnecessary barriers to rejecting non-essential cookies.",
            "Rejecting non-essential cookies should be as straightforward as accepting them.",
          ],
        },
        {
          id: "consent-options",
          title: "14. Cookie consent options",
          paragraphs: ["Where a cookie consent interface is implemented, users should be provided with the following options."],
          items: [
            "Accept All: Allows the activation of all available cookie categories for which consent is requested.",
            "Reject Non-Essential Cookies: Prevents the activation of cookies that are not necessary for essential website or service functionality.",
            "Manage Preferences: Allows users to select individual cookie categories according to their preferences.",
            "Strictly Necessary Cookies: Remain enabled where necessary to provide requested services and where permitted by applicable law.",
          ],
          after: [
            "Non-essential cookies must remain disabled until valid consent has been obtained where required.",
            "Users must not be denied access to essential services solely because they refuse unnecessary marketing or analytics cookies.",
          ],
        },
        {
          id: "recording-consent",
          title: "15. Recording cookie consent",
          paragraphs: [
            "Where consent is required, ImaraPay will maintain appropriate records demonstrating that valid consent was obtained.",
            "Consent records may include:",
          ],
          items: [
            "Consent identifier.",
            "Date and time of consent.",
            "Selected cookie categories.",
            "Applicable Cookie Policy version.",
            "Consent interface version.",
            "Subsequent preference changes.",
            "Withdrawal of consent.",
          ],
          after: [
            "Consent records will be limited to information necessary to demonstrate compliance and maintain user preferences.",
            "Consent records must not be used for unrelated marketing or profiling purposes without an appropriate lawful basis.",
          ],
        },
        {
          id: "withdrawal",
          title: "16. Withdrawal and modification of consent",
          paragraphs: [
            "Users may withdraw or modify their cookie consent preferences at any time.",
            "Where available, users may manage their preferences through the Cookie Settings link or equivalent consent management interface.",
            "Withdrawal of consent must be as straightforward as granting consent.",
            "Following withdrawal:",
          ],
          items: [
            "Non-essential technologies covered by the withdrawal will no longer be activated.",
            "Existing non-essential cookies will be removed or disabled where technically possible.",
            "Relevant third-party consent settings will be updated where supported.",
            "Updated preferences will be recorded.",
          ],
          after: [
            "Withdrawal of consent does not affect the lawfulness of processing conducted before withdrawal.",
            "Users may also delete previously stored cookies through their browser settings.",
          ],
        },
        {
          id: "duration",
          title: "17. Cookie duration and retention",
          paragraphs: ["Cookies may remain on a user's device for different periods depending on their functionality."],
          subsections: [
            {
              title: "17.1 Session cookies",
              paragraphs: [
                "Session cookies generally remain active during a browser session and expire when the session ends, subject to browser behavior.",
                "These cookies may support:",
              ],
              items: ["Authentication.", "Secure payment sessions.", "Temporary navigation information.", "Essential application functionality."],
            },
            {
              title: "17.2 Persistent cookies",
              paragraphs: ["Persistent cookies remain on a user's device for a defined period or until manually deleted.", "These cookies may support:"],
              items: [
                "User preferences.",
                "Consent management.",
                "Security-related device recognition.",
                "Authorized analytics.",
                "Authorized marketing activities.",
              ],
            },
            {
              title: "17.3 Retention principles",
              paragraphs: ["ImaraPay will establish cookie retention periods based on:"],
              items: [
                "The purpose of the cookie.",
                "Technical necessity.",
                "Security requirements.",
                "User privacy considerations.",
                "Applicable legal requirements.",
                "Industry practices.",
                "Relevant service provider configurations.",
              ],
              after: [
                "Cookies must not be retained longer than reasonably necessary for their documented purposes.",
                "Cookie expiration periods and the retention of information collected through cookies will be assessed separately.",
              ],
            },
          ],
        },
      ]}
    />
  );
}
