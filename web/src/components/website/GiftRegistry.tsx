/* eslint-disable @next/next/no-img-element -- product pictures come from any store's own site */
"use client";

// The couple's WedDesigner registry on their site: each gift opens at its
// store, and guests mark what they bought so nobody doubles up.

import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, Gift, HandCoins, X } from "lucide-react";
import type { RegistryItem } from "@/types/FormState";
import type { SiteTheme } from "@/lib/theme";
import { formatPrice, hostOf, isAmazonAssociateLink, shownPrice, stillWanted } from "@/lib/registry";

type Props = { weddingId: string; items: RegistryItem[]; theme: SiteTheme; cardStyle: React.CSSProperties; lineColor: string };

export default function GiftRegistry({ weddingId, items, theme, cardStyle, lineColor }: Props) {
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [marking, setMarking] = useState<RegistryItem | null>(null);
    const [thanked, setThanked] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/registry/w/${encodeURIComponent(weddingId)}/claims`, { cache: "no-store" });
            if (res.ok) setCounts((await res.json()).counts || {});
        } catch {
            /* the gifts still show; only "bought" marks are missing */
        }
    }, [weddingId]);
    useEffect(() => {
        load();
    }, [load]);

    // Gifts still needed first, then funds, then what's already bought.
    const sorted = [...items].sort((a, b) => rank(a, counts) - rank(b, counts));
    const pill = { backgroundColor: theme.ink, color: theme.bg };
    const outline = { borderColor: lineColor, color: theme.ink };

    return (
        <>
            {thanked && (
                <p role="status" className="mx-auto mb-6 max-w-xl rounded-2xl border px-5 py-3 text-center" style={cardStyle}>
                    Thank you! We&apos;ve marked <strong>{thanked}</strong> as bought.
                </p>
            )}
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {sorted.map((item) => {
                    const bought = counts[item.id] || 0;
                    const left = stillWanted(item, bought);
                    const done = left === 0;
                    const isFund = item.kind === "fund";
                    const price = shownPrice(item);
                    return (
                        <li key={item.id} className={`flex flex-col overflow-hidden rounded-2xl border ${done ? "opacity-60" : ""}`} style={cardStyle}>
                            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden" style={{ backgroundColor: `color-mix(in srgb, ${theme.ink} 6%, transparent)` }}>
                                {item.imageUrl ? (
                                    <img src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full bg-white object-contain" />
                                ) : isFund ? (
                                    <HandCoins size={36} className="opacity-50" />
                                ) : (
                                    <Gift size={36} className="opacity-50" />
                                )}
                                {done && (
                                    <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold" style={pill}>
                                        <Check size={12} /> Bought
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-1 flex-col p-5">
                                <p className="line-clamp-2 text-lg leading-snug" title={item.title}>{item.title}</p>
                                <p className="mt-1 text-sm opacity-70">
                                    {[price != null ? (isFund ? `Suggested ${formatPrice(price)}` : formatPrice(price)) : "", item.store || hostOf(item.url)]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </p>
                                {item.note && <p className="mt-2 text-sm opacity-80">{item.note}</p>}
                                {!isFund && !done && item.quantity > 1 && (
                                    <p className="mt-2 text-xs font-semibold uppercase tracking-[0.15em] opacity-60">
                                        {left} of {item.quantity} still needed
                                    </p>
                                )}
                                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                                    {!done && (
                                        <>
                                            <a
                                                href={item.url}
                                                target="_blank"
                                                rel={isAmazonAssociateLink(item.url) ? "noopener noreferrer sponsored" : "noopener noreferrer"}
                                                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition hover:opacity-90"
                                                style={pill}
                                            >
                                                {isFund ? "Give" : "Buy"} <ExternalLink size={13} />
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => setMarking(item)}
                                                className="rounded-full border px-4 py-2 text-sm font-semibold transition hover:opacity-80"
                                                style={outline}
                                            >
                                                {isFund ? "I gave" : "I bought this"}
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {items.some((i) => isAmazonAssociateLink(i.url)) && (
                <p className="mt-6 text-center text-xs opacity-60">As an Amazon Associate, WedDesigner earns from qualifying purchases.</p>
            )}

            {marking && (
                <MarkDialog
                    weddingId={weddingId}
                    item={marking}
                    left={stillWanted(marking, counts[marking.id] || 0)}
                    theme={theme}
                    lineColor={lineColor}
                    onClose={() => setMarking(null)}
                    onDone={(title) => {
                        setMarking(null);
                        setThanked(title);
                        load();
                    }}
                />
            )}
        </>
    );
}

function rank(item: RegistryItem, counts: Record<string, number>) {
    if (stillWanted(item, counts[item.id] || 0) === 0) return 2;
    return item.kind === "fund" ? 1 : 0;
}

function MarkDialog({
    weddingId,
    item,
    left,
    theme,
    lineColor,
    onClose,
    onDone,
}: {
    weddingId: string;
    item: RegistryItem;
    left: number;
    theme: SiteTheme;
    lineColor: string;
    onClose: () => void;
    onDone: (title: string) => void;
}) {
    const [name, setName] = useState("");
    const [note, setNote] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);
    const isFund = item.kind === "fund";
    const max = Number.isFinite(left) ? Math.min(left, 20) : 1;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return setError("Add your name so the couple knows who to thank.");
        setSending(true);
        setError("");
        try {
            const res = await fetch(`/api/registry/w/${encodeURIComponent(weddingId)}/claim`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ itemId: item.id, name, note, quantity }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return setError(data.error || "That didn't go through. Please try again.");
            onDone(item.title);
        } catch {
            setError("That didn't go through. Please try again.");
        } finally {
            setSending(false);
        }
    };

    const field = "w-full rounded-xl border bg-white/80 px-3 py-2.5 text-[#1f1a17] outline-none focus:ring-2";

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
            <form
                role="dialog"
                aria-modal="true"
                aria-label={isFund ? `I gave to ${item.title}` : `I bought ${item.title}`}
                onSubmit={submit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-3xl p-6 font-sans shadow-xl"
                style={{ backgroundColor: theme.bg, color: theme.ink }}
            >
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.25em] opacity-60">{isFund ? "Thank you for giving" : "Thank you"}</p>
                        <h2 className="mt-2 text-2xl" style={{ fontFamily: theme.font }}>
                            {item.title}
                        </h2>
                    </div>
                    <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1 opacity-60 hover:opacity-100">
                        <X size={18} />
                    </button>
                </div>
                <p className="mt-3 text-sm opacity-80">
                    {isFund
                        ? "Let the couple know you gave, so they can thank you."
                        : "Bought it at the store? Mark it here so nobody else buys the same gift. Only the couple sees your name."}
                </p>
                <label className="mt-5 block text-sm font-medium">
                    Your name
                    <input className={`${field} mt-1.5`} style={{ borderColor: lineColor }} value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={80} />
                </label>
                {!isFund && max > 1 && (
                    <label className="mt-4 block text-sm font-medium">
                        How many?
                        <select className={`${field} mt-1.5`} style={{ borderColor: lineColor }} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
                            {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                                <option key={n} value={n}>
                                    {n}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <label className="mt-4 block text-sm font-medium">
                    A note for the couple <span className="font-normal opacity-60">(optional)</span>
                    <textarea className={`${field} mt-1.5`} style={{ borderColor: lineColor }} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
                </label>
                {error && (
                    <p role="alert" className="mt-3 text-sm font-medium text-[#C2413A]">
                        {error}
                    </p>
                )}
                <button
                    type="submit"
                    disabled={sending}
                    className="mt-5 w-full rounded-full px-5 py-3 font-semibold transition hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: theme.ink, color: theme.bg }}
                >
                    {sending ? "Saving…" : isFund ? "Mark as given" : "Mark as bought"}
                </button>
            </form>
        </div>
    );
}
