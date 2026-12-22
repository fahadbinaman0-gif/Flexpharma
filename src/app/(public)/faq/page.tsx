import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "FAQ — Pharmacy Management Software",
  description:
    "Flexpharma FAQ: 14-day free trial, bKash/Nagad payment, data safety, Bangla & English, and how pharmacy management software works in Bangladesh.",
  path: "/faq",
});

const FAQS = [
  {
    q: "What is Flexpharma?",
    a: "Flexpharma (also written Flex Pharma or FlexPharma BD) is pharmacy management software for Bangladesh: strip and piece POS sales, batch stock and expiry alerts, customer dues, WhatsApp invoices and reports, in Bangla and English.",
  },
  {
    q: "How does the 14-day free trial work?",
    a: "When you create your pharmacy, a 14-day Starter trial starts automatically. No payment is needed to start, and the trial includes the full app.",
  },
  {
    q: "How do I pay for a plan?",
    a: "From Settings, send your payment by bKash or Nagad and submit the transaction ID. Our team verifies it manually and your plan then runs for 30 days. There is no interest, no late fee and no hidden charge.",
  },
  {
    q: "What happens when my trial or plan ends?",
    a: "Your plan dates are shown in Settings. After the end date you get 7 more days to renew — the app keeps working and shows a warning. After those 7 days the app locks until you renew. Your data stays safe and nothing is deleted. Renew before the end date to avoid any interruption.",
  },
  {
    q: "Is my pharmacy's data separate from other pharmacies?",
    a: "Yes. Every pharmacy's data is kept separate, and a user can only see the pharmacy they belong to. Owners, managers and staff each see only what their role allows.",
  },
  {
    q: "Which languages does the app support?",
    a: "Bangla and English, switchable from the top bar. Medicine names are never translated automatically.",
  },
  {
    q: "Where does the medicine data come from?",
    a: "From you. Each pharmacy enters its own medicines, batches, prices and suppliers. Flexpharma never invents medicine names, manufacturers, registration numbers or prices.",
  },
  {
    q: "Is Flexpharma approved by DGDA?",
    a: "No. Flexpharma is a business management tool for running a pharmacy — it is not a medical system and does not claim DGDA approval or certification, or any Shariah certification.",
  },
  {
    q: "Can I stop using it?",
    a: "Yes. You simply stop renewing — your plan ends on its end date. There is no cancellation fee.",
  },
];

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQS.map((item) => ({
              "@type": "Question",
              name: item.q,
              acceptedAnswer: { "@type": "Answer", text: item.a },
            })),
          }).replace(/</g, "\\u003c"),
        }}
      />
      <h1 className="text-3xl font-bold tracking-tight">
        Frequently asked questions
      </h1>
      <p className="mt-3 text-muted-foreground">
        Short answers about the trial, payment, your data and what the app
        does not do.
      </p>
      <div className="mt-8 space-y-6">
        {FAQS.map((item) => (
          <section key={item.q}>
            <h2 className="text-lg font-medium">{item.q}</h2>
            <p className="mt-1 text-muted-foreground">{item.a}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
