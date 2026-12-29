"use client";

// Frame for the signed-in pages outside the dashboard steps (Account, Help):
// the same light look, with a way back to the dashboard.

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Wordmark } from "@/components/marketing/SiteHeader";

export default function AccountShell({ children }: { children: React.ReactNode }) {
    return (
        <div data-dashboard className="min-h-screen bg-background">
            <header className="border-b bg-card/80 backdrop-blur">
                <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
                    <Link href="/" aria-label="WedDesigner home">
                        <Wordmark />
                    </Link>
                    <Link href="/app-info" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground">
                        <ArrowLeft size={16} /> Back to my wedding
                    </Link>
                </div>
            </header>
            <main className="mx-auto max-w-3xl px-5 py-10">{children}</main>
        </div>
    );
}
