/* eslint-disable @next/next/no-img-element -- product pictures come from any store's own site */
"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CreditCard, ExternalLink, Gift, HandCoins, Landmark, Link2, Loader2, Pencil, Plus, Search, ShoppingBag, Trash2, Undo2 } from "lucide-react";
import { FormState, RegistryItem } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Field, IconButton, PageHeader, StepNav, TextArea, TextInput } from "@/components/dashboard/ui";
import FundIcon from "@/components/registry/FundIcon";
import { authedFetch } from "@/lib/authedFetch";
import {
    type Suggestion,
    FUND_PURPOSES,
    emptyItem,
    formatPrice,
    fundPurpose,
    hostOf,
    isUrl,
    purposeOf,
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

type Claim = {
    id: string;
    itemId: string;
    itemTitle: string;
    name: string;
    note: string;
    quantity: number;
    createdAt: string;
    amount?: number;
    method?: string;
    refunded?: boolean;
    refundedAmount?: number;
};

type Payouts = { enabled: boolean; connected?: boolean; ready?: boolean; detailsSubmitted?: boolean; payoutsEnabled?: boolean; feePercent?: number; error?: string };

export default function Registry({ form, setForm, goNext, goBack }: RegistryProps) {
    const registries = form.registries || [];
    const items = form.registryItems || [];
    const [claims, setClaims] = useState<Claim[] | null>(null);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [payouts, setPayouts] = useState<Payouts>({ enabled: false });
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
            /* the list of gifts is a nice-to-have here */
        }
    }, []);
    const loadPayouts = useCallback(async () => {
        try {
            const res = await authedFetch("/api/registry/mine/payouts", { cache: "no-store" });
            setPayouts(await res.json());
        } catch {
            setPayouts({ enabled: false });
        }
    }, []);
    useEffect(() => {
        loadClaims();
        loadPayouts();
    }, [loadClaims, loadPayouts]);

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

    const addSuggestion = (s: Suggestion) =>
        update((prev) => ({
            registryItems: [
                ...(prev.registryItems || []),
                {
                    ...emptyItem("item"),
                    title: s.title.length > 120 ? `${s.title.slice(0, 117)}…` : s.title,
                    store: s.store,
                    url: s.url,
                    imageUrl: s.imageUrl,
                    price: s.price,
                    ...(s.asin ? { asin: s.asin, priceCheckedAt: s.checkedAt || new Date().toISOString() } : {}),
                },
            ],
        }));

    const hasFunds = items.some((i) => i.kind === "fund");
    const cardGifts = payouts.enabled && !!payouts.ready;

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
                    description="Gifts from any store, and cash funds. Guests buy at the store and mark the gift as bought, so nobody doubles up."
                    actions={
                        !editing && (
                            <>
                                <Button size="sm" variant="outline" onClick={() => openEditor({ ...emptyItem("fund"), fundFor: "" })}>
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
                        {editing &&
                            (editing.kind === "fund" ? (
                                <FundEditor
                                    key={editing.id}
                                    initial={editing}
                                    isNew={!items.some((i) => i.id === editing.id)}
                                    cardGifts={cardGifts}
                                    onSave={saveItem}
                                    onCancel={() => setEditing(null)}
                                />
                            ) : (
                                <ItemEditor
                                    key={editing.id}
                                    initial={editing}
                                    isNew={!items.some((i) => i.id === editing.id)}
                                    onSave={saveItem}
                                    onCancel={() => setEditing(null)}
                                />
                            ))}
                    </div>
                    {items.length === 0 ? (
                        !editing && (
                            <div className="p-5 sm:p-6">
                                <EmptyState
                                    icon={<ShoppingBag size={20} />}
                                    title="No gifts yet"
                                    description="Add a suggestion below in one click, paste a link to anything from any store, or add a fund."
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
                                    cardGifts={cardGifts}
                                    onEdit={() => openEditor(item)}
                                    onRemove={() => {
                                        const hasGifts = (counts[item.id] || 0) > 0;
                                        if (hasGifts && !window.confirm(`Guests have already given toward "${item.title}". Remove it anyway?`)) return;
                                        update((prev) => ({ registryItems: (prev.registryItems || []).filter((i) => i.id !== item.id) }));
                                    }}
                                />
                            ))}
                        </ul>
                    )}
                </Card>

                {payouts.enabled && <CardGifts payouts={payouts} hasFunds={hasFunds} onRefresh={loadPayouts} />}

                <Suggestions onAdd={addSuggestion} added={new Set(items.map((i) => i.url))} />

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

