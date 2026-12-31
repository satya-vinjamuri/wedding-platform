/* eslint-disable @next/next/no-img-element -- product pictures come from any store's own site */
"use client";

// The couple's WedDesigner registry on their site: each gift opens at its
// store, and guests mark what they bought so nobody doubles up.

import { useCallback, useEffect, useState } from "react";
import { Check, CreditCard, ExternalLink, Gift, X } from "lucide-react";
import FundIcon from "@/components/registry/FundIcon";
import type { RegistryItem } from "@/types/FormState";
import type { SiteTheme } from "@/lib/theme";
import { GIFT_AMOUNTS, feeToCover, formatPrice, fundPurpose, hostOf, isAmazonAssociateLink, purposeOf, shownPrice, stillWanted } from "@/lib/registry";

type Props = { weddingId: string; items: RegistryItem[]; theme: SiteTheme; cardStyle: React.CSSProperties; lineColor: string };

/** Who pays the card fee (CARD_FEE_PAYER on the backend). */
type FeePayer = "guest-choice" | "guest" | "couple";

export default function GiftRegistry({ weddingId, items, theme, cardStyle, lineColor }: Props) {
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [marking, setMarking] = useState<RegistryItem | null>(null);
    const [thanked, setThanked] = useState<string | null>(null);
    const [giving, setGiving] = useState<RegistryItem | null>(null);
    const [cardGifts, setCardGifts] = useState(false);
    const [minGift, setMinGift] = useState(5);
    const [maxGift, setMaxGift] = useState(10000);
    const [feePayer, setFeePayer] = useState<FeePayer>("guest-choice");
    const [paidThanks, setPaidThanks] = useState(false);

    // Back from paying by card.
    useEffect(() => {
        if (new URLSearchParams(window.location.search).get("gift") === "thanks") setPaidThanks(true);
    }, []);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/registry/w/${encodeURIComponent(weddingId)}/claims`, { cache: "no-store" });
            if (res.ok) {
                const data = await res.json();
                setCounts(data.counts || {});
                setCardGifts(!!data.cardGifts);
                if (data.minGift) setMinGift(data.minGift);
                if (data.maxGift) setMaxGift(data.maxGift);
                if (data.feePayer === "guest" || data.feePayer === "couple") setFeePayer(data.feePayer);
            }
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
            {paidThanks && (
                <p role="status" className="mx-auto mb-6 max-w-xl rounded-2xl border px-5 py-3 text-center" style={cardStyle}>
                    Thank you for your gift! The couple will see it with your note.
                </p>
            )}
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
                    if (isFund) {
                        const canCard = cardGifts;
                        return (
                            <li key={item.id} className="flex flex-col overflow-hidden rounded-2xl border" style={cardStyle}>
                                <div className="flex aspect-[4/3] flex-col items-center justify-center gap-3" style={{ backgroundColor: `color-mix(in srgb, ${theme.ink} 6%, transparent)` }}>
                                    <span className="flex h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: theme.ink, color: theme.bg }}>
                                        <FundIcon purpose={purposeOf(item)} size={28} />
                                    </span>
                                    <span className="text-xs font-semibold uppercase tracking-[0.2em] opacity-60">{fundPurpose(purposeOf(item)).label}</span>
                                </div>
                                <div className="flex flex-1 flex-col p-5">
                                    <p className="line-clamp-2 text-lg leading-snug" title={item.title}>
                                        {item.title}
                                    </p>
                                    {item.note && <p className="mt-2 text-sm opacity-80">{item.note}</p>}
                                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                                        {canCard && (
                                            <button type="button" onClick={() => setGiving(item)} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition hover:opacity-90" style={pill}>
                                                <CreditCard size={14} /> Give
                                            </button>
                                        )}
                                        {item.url && (
                                            <a
                                                href={item.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition hover:opacity-80"
                                                style={canCard ? outline : pill}
                                            >
                                                {canCard ? `Give with ${item.store || hostOf(item.url)}` : "Give"} <ExternalLink size={13} />
                                            </a>
                                        )}
                                        {!canCard && (
                                            <button type="button" onClick={() => setMarking(item)} className="rounded-full border px-4 py-2 text-sm font-semibold transition hover:opacity-80" style={outline}>
                                                I gave
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </li>
                        );
                    }
                    return (
                        <li key={item.id} className={`flex flex-col overflow-hidden rounded-2xl border ${done ? "opacity-60" : ""}`} style={cardStyle}>
                            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden" style={{ backgroundColor: `color-mix(in srgb, ${theme.ink} 6%, transparent)` }}>
                                {item.imageUrl ? (
                                    <img src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full bg-white object-contain" />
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

            {giving && (
                <GiveDialog weddingId={weddingId} item={giving} minGift={minGift} maxGift={maxGift} feePayer={feePayer} theme={theme} lineColor={lineColor} onClose={() => setGiving(null)} />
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

// A gift to a fund by card: amount, name, note, then Stripe's checkout.
function GiveDialog({
    weddingId,
    item,
    minGift,
    maxGift,
    feePayer,
    theme,
    lineColor,
    onClose,
}: {
    weddingId: string;
    item: RegistryItem;
    minGift: number;
    maxGift: number;
    feePayer: FeePayer;
    theme: SiteTheme;
    lineColor: string;
    onClose: () => void;
}) {
    const [amount, setAmount] = useState<number | null>(GIFT_AMOUNTS[1]);
    const [custom, setCustom] = useState("");
    const [name, setName] = useState("");
    const [note, setNote] = useState("");
    const [coverChoice, setCoverChoice] = useState(true);
    // WedDesigner's setting decides, unless it leaves it to the guest.
    const coverFees = feePayer === "guest" ? true : feePayer === "couple" ? false : coverChoice;
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);
    const gift = custom.trim() ? Number(custom.replace(/[^0-9.]/g, "")) : amount || 0;
    const fee = gift > 0 ? feeToCover(gift) : 0;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!Number.isFinite(gift) || gift < minGift) return setError(`Gifts start at ${formatPrice(minGift)}.`);
        if (gift > maxGift) return setError(`For gifts over ${formatPrice(maxGift)}, please contact the couple.`);
        if (!name.trim()) return setError("Add your name so the couple knows who to thank.");
        setSending(true);
        setError("");
        try {
            const res = await fetch(`/api/registry/w/${encodeURIComponent(weddingId)}/contribute`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ itemId: item.id, amount: gift, coverFees, name, note }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.url) {
                setSending(false);
                return setError(data.error || "That didn't go through. Please try again.");
            }
            window.location.href = data.url;
        } catch {
            setSending(false);
            setError("That didn't go through. Please try again.");
        }
    };

    const field = "w-full rounded-xl border bg-white/80 px-3 py-2.5 text-[#1f1a17] outline-none focus:ring-2";
    const chip = (on: boolean) => ({ borderColor: on ? theme.ink : lineColor, backgroundColor: on ? theme.ink : "transparent", color: on ? theme.bg : theme.ink });

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
            <form
                role="dialog"
                aria-modal="true"
                aria-label={`Give to ${item.title}`}
                onSubmit={submit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-3xl p-6 font-sans shadow-xl"
                style={{ backgroundColor: theme.bg, color: theme.ink }}
            >
                <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: theme.ink, color: theme.bg }}>
                            <FundIcon purpose={purposeOf(item)} size={20} />
                        </span>
                        <h2 className="text-2xl" style={{ fontFamily: theme.font }}>
                            {item.title}
                        </h2>
                    </div>
                    <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1 opacity-60 hover:opacity-100">
                        <X size={18} />
                    </button>
                </div>
                <fieldset className="mt-5">
                    <legend className="text-sm font-medium">Your gift</legend>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                        {GIFT_AMOUNTS.map((a) => (
                            <button
                                key={a}
                                type="button"
                                aria-pressed={!custom && amount === a}
                                onClick={() => {
                                    setAmount(a);
                                    setCustom("");
                                }}
                                className="rounded-xl border py-2.5 text-sm font-semibold transition"
                                style={chip(!custom && amount === a)}
                            >
                                {formatPrice(a)}
                            </button>
                        ))}
                    </div>
                    <input
                        className={`${field} mt-2`}
                        style={{ borderColor: lineColor }}
                        inputMode="decimal"
                        placeholder="Other amount"
                        aria-label="Other amount"
                        value={custom}
                        onChange={(e) => setCustom(e.target.value)}
                    />
                </fieldset>
                <label className="mt-4 block text-sm font-medium">
                    Your name
                    <input className={`${field} mt-1.5`} style={{ borderColor: lineColor }} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
                </label>
                <label className="mt-4 block text-sm font-medium">
                    A note for the couple <span className="font-normal opacity-60">(optional)</span>
                    <textarea className={`${field} mt-1.5`} style={{ borderColor: lineColor }} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={450} />
                </label>
                {feePayer === "guest-choice" ? (
                    <label className="mt-4 flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-0.5" checked={coverChoice} onChange={(e) => setCoverChoice(e.target.checked)} />
                        <span>
                            Add {formatPrice(fee)} to cover the card fee, so the couple gets the full {formatPrice(gift > 0 ? gift : 0)}
                        </span>
                    </label>
                ) : feePayer === "guest" && gift > 0 ? (
                    <p className="mt-4 text-sm opacity-80">
                        Includes {formatPrice(fee)} for the card fee, so the couple gets the full {formatPrice(gift)}.
                    </p>
                ) : null}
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
                    {sending ? "Opening secure checkout…" : `Give ${formatPrice((gift > 0 ? gift : 0) + (coverFees ? fee : 0))}`}
                </button>
                <p className="mt-3 text-center text-xs opacity-60">Paid securely through Stripe. Your card details never reach WedDesigner.</p>
            </form>
        </div>
    );
}
