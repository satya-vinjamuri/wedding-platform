"use client";

import React from "react";
import { Check } from "lucide-react";
import SiteHeader from "@/components/marketing/SiteHeader";
import { Section, SectionHeading } from "@/components/marketing/ui";

export default function PricingPage() {
    const tiers = [
        {
            name: "Basic",
            price: "$20/month",
            downPayment: "$75 one-time",
            features: [
                "1 App Revision",
                "ZIP Download Only",
                "No Website",
                "Support within 48 hours",
                "Shutdown 30 days after wedding"
            ],
            website: "Optional (+$7/month)",
            subdomain: "Not included"
        },
        {
            name: "Standard",
            price: "$25/month",
            downPayment: "$125 one-time",
            features: [
                "2 App/Site Revisions",
                "ZIP + Test Build",
                "Website Included",
                "Support within 24 hours",
                "Shutdown 60 days after wedding"
            ],
            website: "Included",
            subdomain: "Custom subdomain (e.g. couple.weddingapps.com)"
        },
        {
            name: "Premium",
            price: "$35/month",
            downPayment: "$250+ one-time",
            features: [
                "Unlimited Revisions",
                "App Store Deployment",
                "Custom Domain or Subdomain",
                "Support within 12 hours",
                "Shutdown 90+ days after wedding"
            ],
            website: "Included",
            subdomain: "Custom subdomain or domain"
        }
    ];

    return (
        <div className="font-sans">
            <SiteHeader />
            <Section>
                <SectionHeading eyebrow="Pricing" title="Plans" />
                <div className="mt-12 grid gap-5 md:grid-cols-3">
                    {tiers.map((tier, i) => (
                        <div
                            key={tier.name}
                            className={`rounded-2xl border bg-card p-7 shadow-card ${i === 1 ? "ring-2 ring-brand" : ""}`}
                        >
                            <h3 className="font-serif text-2xl">{tier.name}</h3>
                            <p className="mt-3 text-3xl font-medium">{tier.price}</p>
                            <p className="mt-1 text-sm text-muted-foreground">plus {tier.downPayment}</p>
                            <ul className="mt-6 space-y-2.5 text-sm">
                                {tier.features.map((feature) => (
                                    <li key={feature} className="flex gap-2">
                                        <Check size={15} className="mt-0.5 shrink-0 text-success" /> {feature}
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-6 space-y-1 border-t pt-4 text-sm text-muted-foreground">
                                <p>Website: <span className="text-foreground">{tier.website}</span></p>
                                <p>Address: <span className="text-foreground">{tier.subdomain}</span></p>
                            </div>
                        </div>
                    ))}
                </div>
            </Section>
        </div>
    );
}