// ── A gift: add or edit ────────────────────────────────────────────────────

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
        if (!item.title.trim()) return setError("Give the gift a name.");
        if (!isUrl(item.url)) return setError("Add the link where guests can buy it.");
        const price = priceText.trim() === "" ? null : Number(priceText.replace(/[^0-9.]/g, ""));
        if (price != null && (!Number.isFinite(price) || price < 0)) return setError("The price doesn't look right.");
        onSave({
            ...item,
            title: item.title.trim(),
            store: item.store.trim() || registryName(item.url),
            url: withScheme(item.url),
            imageUrl: item.imageUrl.trim() && isUrl(item.imageUrl) ? withScheme(item.imageUrl) : "",
            price: price == null ? null : Math.round(price * 100) / 100,
            quantity: Math.min(99, Math.max(1, Math.floor(item.quantity) || 1)),
            note: item.note.trim(),
        });
    };

    return (
        <form onSubmit={submit} className="space-y-4 border-b bg-muted/40 p-5 sm:p-6">
            <h3 className="font-medium text-foreground">{isNew ? "Add a gift" : "Edit gift"}</h3>
            <Field label="Link to the gift" htmlFor="item-url" hint="Paste the product page from any store, then read the details from it.">
                <div className="flex gap-2">
                    <TextInput id="item-url" value={item.url} inputMode="url" placeholder="https://www.crateandbarrel.com/…" onChange={(e) => set({ url: e.target.value })} />
                    <Button type="button" variant="outline" onClick={readLink} disabled={reading || !item.url.trim()}>
                        {reading ? <Loader2 className="animate-spin" /> : <Search />} Get details
                    </Button>
                </div>
            </Field>
            {note && <p className="text-sm text-muted-foreground">{note}</p>}

            <div className="grid gap-4 sm:grid-cols-[96px_minmax(0,1fr)]">
                <div className="hidden h-24 w-24 items-center justify-center overflow-hidden rounded-xl border bg-card sm:flex">
                    {item.imageUrl && isUrl(item.imageUrl) ? (
                        <img src={withScheme(item.imageUrl)} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                        <Gift className="text-muted-foreground" />
                    )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Name" htmlFor="item-title">
                        <TextInput id="item-title" value={item.title} placeholder="Stand mixer" onChange={(e) => set({ title: e.target.value })} />
                    </Field>
                    <Field label="Store" htmlFor="item-store" optional>
                        <TextInput id="item-store" value={item.store} placeholder={item.url && isUrl(item.url) ? registryName(item.url) : "Store"} onChange={(e) => set({ store: e.target.value })} />
                    </Field>
                    <Field label="Price" htmlFor="item-price" optional>
                        <TextInput id="item-price" value={priceText} inputMode="decimal" placeholder="$" onChange={(e) => setPriceText(e.target.value)} />
                    </Field>
                    <Field label="How many would you like?" htmlFor="item-qty">
                        <TextInput id="item-qty" type="number" min={1} max={99} value={item.quantity} onChange={(e) => set({ quantity: Number(e.target.value) })} />
                    </Field>
                    <Field label="Picture link" htmlFor="item-image" optional className="sm:col-span-2">
                        <TextInput id="item-image" value={item.imageUrl} inputMode="url" placeholder="https://…" onChange={(e) => set({ imageUrl: e.target.value })} />
                    </Field>
                </div>
            </div>
            <Field label="A note for guests" htmlFor="item-note" optional>
                <TextArea id="item-note" rows={2} value={item.note} placeholder="Color: sage green" onChange={(e) => set({ note: e.target.value })} />
            </Field>

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
                <Button type="submit">{isNew ? "Add gift" : "Save changes"}</Button>
                <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancel
                </Button>
            </div>
        </form>
    );
}

// ── A fund: what it's for, a name, a note ──────────────────────────────────

