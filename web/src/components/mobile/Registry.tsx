/* eslint-disable @next/next/no-img-element -- product pictures come from any store's own site */
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Gift, HandCoins, Link2, Loader2, Pencil, Plus, Search, ShoppingBag, Trash2, Undo2 } from "lucide-react";
import { FormState, RegistryItem } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Field, IconButton, PageHeader, StepNav, TextArea, TextInput } from "@/components/dashboard/ui";
import { authedFetch } from "@/lib/authedFetch";
import {
    type AmazonResult,
    FUND_IDEAS,
    GIFT_IDEAS,
    IDEA_CATEGORIES,
    STORE_SEARCHES,
    emptyItem,
    formatPrice,
    hostOf,
    isUrl,
    registryName,
    shownPrice,
    withScheme,
} from "@/lib/registry";

interface RegistryProps {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
}

type Claim = { id: string; itemId: string; itemTitle: string; name: string; note: string; quantity: number; createdAt: string };

export default function Registry({ form, setForm, goNext, goBack }: RegistryProps) {
    const registries = form.registries || [];
    const items = form.registryItems || [];
    const [claims, setClaims] = useState<Claim[] | null>(null);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [editing, setEditing] = useState<RegistryItem | null>(null);
    const editorRef = useRef<HTMLDivElement>(null);

    // Adding anything to the registry turns the Registry page on for guests.
    const update = useCallback(
        (change: (prev: FormState) => Partial<FormState>) => setForm((prev) => ({ ...prev, ...change(prev), enableRegistry: true })),
        [setForm]
    );

    const loadClaims = useCallback(async () => {
        try {
            const res = await authedFetch("/api/registry/mine/claims", { cache: "no-store" });
            if (!res.ok) return;
            const data = await res.json();
            setClaims(data.claims || []);
            setCounts(data.counts || {});
        } catch {
            /* the list of purchases is a nice-to-have here */
        }
    }, []);
    useEffect(() => {
        loadClaims();
    }, [loadClaims]);

    const openEditor = (item: RegistryItem) => {
        setEditing(item);
        requestAnimationFrame(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };

    const saveItem = (item: RegistryItem) => {
        update((prev) => {
            const list = prev.registryItems || [];
            const exists = list.some((i) => i.id === item.id);
            return { registryItems: exists ? list.map((i) => (i.id === item.id ? item : i)) : [...list, item] };
        });
        setEditing(null);
    };

    return (
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="Registry"
                description="Link registries you keep on other sites, build one right here, or both. Guests see everything on your Registry page."
            />

            <div className="space-y-6">
                <OtherSites registries={registries} update={update} />

                <Card
                    title="Your registry on WedDesigner"
                    description="Add gifts from any store, or cash funds. Guests buy at the store, then mark the gift as bought so nobody doubles up."
                    actions={
                        !editing && (
                            <>
                                <Button size="sm" variant="outline" onClick={() => openEditor(emptyItem("fund"))}>
                                    <HandCoins /> Add a fund
                                </Button>
                                <Button size="sm" onClick={() => openEditor(emptyItem("item"))}>
                                    <Plus /> Add a gift
                                </Button>
                            </>
                        )
                    }
                    padded={false}
                >
                    <div ref={editorRef} className="scroll-mt-24">
                        {editing && (
                            <ItemEditor
                                key={editing.id}
                                initial={editing}
                                isNew={!items.some((i) => i.id === editing.id)}
                                onSave={saveItem}
                                onCancel={() => setEditing(null)}
                            />
                        )}
                    </div>
                    {items.length === 0 ? (
                        !editing && (
                            <div className="p-5 sm:p-6">
                                <EmptyState
                                    icon={<ShoppingBag size={20} />}
                                    title="No gifts yet"
                                    description="Paste a link to anything from any store, or browse gift ideas below."
                                />
                            </div>
                        )
                    ) : (
                        <ul className="divide-y">
                            {items.map((item) => (
                                <ItemRow
                                    key={item.id}
                                    item={item}
                                    bought={counts[item.id] || 0}
                                    onEdit={() => openEditor(item)}
                                    onRemove={() => {
                                        const hasGifts = (counts[item.id] || 0) > 0;
                                        if (hasGifts && !window.confirm(`Someone already marked "${item.title}" as bought. Remove it anyway?`)) return;
                                        update((prev) => ({ registryItems: (prev.registryItems || []).filter((i) => i.id !== item.id) }));
                                    }}
                                />
                            ))}
                        </ul>
                    )}
                </Card>

                <GiftIdeas
                    onPick={(title) => openEditor({ ...emptyItem("item"), title })}
                    addedAsins={new Set(items.map((i) => i.asin || "").filter(Boolean))}
                    onAddAmazon={(r) =>
                        update((prev) => ({
                            registryItems: [
                                ...(prev.registryItems || []),
                                {
                                    ...emptyItem("item"),
                                    title: r.title.length > 120 ? `${r.title.slice(0, 117)}…` : r.title,
                                    store: "Amazon",
                                    url: r.url,
                                    imageUrl: r.imageUrl,
                                    price: r.price,
                                    asin: r.asin,
                                    priceCheckedAt: new Date().toISOString(),
                                },
                            ],
                        }))
                    }
                />

                <Purchases claims={claims} items={items} onChanged={loadClaims} />
            </div>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
}

// ── Registries on other sites ──────────────────────────────────────────────

function OtherSites({ registries, update }: { registries: FormState["registries"]; update: (c: (p: FormState) => Partial<FormState>) => void }) {
    const [url, setUrl] = useState("");
    const [label, setLabel] = useState("");
    const [error, setError] = useState("");
    const pending = useRef({ url: "", label: "" });
    pending.current = { url, label };

    const add = (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!isUrl(url)) return setError("That link doesn't look right. Paste the full address of your registry.");
        const entry = { label: label.trim() || registryName(url), url: withScheme(url) };
        update((prev) => ({ registries: [...(prev.registries || []), entry] }));
        setUrl("");
        setLabel("");
        setError("");
    };

    // A link typed but not added isn't lost when the couple moves to another step.
    useEffect(
        () => () => {
            const { url: u, label: l } = pending.current;
            if (isUrl(u)) update((prev) => ({ registries: [...(prev.registries || []), { label: l.trim() || registryName(u), url: withScheme(u) }] }));
        },
        [update]
    );

    const unsaved = url.trim() !== "" && isUrl(url);

    return (
        <Card title="Registries on other sites" description="Already registered at Amazon, Zola, Target or anywhere else? Paste the link and guests go straight there.">
            <form onSubmit={add} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
                    <Field label="Registry link" htmlFor="reg-url">
                        <TextInput
                            id="reg-url"
                            value={url}
                            inputMode="url"
                            placeholder="https://www.zola.com/registry/…"
                            onChange={(e) => {
                                setUrl(e.target.value);
                                setError("");
                            }}
                        />
                    </Field>
                    <Field label="Name" htmlFor="reg-label" optional>
                        <TextInput id="reg-label" value={label} placeholder={url && isUrl(url) ? registryName(url) : "e.g. Zola"} onChange={(e) => setLabel(e.target.value)} />
                    </Field>
                </div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" variant={unsaved ? "default" : "outline"}>
                        <Plus /> Add registry link
                    </Button>
                    {unsaved && <p className="text-sm text-brand">Press Add to keep this link.</p>}
                </div>
            </form>

            {registries.length > 0 && (
                <ul className="mt-6 divide-y rounded-xl border">
                    {registries.map((entry, index) => (
                        <li key={`${entry.url}-${index}`} className="flex items-center gap-4 px-4 py-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                                <Link2 size={16} />
                            </span>
                            <div className="min-w-0 flex-1">
                                <input
                                    aria-label="Registry name"
                                    value={entry.label}
                                    onChange={(e) =>
                                        update((prev) => ({
                                            registries: (prev.registries || []).map((r, i) => (i === index ? { ...r, label: e.target.value } : r)),
                                        }))
                                    }
                                    className="w-full rounded-md bg-transparent font-medium text-foreground outline-none focus:bg-muted/60 focus:px-1"
                                />
                                <a
                                    href={entry.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-full items-center gap-1 truncate text-sm text-muted-foreground hover:text-brand"
                                >
                                    {hostOf(entry.url)} <ExternalLink size={12} />
                                </a>
                            </div>
                            <IconButton
                                label={`Remove ${entry.label}`}
                                tone="danger"
                                onClick={() => update((prev) => ({ registries: (prev.registries || []).filter((_, i) => i !== index) }))}
                            >
                                <Trash2 size={15} />
                            </IconButton>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

// ── One gift: add or edit ──────────────────────────────────────────────────

function ItemEditor({
    initial,
    isNew,
    onSave,
    onCancel,
}: {
    initial: RegistryItem;
    isNew: boolean;
    onSave: (item: RegistryItem) => void;
    onCancel: () => void;
}) {
    const [item, setItem] = useState<RegistryItem>(initial);
    const [priceText, setPriceText] = useState(initial.price != null ? String(initial.price) : "");
    const [reading, setReading] = useState(false);
    const [note, setNote] = useState("");
    const [error, setError] = useState("");
    const isFund = item.kind === "fund";
    const set = (patch: Partial<RegistryItem>) => setItem((prev) => ({ ...prev, ...patch }));

    const readLink = async () => {
        if (!isUrl(item.url)) return setError("Paste the full link to the gift first.");
        setReading(true);
        setError("");
        setNote("");
        try {
            const res = await authedFetch("/api/registry/mine/preview", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url: withScheme(item.url) }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setNote(data.error || "We couldn't read that page. Fill in the details yourself.");
                if (!item.store) set({ store: registryName(item.url) });
                return;
            }
            set({
                title: item.title || data.title || "",
                imageUrl: data.imageUrl || item.imageUrl,
                store: data.store || item.store || registryName(item.url),
                url: data.url || withScheme(item.url),
            });
            if (data.price != null && !priceText) setPriceText(String(data.price));
            if (!data.title && !data.price) setNote("We found the page, but not all the details. Fill in what's missing.");
        } catch {
            setNote("We couldn't read that page. Fill in the details yourself.");
        } finally {
            setReading(false);
        }
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!item.title.trim()) return setError(isFund ? "Give your fund a name." : "Give the gift a name.");
        if (!isUrl(item.url)) {
            return setError(isFund ? "Add the link where guests can give (Venmo, PayPal, Honeyfund…)." : "Add the link where guests can buy it.");
        }
        const price = priceText.trim() === "" ? null : Number(priceText.replace(/[^0-9.]/g, ""));
        if (price != null && (!Number.isFinite(price) || price < 0)) return setError("The price doesn't look right.");
        onSave({
            ...item,
            title: item.title.trim(),
            store: item.store.trim() || registryName(item.url),
            url: withScheme(item.url),
            imageUrl: item.imageUrl.trim() && isUrl(item.imageUrl) ? withScheme(item.imageUrl) : "",
            price: price == null ? null : Math.round(price * 100) / 100,
            quantity: isFund ? 1 : Math.min(99, Math.max(1, Math.floor(item.quantity) || 1)),
            note: item.note.trim(),
        });
    };

    return (
        <form onSubmit={submit} className="space-y-4 border-b bg-muted/40 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
                <h3 className="font-medium text-foreground">{isNew ? (isFund ? "Add a fund" : "Add a gift") : `Edit ${isFund ? "fund" : "gift"}`}</h3>
                {isNew && isFund && (
                    <div className="flex flex-wrap gap-2">
                        {FUND_IDEAS.map((f) => (
                            <button
                                key={f}
                                type="button"
                                onClick={() => set({ title: f })}
                                className="rounded-full border bg-card px-3 py-1 text-xs transition hover:border-brand/50 hover:text-brand"
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <Field
                label={isFund ? "Where guests give" : "Link to the gift"}
                htmlFor="item-url"
                hint={isFund ? "A Venmo, PayPal, Zelle page or a fund on Honeyfund." : "Paste the product page from any store, then read the details from it."}
            >
                <div className="flex gap-2">
                    <TextInput
                        id="item-url"
                        value={item.url}
                        inputMode="url"
                        placeholder={isFund ? "https://venmo.com/u/…" : "https://www.crateandbarrel.com/…"}
                        onChange={(e) => set({ url: e.target.value })}
                    />
                    {!isFund && (
                        <Button type="button" variant="outline" onClick={readLink} disabled={reading || !item.url.trim()}>
                            {reading ? <Loader2 className="animate-spin" /> : <Search />} Get details
                        </Button>
                    )}
                </div>
            </Field>
            {note && <p className="text-sm text-muted-foreground">{note}</p>}

            <div className="grid gap-4 sm:grid-cols-[96px_minmax(0,1fr)]">
                <div className="hidden h-24 w-24 items-center justify-center overflow-hidden rounded-xl border bg-card sm:flex">
                    {item.imageUrl && isUrl(item.imageUrl) ? (
                        <img src={withScheme(item.imageUrl)} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                    ) : isFund ? (
                        <HandCoins className="text-muted-foreground" />
                    ) : (
                        <Gift className="text-muted-foreground" />
                    )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Name" htmlFor="item-title">
                        <TextInput id="item-title" value={item.title} placeholder={isFund ? "Honeymoon fund" : "Stand mixer"} onChange={(e) => set({ title: e.target.value })} />
                    </Field>
                    <Field label={isFund ? "Where" : "Store"} htmlFor="item-store" optional>
                        <TextInput id="item-store" value={item.store} placeholder={item.url && isUrl(item.url) ? registryName(item.url) : "Store"} onChange={(e) => set({ store: e.target.value })} />
                    </Field>
                    <Field label={isFund ? "Suggested amount" : "Price"} htmlFor="item-price" optional>
                        <TextInput id="item-price" value={priceText} inputMode="decimal" placeholder="$" onChange={(e) => setPriceText(e.target.value)} />
                    </Field>
                    {!isFund && (
                        <Field label="How many would you like?" htmlFor="item-qty">
                            <TextInput
                                id="item-qty"
                                type="number"
                                min={1}
                                max={99}
                                value={item.quantity}
                                onChange={(e) => set({ quantity: Number(e.target.value) })}
                            />
                        </Field>
                    )}
                    <Field label="Picture link" htmlFor="item-image" optional className="sm:col-span-2">
                        <TextInput id="item-image" value={item.imageUrl} inputMode="url" placeholder="https://…" onChange={(e) => set({ imageUrl: e.target.value })} />
                    </Field>
                </div>
            </div>
            <Field label="A note for guests" htmlFor="item-note" optional>
                <TextArea
                    id="item-note"
                    rows={2}
                    value={item.note}
                    placeholder={isFund ? "Help us get to Lisbon!" : "Color: sage green"}
                    onChange={(e) => set({ note: e.target.value })}
                />
            </Field>

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
                <Button type="submit">{isNew ? (isFund ? "Add fund" : "Add gift") : "Save changes"}</Button>
                <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancel
                </Button>
            </div>
        </form>
    );
}

function ItemRow({ item, bought, onEdit, onRemove }: { item: RegistryItem; bought: number; onEdit: () => void; onRemove: () => void }) {
    const isFund = item.kind === "fund";
    const wanted = Math.max(1, item.quantity || 1);
    return (
        <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted text-muted-foreground">
                {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
                ) : isFund ? (
                    <HandCoins size={20} />
                ) : (
                    <Gift size={20} />
                )}
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{item.title}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                    {isFund && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand">Fund</span>}
                    {item.price != null && <span>{isFund ? `Suggested ${formatPrice(item.price)}` : formatPrice(item.price)}</span>}
                    {item.price != null && shownPrice(item) == null && <span className="text-xs">(Amazon price over a day old: hidden from guests)</span>}
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-brand">
                        {item.store || hostOf(item.url)} <ExternalLink size={12} />
                    </a>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                    {isFund
                        ? bought > 0
                            ? `${bought} ${bought === 1 ? "gift" : "gifts"} so far`
                            : "No gifts yet"
                        : bought >= wanted
                          ? `All ${wanted} bought`
                          : `${bought} of ${wanted} bought`}
                </p>
            </div>
            <IconButton label={`Edit ${item.title}`} onClick={onEdit}>
                <Pencil size={15} />
            </IconButton>
            <IconButton label={`Remove ${item.title}`} tone="danger" onClick={onRemove}>
                <Trash2 size={15} />
            </IconButton>
        </li>
    );
}

// ── Gift ideas and Amazon search ───────────────────────────────────────────

function GiftIdeas({ onPick, onAddAmazon, addedAsins }: { onPick: (title: string) => void; onAddAmazon: (r: AmazonResult) => void; addedAsins: Set<string> }) {
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState<string | null>(null);
    // Amazon search is on only when WedDesigner's Amazon account is set up.
    const [amazonOn, setAmazonOn] = useState(false);
    const [searched, setSearched] = useState("");
    const [results, setResults] = useState<AmazonResult[]>([]);
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState("");

    useEffect(() => {
        authedFetch("/api/registry/mine/amazon/search")
            .then((r) => (r.ok ? r.json() : { enabled: false }))
            .then((d) => setAmazonOn(!!d.enabled))
            .catch(() => setAmazonOn(false));
    }, []);

    const searchAmazon = async (term: string) => {
        const q = term.trim();
        if (!q) return;
        setQuery(q);
        setSearched(q);
        setSearching(true);
        setSearchError("");
        try {
            const res = await authedFetch(`/api/registry/mine/amazon/search?q=${encodeURIComponent(q)}`);
            const data = await res.json().catch(() => ({}));
            setResults(data.items || []);
            if (!res.ok) setSearchError(data.error || "Amazon search isn't answering right now. You can still paste a link.");
        } catch {
            setSearchError("Amazon search isn't answering right now. You can still paste a link.");
        } finally {
            setSearching(false);
        }
    };

    const q = query.trim().toLowerCase();
    const ideas = useMemo(
        () => GIFT_IDEAS.filter((i) => (!category || i.category === category) && (!q || `${i.title} ${i.category}`.toLowerCase().includes(q))),
        [q, category]
    );
    const searchTerm = query.trim();

    return (
        <Card
            title="Find gifts"
            description={
                amazonOn
                    ? "Search Amazon and add gifts in one click, or open other stores and paste a link into Add a gift."
                    : "Search for anything, open it at a store, pick the one you love and paste its link into Add a gift."
            }
        >
            <form
                className="flex gap-2"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (amazonOn) searchAmazon(query);
                }}
            >
                <div className="relative flex-1">
                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <TextInput value={query} placeholder="Search: dutch oven, towels, espresso…" onChange={(e) => setQuery(e.target.value)} className="pl-9" />
                </div>
                {amazonOn && (
                    <Button type="submit" disabled={searching || !searchTerm}>
                        {searching ? <Loader2 className="animate-spin" /> : <Search />} Search Amazon
                    </Button>
                )}
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
                {IDEA_CATEGORIES.map((c) => (
                    <button
                        key={c}
                        type="button"
                        aria-pressed={category === c}
                        onClick={() => setCategory(category === c ? null : c)}
                        className={`rounded-full border px-3 py-1 text-sm transition ${category === c ? "border-brand bg-brand-soft text-brand" : "bg-card hover:border-brand/50 hover:text-brand"}`}
                    >
                        {c}
                    </button>
                ))}
            </div>

            {amazonOn && searched && (
                <div className="mt-5">
                    <p className="text-sm font-medium text-foreground">Amazon results for “{searched}”</p>
                    {searchError && <p className="mt-2 text-sm text-destructive">{searchError}</p>}
                    {!searching && !searchError && results.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing found. Try other words.</p>}
                    <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {results.map((r) => {
                            const added = addedAsins.has(r.asin);
                            return (
                                <li key={r.asin || r.url} className="flex flex-col rounded-xl border p-3">
                                    <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-white">
                                        {r.imageUrl ? <img src={r.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain" /> : <Gift className="text-muted-foreground" />}
                                    </div>
                                    <p className="mt-2 line-clamp-2 text-sm font-medium text-foreground" title={r.title}>
                                        {r.title}
                                    </p>
                                    <p className="text-sm text-muted-foreground">{r.price != null ? formatPrice(r.price) : "See price on Amazon"}</p>
                                    <div className="mt-auto flex items-center gap-2 pt-3">
                                        <Button size="sm" variant={added ? "outline" : "default"} disabled={added} onClick={() => onAddAmazon(r)}>
                                            {added ? "Added" : <><Plus /> Add</>}
                                        </Button>
                                        <a href={r.url} target="_blank" rel="noopener noreferrer sponsored" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-brand">
                                            View <ExternalLink size={12} />
                                        </a>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}

            {searchTerm && (
                <div className="mt-4 rounded-xl border bg-muted/40 p-4">
                    <p className="text-sm font-medium text-foreground">{amazonOn ? "Or search other stores" : `Search stores for “${searchTerm}”`}</p>
                    <StoreLinks q={searchTerm} />
                </div>
            )}

            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">Ideas</p>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">
                {ideas.map((idea) => (
                    <li key={idea.title} className="rounded-xl border p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="font-medium text-foreground">{idea.title}</p>
                                <p className="text-sm text-muted-foreground">
                                    {idea.category} · usually {idea.typical}
                                </p>
                            </div>
                            {amazonOn ? (
                                <Button size="sm" variant="outline" onClick={() => searchAmazon(idea.title)}>
                                    <Search /> Find
                                </Button>
                            ) : (
                                <Button size="sm" variant="outline" onClick={() => onPick(idea.title)}>
                                    <Plus /> Add
                                </Button>
                            )}
                        </div>
                        <StoreLinks q={idea.title} />
                    </li>
                ))}
                {ideas.length === 0 && !searchTerm && <li className="text-sm text-muted-foreground">No ideas match.</li>}
            </ul>
            {amazonOn && <p className="mt-6 text-xs text-muted-foreground">As an Amazon Associate, WedDesigner earns from qualifying purchases.</p>}
        </Card>
    );
}

function StoreLinks({ q }: { q: string }) {
    return (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {STORE_SEARCHES.map((s) => (
                <a key={s.name} href={s.url(q)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-brand">
                    {s.name} <ExternalLink size={11} />
                </a>
            ))}
        </div>
    );
}

// ── Who bought what ────────────────────────────────────────────────────────

function Purchases({ claims, items, onChanged }: { claims: Claim[] | null; items: RegistryItem[]; onChanged: () => void }) {
    const [busy, setBusy] = useState<string | null>(null);
    if (!claims || (claims.length === 0 && items.length === 0)) return null;

    const undo = async (claim: Claim) => {
        if (!window.confirm(`Remove ${claim.name}'s mark on "${claim.itemTitle}"? Guests will see it as still needed.`)) return;
        setBusy(claim.id);
        try {
            await authedFetch(`/api/registry/mine/claims/${encodeURIComponent(claim.id)}`, { method: "DELETE" });
            onChanged();
        } finally {
            setBusy(null);
        }
    };

    return (
        <Card title="Who's bought what" description="For your thank-you notes. Only you and your creators see names." padded={claims.length === 0}>
            {claims.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing yet. When guests mark a gift as bought, it shows up here.</p>
            ) : (
                <ul className="divide-y">
                    {claims.map((c) => (
                        <li key={c.id} className="flex items-start gap-4 px-5 py-3 sm:px-6">
                            <div className="min-w-0 flex-1">
                                <p className="text-foreground">
                                    <span className="font-medium">{c.name}</span> · {c.itemTitle}
                                    {c.quantity > 1 ? ` ×${c.quantity}` : ""}
                                </p>
                                {c.note && <p className="text-sm text-muted-foreground">“{c.note}”</p>}
                                <p className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p>
                            </div>
                            <IconButton label="Undo this mark" onClick={() => undo(c)} disabled={busy === c.id}>
                                <Undo2 size={15} />
                            </IconButton>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}
