"use client";

import React, { useState } from "react";
import { ExternalLink, Gift, Plus, Trash2 } from "lucide-react";
import { FormState } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Field, IconButton, PageHeader, StepNav, TextInput } from "@/components/dashboard/ui";

interface RegistryProps {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
}

const POPULAR = ["Amazon", "Target", "Crate & Barrel", "Williams Sonoma", "Honeyfund", "Cash fund"];

const withScheme = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
const isUrl = (url: string) => {
    try {
        return !!new URL(withScheme(url)).hostname.includes(".");
    } catch {
        return false;
    }
};
const host = (url: string) => {
    try {
        return new URL(withScheme(url)).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
};

export default function Registry({ form, setForm, goNext, goBack }: RegistryProps) {
    const [label, setLabel] = useState("");
    const [url, setUrl] = useState("");
    const [error, setError] = useState("");
    const registries = form.registries || [];

    const add = (e: React.FormEvent) => {
        e.preventDefault();
        if (!label.trim()) return setError("Add a name, like Amazon or Honeymoon fund.");
        if (!isUrl(url.trim())) return setError("That link doesn't look right. Paste the full address of your registry.");
        setForm((prev) => ({ ...prev, registries: [...(prev.registries || []), { label: label.trim(), url: withScheme(url.trim()) }] }));
        setLabel("");
        setUrl("");
        setError("");
    };

    return (
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="Registry"
                description="Link the places you're registered. Guests go straight to them from your site and the app."
            />

            <div className="space-y-6">
                <Card title="Add a registry">
                    <form onSubmit={add} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                            <Field label="Name" htmlFor="reg-label">
                                <TextInput id="reg-label" value={label} placeholder="e.g. Crate & Barrel" onChange={(e) => setLabel(e.target.value)} />
                            </Field>
                            <Field label="Link" htmlFor="reg-url">
                                <TextInput
                                    id="reg-url"
                                    value={url}
                                    inputMode="url"
                                    placeholder="https://www.crateandbarrel.com/gift-registry/…"
                                    onChange={(e) => setUrl(e.target.value)}
                                />
                            </Field>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="mr-1 text-sm text-muted-foreground">Popular:</span>
                            {POPULAR.map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => setLabel(p)}
                                    className="rounded-full border bg-card px-3 py-1 text-sm shadow-xs transition hover:border-brand/50 hover:text-brand"
                                >
                                    {p}
                                </button>
                            ))}
                        </div>
                        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                        <Button type="submit">
                            <Plus /> Add registry
                        </Button>
                    </form>
                </Card>

                <Card title="Your registries" padded={registries.length === 0}>
                    {registries.length === 0 ? (
                        <EmptyState icon={<Gift size={20} />} title="No registries yet" description="Add one above. You can add as many as you like." />
                    ) : (
                        <ul className="divide-y">
                            {registries.map((entry, index) => (
                                <li key={index} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                                        <Gift size={18} />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-medium text-foreground">{entry.label}</p>
                                        <a
                                            href={entry.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex max-w-full items-center gap-1 truncate text-sm text-muted-foreground hover:text-brand"
                                        >
                                            {host(entry.url)} <ExternalLink size={12} />
                                        </a>
                                    </div>
                                    <IconButton
                                        label={`Remove ${entry.label}`}
                                        tone="danger"
                                        onClick={() => setForm((prev) => ({ ...prev, registries: registries.filter((_, i) => i !== index) }))}
                                    >
                                        <Trash2 size={15} />
                                    </IconButton>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            </div>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
}