function FundEditor({
    initial,
    isNew,
    cardGifts,
    onSave,
    onCancel,
}: {
    initial: RegistryItem;
    isNew: boolean;
    cardGifts: boolean;
    onSave: (item: RegistryItem) => void;
    onCancel: () => void;
}) {
    const [fund, setFund] = useState<RegistryItem>(initial);
    const [error, setError] = useState("");
    const set = (patch: Partial<RegistryItem>) => setFund((prev) => ({ ...prev, ...patch }));

    const choose = (id: string) => {
        const purpose = fundPurpose(id);
        // Keep a name the couple typed; otherwise name it after the purpose.
        const named = fund.title.trim() && !FUND_PURPOSES.some((p) => p.title === fund.title.trim());
        set({ fundFor: id, title: named ? fund.title : purpose.title });
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!fund.fundFor) return setError("Choose what the fund is for.");
        if (!fund.title.trim()) return setError("Give your fund a name.");
        if (fund.url.trim() && !isUrl(fund.url)) return setError("That link doesn't look right.");
        onSave({
            ...fund,
            title: fund.title.trim(),
            url: fund.url.trim() ? withScheme(fund.url) : "",
            store: fund.url.trim() ? registryName(fund.url) : "",
            imageUrl: "",
            price: null,
            quantity: 1,
            note: fund.note.trim(),
        });
    };

    return (
        <form onSubmit={submit} className="space-y-5 border-b bg-muted/40 p-5 sm:p-6">
            <h3 className="font-medium text-foreground">{isNew ? "Add a fund" : "Edit fund"}</h3>
            <fieldset>
                <legend className="text-sm font-medium text-foreground">What is it for?</legend>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {FUND_PURPOSES.map((p) => {
                        const on = fund.fundFor === p.id;
                        return (
                            <button
                                key={p.id}
                                type="button"
                                aria-pressed={on}
                                onClick={() => choose(p.id)}
                                className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-sm transition ${on ? "border-brand bg-brand-soft text-brand" : "bg-card hover:border-brand/50"}`}
                            >
                                <FundIcon purpose={p.id} size={20} />
                                {p.label}
                            </button>
                        );
                    })}
                </div>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    label="Name"
                    htmlFor="fund-title"
                    hint={
                        fund.fundFor === "other" && purposeOf(fund) !== "other" ? (
                            <span className="inline-flex items-center gap-1">
                                Guests see the <FundIcon purpose={purposeOf(fund)} size={13} /> {fundPurpose(purposeOf(fund)).label.toLowerCase()} picture, from its name.
                            </span>
                        ) : undefined
                    }
                >
                    <TextInput id="fund-title" value={fund.title} placeholder="Honeymoon fund" onChange={(e) => set({ title: e.target.value })} />
                </Field>
                <Field
                    label={cardGifts ? "Venmo or PayPal link" : "Where guests give"}
                    htmlFor="fund-url"
                    optional={cardGifts}
                    hint={cardGifts ? "Guests give by card on your site. Add a link only if you'd like to offer it too." : "Your Venmo or PayPal link, until card gifts are set up."}
                >
                    <TextInput id="fund-url" value={fund.url} inputMode="url" placeholder="https://venmo.com/u/…" onChange={(e) => set({ url: e.target.value })} />
                </Field>
            </div>
            <Field label="A note for guests" htmlFor="fund-note" optional>
                <TextArea id="fund-note" rows={2} value={fund.note} placeholder="Help us get to Lisbon!" onChange={(e) => set({ note: e.target.value })} />
            </Field>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
                <Button type="submit">{isNew ? "Add fund" : "Save changes"}</Button>
                <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancel
                </Button>
            </div>
        </form>
    );
}

function ItemRow({ item, bought, cardGifts, onEdit, onRemove }: { item: RegistryItem; bought: number; cardGifts: boolean; onEdit: () => void; onRemove: () => void }) {
    const isFund = item.kind === "fund";
    const wanted = Math.max(1, item.quantity || 1);
    const noWayToGive = isFund && !cardGifts && !item.url;
    return (
        <li className="flex items-center gap-4 px-5 py-4 sm:px-6">
            <span
                className={`flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border ${isFund ? "bg-brand-soft text-brand" : "bg-muted text-muted-foreground"}`}
            >
                {isFund ? (
                    <FundIcon purpose={purposeOf(item)} size={22} />
                ) : item.imageUrl ? (
                    <img src={item.imageUrl} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
                ) : (
                    <Gift size={20} />
                )}
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{item.title}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                    {isFund ? (
                        <span>Fund · {fundPurpose(purposeOf(item)).label}</span>
                    ) : (
                        <>
                            {item.price != null && <span>{formatPrice(item.price)}</span>}
                            {item.price != null && shownPrice(item) == null && <span className="text-xs">(Amazon price over a day old: hidden from guests)</span>}
                            <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-brand">
                                {item.store || hostOf(item.url)} <ExternalLink size={12} />
                            </a>
                        </>
                    )}
                </p>
                <p className={`mt-0.5 text-xs ${noWayToGive ? "text-destructive" : "text-muted-foreground"}`}>
                    {noWayToGive
                        ? "Guests can't give yet: set up card gifts or add a Venmo/PayPal link"
                        : isFund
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

// ── Card gifts: paid out to the couple's bank ──────────────────────────────

function CardGifts({ payouts, hasFunds, onRefresh }: { payouts: Payouts; hasFunds: boolean; onRefresh: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const go = async (path: "connect" | "dashboard") => {
        setBusy(true);
        setError("");
        try {
            const res = await authedFetch(`/api/registry/mine/payouts/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.url) throw new Error(data.error || "Something went wrong. Please try again.");
            window.location.href = data.url;
        } catch (e) {
            setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
            setBusy(false);
        }
    };

    const fee = payouts.feePercent ? ` and WedDesigner's ${payouts.feePercent}%` : "";
    return (
        <Card
            title="Card gifts to your funds"
            description={`Guests give to your funds by card on your site, and the money goes to your bank account. Guests can cover the card fee (2.9% + 30¢)${fee} so you get the full gift.`}
        >
            <div className="flex flex-wrap items-center gap-4">
                <span className={`flex h-10 w-10 items-center justify-center rounded-full ${payouts.ready ? "bg-brand-soft text-brand" : "bg-muted text-muted-foreground"}`}>
                    {payouts.ready ? <Landmark size={18} /> : <CreditCard size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">
                        {payouts.ready
                            ? "Card gifts are on"
                            : payouts.connected
                              ? payouts.detailsSubmitted
                                  ? "Your details are being checked"
                                  : "Finish setting up your bank"
                              : "Connect your bank to take card gifts"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                        {payouts.ready
                            ? payouts.payoutsEnabled
                                ? "Gifts are paid out to your bank automatically."
                                : "Gifts are coming in; payouts start once your bank is confirmed."
                            : "Our payment partner, Stripe, asks for your name, date of birth and bank details. WedDesigner never sees them."}
                        {!hasFunds && " Add a fund above so guests have something to give to."}
                    </p>
                </div>
                {payouts.ready ? (
                    <Button variant="outline" onClick={() => go("dashboard")} disabled={busy}>
                        {busy ? <Loader2 className="animate-spin" /> : <ExternalLink />} Payouts and gifts
                    </Button>
                ) : (
                    <div className="flex gap-2">
                        {payouts.connected && (
                            <Button variant="ghost" onClick={onRefresh} disabled={busy}>
                                Check again
                            </Button>
                        )}
                        <Button onClick={() => go("connect")} disabled={busy}>
                            {busy ? <Loader2 className="animate-spin" /> : <Landmark />} {payouts.connected ? "Continue setup" : "Connect your bank"}
                        </Button>
                    </div>
                )}
            </div>
            {(error || payouts.error) && <p className="mt-3 text-sm text-destructive">{error || payouts.error}</p>}
        </Card>
    );
}

// ── Gift suggestions ───────────────────────────────────────────────────────

function Suggestions({ onAdd, added }: { onAdd: (s: Suggestion) => void; added: Set<string> }) {
    const [categories, setCategories] = useState<string[]>([]);
    const [category, setCategory] = useState("");
    const [products, setProducts] = useState<Suggestion[] | null>(null);
    const [amazonOn, setAmazonOn] = useState(false);
    const [query, setQuery] = useState("");
    const [searched, setSearched] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const load = useCallback(async (cat: string) => {
        setLoading(true);
        setError("");
        setSearched("");
        try {
            const res = await authedFetch(`/api/registry/mine/suggestions${cat ? `?category=${encodeURIComponent(cat)}` : ""}`);
            const data = await res.json().catch(() => ({}));
            setCategories(data.categories || []);
            setAmazonOn(!!data.amazonEnabled);
            setProducts([...(data.picks || []), ...(data.amazon || [])]);
        } catch {
            setError("Suggestions aren't loading right now.");
            setProducts([]);
        } finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        load("");
    }, [load]);

    const search = async (e: React.FormEvent) => {
        e.preventDefault();
        const q = query.trim();
        if (!q) return load(category);
        setLoading(true);
        setError("");
        try {
            const res = await authedFetch(`/api/registry/mine/amazon/search?q=${encodeURIComponent(q)}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) setError(data.error || "Search isn't answering right now.");
            setProducts((data.items || []).map((i: Suggestion) => ({ ...i, checkedAt: data.checkedAt })));
            setSearched(q);
        } finally {
            setLoading(false);
        }
    };

    if (products !== null && products.length === 0 && !amazonOn && !category && !error) {
        return (
            <Card title="Gift suggestions" description="Hand-picked gifts you can add in one click.">
                <EmptyState icon={<Gift size={20} />} title="Suggestions are on the way" description="Meanwhile, add anything with Add a gift: paste a product link and we fill in the details." />
            </Card>
        );
    }

    return (
        <Card title="Gift suggestions" description="Add any of these to your registry in one click.">
            {amazonOn && (
                <form onSubmit={search} className="mb-3 flex gap-2">
                    <div className="relative flex-1">
                        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <TextInput value={query} placeholder="Search gifts: dutch oven, towels, espresso…" onChange={(e) => setQuery(e.target.value)} className="pl-9" />
                    </div>
                    <Button type="submit" disabled={loading}>
                        Search
                    </Button>
                </form>
            )}
            <div className="flex flex-wrap gap-2">
                {["", ...categories].map((c) => (
                    <button
                        key={c || "all"}
                        type="button"
                        aria-pressed={!searched && category === c}
                        onClick={() => {
                            setCategory(c);
                            setQuery("");
                            load(c);
                        }}
                        className={`rounded-full border px-3 py-1 text-sm transition ${!searched && category === c ? "border-brand bg-brand-soft text-brand" : "bg-card hover:border-brand/50 hover:text-brand"}`}
                    >
                        {c || "Popular"}
                    </button>
                ))}
            </div>
            {searched && <p className="mt-4 text-sm text-muted-foreground">Results for “{searched}”</p>}
            {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
            {loading && products === null ? (
                <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 size={16} className="animate-spin" /> Loading suggestions…
                </p>
            ) : (
                <ul className={`mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
                    {(products || []).map((p) => {
                        const isAdded = added.has(p.url);
                        return (
                            <li key={p.id || p.asin || p.url} className="flex flex-col rounded-xl border p-3">
                                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-white">
                                    {p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" /> : <Gift className="text-muted-foreground" />}
                                </div>
                                <p className="mt-2 line-clamp-2 text-sm font-medium text-foreground" title={p.title}>
                                    {p.title}
                                </p>
                                <p className="text-sm text-muted-foreground">{[p.price != null ? formatPrice(p.price) : "", p.store].filter(Boolean).join(" · ")}</p>
                                <Button className="mt-3" size="sm" variant={isAdded ? "outline" : "default"} disabled={isAdded} onClick={() => onAdd(p)}>
                                    {isAdded ? "Added" : <><Plus /> Add to registry</>}
                                </Button>
                            </li>
                        );
                    })}
                    {!loading && products && products.length === 0 && <li className="text-sm text-muted-foreground">Nothing here yet. Try another category.</li>}
                </ul>
            )}
            {amazonOn && <p className="mt-6 text-xs text-muted-foreground">As an Amazon Associate, WedDesigner earns from qualifying purchases.</p>}
        </Card>
    );
}

// ── Who gave what ──────────────────────────────────────────────────────────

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
        <Card title="Who's given what" description="For your thank-you notes. Only you and your creators see names." padded={claims.length === 0}>
            {claims.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing yet. When guests buy a gift or give to a fund, it shows up here.</p>
            ) : (
                <ul className="divide-y">
                    {claims.map((c) => (
                        <li key={c.id} className="flex items-start gap-4 px-5 py-3 sm:px-6">
                            <div className="min-w-0 flex-1">
                                <p className="text-foreground">
                                    <span className="font-medium">{c.name}</span> · {c.itemTitle}
                                    {c.quantity > 1 ? ` ×${c.quantity}` : ""}
                                    {c.amount ? ` · ${formatPrice(c.amount)}${c.method === "card" ? " by card" : ""}` : ""}
                                </p>
                                {c.refunded && (
                                    <p className="text-sm font-medium text-destructive">
                                        Refunded{c.refundedAmount ? ` ${formatPrice(c.refundedAmount)}` : ""} · no longer counted
                                    </p>
                                )}
                                {c.note && <p className="text-sm text-muted-foreground">“{c.note}”</p>}
                                <p className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p>
                            </div>
                            {/* A card gift is real money: it's refunded from the payouts page, not undone here. */}
                            {c.method !== "card" && (
                                <IconButton label="Undo this mark" onClick={() => undo(c)} disabled={busy === c.id}>
                                    <Undo2 size={15} />
                                </IconButton>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}
