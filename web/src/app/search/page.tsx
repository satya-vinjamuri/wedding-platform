"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import SiteHeader from "@/components/marketing/SiteHeader";
import { Section, SectionHeading } from "@/components/marketing/ui";
import { Card, Field, Select, TextInput } from "@/components/dashboard/ui";
import { generateSlug } from "@/lib/generateSlug";
import { resolveCode } from "@/lib/weddingCode";

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1).padStart(2, "0"),
    label: new Date(2000, i).toLocaleString("en-US", { month: "long" }),
}));
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => String(THIS_YEAR - 1 + i));

export default function FindACouplePage() {
    const router = useRouter();
    const [code, setCode] = useState("");
    const [codeMessage, setCodeMessage] = useState("");
    const [opening, setOpening] = useState(false);
    const [names, setNames] = useState({ brideName: "", groomName: "", month: "", year: "" });

    // The backend reads the code with the same rules as the app
    // (backend/lib/codes.js), so any code the couple chose works here too.
    const openCode = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!code.trim() || opening) return;
        setOpening(true);
        setCodeMessage("");
        try {
            const match = await resolveCode(code);
            if (match?.kind === "wedding") return router.push(`/site/${encodeURIComponent(match.code)}`);
            setCodeMessage(match?.kind === "invite"
                ? "That's an invitation code. Enter it in the WedDesigner app under Join a wedding."
                : "No wedding found for that code. Check it with the couple.");
        } catch {
            // Couldn't check it: open the site page, which looks it up itself.
            router.push(`/site/${encodeURIComponent(code.trim())}`);
        } finally {
            setOpening(false);
        }
    };

    // Older weddings got a code built from both full names and the month.
    const searchNames = (e: React.FormEvent) => {
        e.preventDefault();
        const { brideName, groomName, month, year } = names;
        if (!brideName || !groomName || !month || !year) return;
        router.push(`/site/${generateSlug(brideName, groomName, `${year}-${month}`)}`);
    };

    return (
        <div className="font-sans">
            <SiteHeader />
            <Section>
                <SectionHeading
                    eyebrow="Find a couple"
                    title="Open a couple's wedding"
                    description="Use the wedding code from the invitation. It's the same code that opens the guest app."
                />

                <div className="mx-auto mt-12 max-w-xl space-y-6">
                    <Card>
                        <form onSubmit={openCode} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                            <Field label="Wedding code" htmlFor="code" className="flex-1">
                                <div className="relative">
                                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                    <TextInput
                                        id="code"
                                        value={code}
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        placeholder="e.g. priya-and-arjun"
                                        className="h-11 pl-9 text-base"
                                        onChange={(e) => { setCode(e.target.value); setCodeMessage(""); }}
                                    />
                                </div>
                            </Field>
                            <Button type="submit" size="lg" disabled={!code.trim() || opening}>
                                Open <ArrowRight />
                            </Button>
                        </form>
                        {codeMessage && <p role="alert" className="mt-3 text-sm text-destructive">{codeMessage}</p>}
                    </Card>

                    <details className="group rounded-2xl border bg-card shadow-card">
                        <summary className="cursor-pointer list-none px-6 py-4 text-sm font-medium marker:hidden">
                            Don&apos;t have the code? Search by names
                            <span className="float-right text-muted-foreground transition group-open:rotate-45">+</span>
                        </summary>
                        <form onSubmit={searchNames} className="space-y-4 border-t px-6 py-5">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Bride's full name" htmlFor="bride">
                                    <TextInput id="bride" value={names.brideName} onChange={(e) => setNames({ ...names, brideName: e.target.value })} required />
                                </Field>
                                <Field label="Groom's full name" htmlFor="groom">
                                    <TextInput id="groom" value={names.groomName} onChange={(e) => setNames({ ...names, groomName: e.target.value })} required />
                                </Field>
                                <Field label="Month" htmlFor="month">
                                    <Select id="month" value={names.month} onChange={(e) => setNames({ ...names, month: e.target.value })} required>
                                        <option value="">Month</option>
                                        {MONTHS.map((m) => (
                                            <option key={m.value} value={m.value}>
                                                {m.label}
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                                <Field label="Year" htmlFor="year">
                                    <Select id="year" value={names.year} onChange={(e) => setNames({ ...names, year: e.target.value })} required>
                                        <option value="">Year</option>
                                        {YEARS.map((y) => (
                                            <option key={y} value={y}>
                                                {y}
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                            </div>
                            <p className="text-xs text-muted-foreground">This only finds couples whose code was made from their names. If it doesn&apos;t work, ask the couple for their code.</p>
                            <Button type="submit" variant="outline">
                                Search
                            </Button>
                        </form>
                    </details>
                </div>
            </Section>
        </div>
    );
}
