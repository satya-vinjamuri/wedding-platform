"use client";

import React, { useState } from "react";
import { Check, Link2, Loader2, Sparkles } from "lucide-react";
import { FormState } from "@/types/FormState";
import { requiredScreens, screenToggles } from "@/types/ScreenTypes";
import { Card, Field, PageHeader, StepNav, TextInput, Toggle } from "@/components/dashboard/ui";
import { PlaceInput } from "@/components/dashboard/PlaceInput";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { suggestWeddingCode } from "@/lib/weddingCode";
import { currentWeddingId } from "@/lib/currentWedding";

type Props = {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
    /** Who can edit this wedding (CreatorsCard), shown after the names. */
    creators?: React.ReactNode;
};

const SITE_HOST = "weddesigner.io";

export default function GettingStarted({ form, setForm, goNext, creators }: Props) {
    const set = <K extends keyof FormState>(field: K, value: FormState[K]) =>
        setForm((prev) => ({ ...prev, [field]: value }));

    const { user } = useAuth();
    const code = (form.websiteSlug || "").trim();
    const [suggesting, setSuggesting] = useState(false);
    const [suggested, setSuggested] = useState<string | null>(null);

    // Each press offers the next available idea, so couples can browse.
    const suggest = async () => {
        setSuggesting(true);
        try {
            const next = await suggestWeddingCode(form, code, currentWeddingId() ?? user?.uid);
            set("websiteSlug", next);
            setSuggested(next);
        } catch (err) {
            console.error("Couldn't suggest a wedding code:", err);
        } finally {
            setSuggesting(false);
        }
    };

    return (
        <div>
            <PageHeader
                eyebrow="Getting started"
                title="Tell us about your wedding"
                description="The basics guests see first. You can change any of this later, even after you publish."
            />

            <div className="space-y-6">
                <Card title="The two of you">
                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="Bride's name" htmlFor="bride-name">
                            <TextInput
                                id="bride-name"
                                value={form.brideName}
                                placeholder="e.g. Priya Sharma"
                                autoComplete="off"
                                onChange={(e) => set("brideName", e.target.value)}
                            />
                        </Field>
                        <Field label="Groom's name" htmlFor="groom-name">
                            <TextInput
                                id="groom-name"
                                value={form.groomName}
                                placeholder="e.g. Arjun Patel"
                                autoComplete="off"
                                onChange={(e) => set("groomName", e.target.value)}
                            />
                        </Field>
                    </div>
                </Card>

                {creators}

                <Card title="The big day" description="Shown on your home page and used for the countdown.">
                    <div className="grid gap-5 sm:grid-cols-[minmax(0,220px)_1fr]">
                        <Field label="Wedding date" htmlFor="wedding-date">
                            <TextInput
                                id="wedding-date"
                                type="date"
                                value={form.weddingDate}
                                onChange={(e) => set("weddingDate", e.target.value)}
                            />
                        </Field>
                        <Field label="Where" htmlFor="wedding-location" hint="City or venue. Add each event's exact place on Schedule.">
                            <PlaceInput
                                id="wedding-location"
                                value={form.weddingLocation}
                                place={form.weddingLocationPlace}
                                placeholder="e.g. Napa, California"
                                onChange={(weddingLocation, weddingLocationPlace) =>
                                    setForm((prev) => ({ ...prev, weddingLocation, weddingLocationPlace }))
                                }
                            />
                        </Field>
                    </div>
                </Card>

                <Card
                    title="Your wedding code"
                    description="Guests use this code to open your wedding in the app, and it's the address of your website."
                >
                    <Field
                        label="Wedding code"
                        htmlFor="wedding-code"
                        hint={
                            suggested && suggested === code ? (
                                <span className="inline-flex items-center gap-1 text-success">
                                    <Check size={12} /> Available. Press Suggest again for another idea.
                                </span>
                            ) : (
                                "Letters, numbers and dashes. Keep it short and easy to type."
                            )
                        }
                    >
                        <div className="flex gap-2">
                            <TextInput
                                id="wedding-code"
                                value={form.websiteSlug}
                                placeholder="priya-and-arjun"
                                autoCapitalize="none"
                                spellCheck={false}
                                onChange={(e) => set("websiteSlug", e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""))}
                            />
                            <Button type="button" variant="outline" className="h-10 shrink-0" onClick={suggest} disabled={suggesting}>
                                {suggesting ? <Loader2 className="animate-spin" /> : <Sparkles />}
                                {code ? "Suggest another" : "Suggest a code"}
                            </Button>
                        </div>
                    </Field>
                    <div className="mt-4 flex items-center gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm">
                        <Link2 size={15} className="shrink-0 text-muted-foreground" />
                        <span className="truncate text-muted-foreground">
                            {SITE_HOST}/site/<span className={cn("font-medium", code ? "text-foreground" : "italic")}>{code || "your-code"}</span>
                        </span>
                    </div>
                </Card>

                <Card title="What's on your site" description="Every site comes with the essentials. Add the extras that fit your wedding.">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Always included</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {requiredScreens.map(({ label, field, description }) => (
                            <div key={field} className="flex gap-3 rounded-xl bg-muted/60 p-4">
                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                                    <Check size={12} strokeWidth={3} />
                                </span>
                                <div>
                                    <p className="text-sm font-medium text-foreground">{label}</p>
                                    <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    <p className="mb-3 mt-7 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Extras</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {screenToggles.map(({ label, field, description }) => {
                            const on = !!form[field];
                            return (
                                <label
                                    key={field}
                                    className={cn(
                                        "flex cursor-pointer gap-3 rounded-xl border p-4 transition",
                                        on ? "border-brand/40 bg-brand-soft/60" : "bg-card hover:border-foreground/20"
                                    )}
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-foreground">{label}</p>
                                        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
                                    </div>
                                    <Toggle checked={on} onCheckedChange={(v) => set(field, v as never)} label={label} />
                                </label>
                            );
                        })}
                    </div>
                </Card>
            </div>

            <StepNav onNext={goNext} />
        </div>
    );
}
