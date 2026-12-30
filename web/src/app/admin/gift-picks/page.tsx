/* eslint-disable @next/next/no-img-element -- product pictures come from any store's own site */
"use client";

// WedDesigner picks: the products couples see under Gift suggestions. Only
// admin accounts can change them (the backend checks the signed-in email).

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Gift, Loader2, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { authedFetch } from "@/lib/authedFetch";
import { formatPrice } from "@/lib/registry";
import { Button } from "@/components/ui/button";
import { Card, Field, IconButton, PageHeader, Select, TextInput } from "@/components/dashboard/ui";

type Pick = { id: string; title: string; imageUrl: string; price: number | null; store: string; url: string; category: string; checkedAt: string };

export default function GiftPicksPage() {
    const { user, loading } = useAuth();
    const [picks, setPicks] = useState<Pick[]>([]);
    const [categories, setCategories] = useState<string[]>([]);
    const [url, setUrl] = useState("");
    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        const res = await authedFetch("/api/registry/admin/picks");
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return setError(data.error || "Couldn't load the picks.");
        setPicks(data.picks || []);
        setCategories(data.categories || []);
        setCategory((c) => c || data.categories?.[0] || "");
    }, []);
    useEffect(() => {
        if (user) load();
    }, [user, load]);

    const add = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
            const res = await authedFetch("/api/registry/admin/picks", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url, category, title }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return setError(data.error || "Couldn't add it.");
            setUrl("");
            setTitle("");
            load();
        } finally {
            setBusy(false);
        }
    };

    const remove = async (p: Pick) => {
        if (!window.confirm(`Remove "${p.title}" from the picks?`)) return;
        await authedFetch(`/api/registry/admin/picks/${encodeURIComponent(p.id)}`, { method: "DELETE" });
        load();
    };

    if (loading) return null;
    if (!user) {
        return (
            <main className="mx-auto max-w-3xl px-6 py-16">
                <p>
                    <Link href="/log-in" className="text-brand underline">
                        Log in
                    </Link>{" "}
                    with an admin account to manage gift picks.
                </p>
            </main>
        );
    }

    return (
        <main className="mx-auto max-w-4xl px-6 py-12">
            <PageHeader eyebrow="Admin" title="Gift picks" description="Products couples see under Gift suggestions, next to Amazon results. Prices are re-read from the store once a day." />
            <div className="space-y-6">
                <Card title="Add a product">
                    <form onSubmit={add} className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
                        <Field label="Product link" htmlFor="pick-url">
                            <TextInput id="pick-url" value={url} inputMode="url" placeholder="https://…" onChange={(e) => setUrl(e.target.value)} />
                        </Field>
                        <Field label="Category" htmlFor="pick-cat">
                            <Select id="pick-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                                {categories.map((c) => (
                                    <option key={c}>{c}</option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="Name" htmlFor="pick-title" optional hint="Leave empty to use the store's name for it.">
                            <TextInput id="pick-title" value={title} onChange={(e) => setTitle(e.target.value)} />
                        </Field>
                        <div className="flex items-end">
                            <Button type="submit" disabled={busy || !url.trim()}>
                                {busy ? <Loader2 className="animate-spin" /> : <Plus />} Add pick
                            </Button>
                        </div>
                    </form>
                    {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
                </Card>
                <Card title={`Picks (${picks.length})`} padded={picks.length === 0}>
                    {picks.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No picks yet.</p>
                    ) : (
                        <ul className="divide-y">
                            {picks.map((p) => (
                                <li key={p.id} className="flex items-center gap-4 px-5 py-3 sm:px-6">
                                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">
                                        {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-full w-full object-contain" referrerPolicy="no-referrer" /> : <Gift size={18} />}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-medium">{p.title}</p>
                                        <p className="text-sm text-muted-foreground">{[p.category, p.store, p.price != null ? formatPrice(p.price) : "no price"].join(" · ")}</p>
                                    </div>
                                    <IconButton label={`Remove ${p.title}`} tone="danger" onClick={() => remove(p)}>
                                        <Trash2 size={15} />
                                    </IconButton>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            </div>
        </main>
    );
}
