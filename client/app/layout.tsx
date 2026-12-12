import type { Metadata } from "next";
import { JetBrains_Mono, Poppins } from "next/font/google";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "ImaraPay — Payments built for East Africa",
    template: "%s · ImaraPay",
  },
  description:
    "ImaraPay is the secure, scalable payment gateway connecting East African businesses to mobile money, cards, and global payment rails through one developer-friendly API.",
  keywords: [
    "payment gateway East Africa",
    "mobile money API",
    "M-Pesa integration",
    "Kenya payments",
    "Uganda payments",
    "Tanzania payments",
    "Somalia payments",
    "fintech East Africa",
    "cross-border payments",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${poppins.variable} ${jetbrains.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-white text-ink-900">
        <Header />
        <main className="flex flex-1 flex-col">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
