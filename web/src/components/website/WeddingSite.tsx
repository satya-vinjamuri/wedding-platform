/* eslint-disable @next/next/no-img-element -- photos are Firebase Storage URLs */
"use client";

// The published wedding site, in the couple's colours and typeface. Home is
// just the welcome (names, date, photo); story, schedule, RSVP and the rest
// each have their own page, reached from the menu.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlus, ExternalLink, Mail, MapPin, Phone, Shirt } from "lucide-react";
import { format, parseISO, isValid, differenceInCalendarDays } from "date-fns";
import type { PublicWedding } from "@/lib/publicWedding";
import type { SiteTheme } from "@/lib/theme";
import type { EventDetails } from "@/types/FormState";
import { sitePages, sitePath, type SitePageId } from "@/lib/sitePages";
import { faqQuestion } from "@/lib/faq";
import { mapsUrl } from "@/lib/googlePlaces";
import WeddingParty from "./WeddingParty";
import RSVP from "./RSVP";
import GiftRegistry from "./GiftRegistry";

const parseDay = (date: string) => {
    const d = date ? parseISO(date) : null;
    return d && isValid(d) ? d : null;
};

const timeLabel = (t: string) => {
    if (!t || !t.includes(":")) return "";
    const [h, m] = t.split(":").map(Number);
    if (isNaN(h)) return "";
    const d = new Date(2000, 0, 1, h, m || 0);
    return format(d, m ? "h:mm a" : "h a");
};


const ensureUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
const hostOf = (url: string) => {
    try {
        return new URL(ensureUrl(url)).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
};

// Lines of free text with any web addresses turned into links.
function RichLines({ text }: { text: string }) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    return (
        <>
            {lines.map((line, i) => (
                <p key={i} className={i === 0 ? "text-lg font-semibold" : "mt-1 opacity-80"}>
                    {line.split(/(https?:\/\/\S+|www\.\S+)/g).map((part, j) =>
                        /^(https?:\/\/|www\.)/.test(part) ? (
                            <a key={j} href={ensureUrl(part)} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-4">
                                {hostOf(part)}
                            </a>
                        ) : (
                            <span key={j}>{part}</span>
                        )
                    )}
                </p>
            ))}
        </>
    );
}

// .ics file for one event, in the guest's local time.
function downloadIcs(event: EventDetails) {
    const day = event.date.replace(/-/g, "");
    const t = (v: string) => (v ? `T${v.replace(":", "")}00` : "");
    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//WedDesigner//Wedding//EN",
        "BEGIN:VEVENT",
        `UID:${event.id}@weddesigner`,
        `SUMMARY:${event.name}`,
        event.startTime ? `DTSTART:${day}${t(event.startTime)}` : `DTSTART;VALUE=DATE:${day}`,
        event.endTime && event.startTime ? `DTEND:${day}${t(event.endTime)}` : "",
        event.location ? `LOCATION:${event.location.replace(/[,;]/g, (c) => `\\${c}`)}` : "",
        event.place ? `GEO:${event.place.lat};${event.place.lng}` : "",
        event.dressCode ? `DESCRIPTION:Dress code: ${event.dressCode}` : "",
        "END:VEVENT",
        "END:VCALENDAR",
    ].filter(Boolean);
    const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.name.replace(/[^\w-]+/g, "_") || "event"}.ics`;
    a.click();
    URL.revokeObjectURL(url);
}

function DaysToGo({ date }: { date: string }) {
    // Worked out after mount so the server and browser agree on the first render.
    const [days, setDays] = useState<number | null>(null);
    useEffect(() => {
        const d = parseDay(date);
        if (d) setDays(differenceInCalendarDays(d, new Date()));
    }, [date]);
    if (days === null) return null;
    const label = days > 1 ? `${days} days to go` : days === 1 ? "Tomorrow!" : days === 0 ? "Today's the day!" : "Just married";
    return <p className="mt-6 font-sans text-xs font-semibold uppercase tracking-[0.3em] opacity-70">{label}</p>;
}

function Section({ id, eyebrow, title, children, font }: { id: string; eyebrow: string; title: string; children: React.ReactNode; font: string }) {
    return (
        <section id={id} className="px-5 pb-16 pt-12 sm:pb-20 sm:pt-16">
            <div className="mx-auto max-w-4xl">
                <header className="mb-10 text-center">
                    <p className="font-sans text-xs font-semibold uppercase tracking-[0.3em] opacity-60">{eyebrow}</p>
                    <h1 className="mt-3 text-4xl sm:text-5xl" style={{ fontFamily: font }}>
                        {title}
                    </h1>
                </header>
                {children}
            </div>
        </section>
    );
}

export default function WeddingSite({ wedding: w, theme, page = "home" }: { wedding: PublicWedding; theme: SiteTheme; page?: SitePageId }) {
    const card = theme.dark ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.6)";
    const line = `color-mix(in srgb, ${theme.ink} 16%, transparent)`;
    const cardStyle = { backgroundColor: card, borderColor: line };

    const day = parseDay(w.weddingDate);
    const names = [w.brideName, w.groomName].filter((n) => n.trim());
    const party = w.weddingParty;
    const travel = w.travel;

    const events = [...w.events].sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
    const days = events.reduce<{ date: string; events: EventDetails[] }[]>((acc, e) => {
        const last = acc[acc.length - 1];
        if (last && last.date === e.date) last.events.push(e);
        else acc.push({ date: e.date, events: [e] });
        return acc;
    }, []);

    const nav = sitePages(w);
    const show = (id: SitePageId) => page === id && (id === "home" || nav.some((p) => p.id === id));
    // On a phone the menu scrolls sideways: bring the current page's link into view.
    const menuRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        menuRef.current?.querySelector<HTMLElement>("[aria-current=page]:not(:first-child)")?.scrollIntoView({ block: "nearest", inline: "center" });
    }, [page]);
    const linkClass = (id: SitePageId) =>
        `shrink-0 underline-offset-[6px] transition hover:opacity-100 ${page === id ? "font-semibold underline opacity-100" : "opacity-75"}`;

    const deadline = parseDay(w.rsvp.deadline);

    return (
        <main data-wedding-site className="min-h-screen font-sans" style={{ backgroundColor: theme.bg, color: theme.ink }}>
            {nav.length > 0 && (
                <nav
                    className="sticky top-0 z-30 border-b backdrop-blur"
                    style={{ backgroundColor: `color-mix(in srgb, ${theme.bg} 85%, transparent)`, borderColor: line }}
                    aria-label="Sections"
                >
                    <div
                        ref={menuRef}
                        className="mx-auto flex max-w-5xl items-center gap-6 overflow-x-auto px-5 py-3 text-sm [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] sm:[mask-image:none]"
                    >
                        <Link
                            href={sitePath(w.slug)}
                            aria-current={page === "home" ? "page" : undefined}
                            className="shrink-0 text-lg"
                            style={{ fontFamily: theme.font }}
                        >
                            {names.map((n) => n.trim().split(/\s+/)[0]).join(" & ") || "Home"}
                        </Link>
                        <span className="flex-1" />
                        <Link href={sitePath(w.slug)} aria-current={page === "home" ? "page" : undefined} className={linkClass("home")}>
                            Home
                        </Link>
                        {nav.map((item) => (
                            <Link
                                key={item.id}
                                href={sitePath(w.slug, item.id)}
                                aria-current={page === item.id ? "page" : undefined}
                                className={linkClass(item.id)}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </div>
                </nav>
            )}

            {show("home") && (
                <header id="home" className="px-5 pb-16 pt-16 text-center sm:pt-24">
                    <p className="text-xs font-semibold uppercase tracking-[0.35em] opacity-60">We&rsquo;re getting married</p>
                    <h1 className="mx-auto mt-5 max-w-4xl text-5xl leading-[1.05] sm:text-7xl" style={{ fontFamily: theme.font }}>
                        {names.length === 2 ? (
                            <>
                                {names[0]} <span className="opacity-60">&amp;</span> {names[1]}
                            </>
                        ) : (
                            names[0] || "Our wedding"
                        )}
                    </h1>
                    <p className="mt-6 text-base sm:text-lg">
                        {[day ? format(day, "EEEE, MMMM d, yyyy") : "", w.weddingLocation].filter(Boolean).join(" · ")}
                    </p>
                    {w.showCountdown && day && <DaysToGo date={w.weddingDate} />}
                    {w.rsvp.enabled && (
                        <Link
                            href={sitePath(w.slug, "rsvp")}
                            className="mt-8 inline-block rounded-full px-7 py-3 text-sm font-semibold transition hover:opacity-90"
                            style={{ backgroundColor: theme.ink, color: theme.bg }}
                        >
                            RSVP
                        </Link>
                    )}
                    {w.photoUrl && (
                        <div className="mx-auto mt-12 max-w-4xl overflow-hidden rounded-3xl shadow-xl">
                            <img src={w.photoUrl} alt={names.join(" and ")} className="max-h-[70vh] w-full object-cover" />
                        </div>
                    )}
                </header>
            )}

            {show("story") && (
                <Section id="story" eyebrow="How we got here" title="Our story" font={theme.font}>
                    <div className="space-y-14">
                        {w.story.map((s, i) => (
                            <article key={i} className={`grid items-center gap-8 ${s.imageUrl ? "md:grid-cols-2" : ""}`}>
                                {s.imageUrl && (
                                    <img
                                        src={s.imageUrl}
                                        alt={s.title}
                                        loading="lazy"
                                        className={`aspect-[4/3] w-full rounded-2xl object-cover shadow-md ${i % 2 ? "md:order-2" : ""}`}
                                    />
                                )}
                                <div className={s.imageUrl ? "" : "mx-auto max-w-2xl text-center"}>
                                    {s.title && (
                                        <h3 className="text-3xl" style={{ fontFamily: theme.font }}>
                                            {s.title}
                                        </h3>
                                    )}
                                    <p className="mt-3 whitespace-pre-line text-base leading-relaxed opacity-85">{s.paragraph}</p>
                                </div>
                            </article>
                        ))}
                    </div>
                </Section>
            )}

            {show("schedule") && (
                <Section id="schedule" eyebrow="Join us" title="Schedule" font={theme.font}>
                    <div className="space-y-10">
                        {days.map(({ date, events: list }) => {
                            const d = parseDay(date);
                            return (
                                <div key={date || "tbd"}>
                                    <p className="mb-4 text-center text-sm font-semibold uppercase tracking-[0.2em] opacity-70">
                                        {d ? format(d, "EEEE, MMMM d") : "Date to be announced"}
                                    </p>
                                    <div className="space-y-4">
                                        {list.map((e) => {
                                            const time = [timeLabel(e.startTime), timeLabel(e.endTime)].filter(Boolean).join(" – ");
                                            return (
                                                <div key={e.id} className="rounded-2xl border p-5 sm:flex sm:items-start sm:gap-6 sm:p-6" style={cardStyle}>
                                                    <p className="shrink-0 text-sm font-semibold opacity-80 sm:w-40">{time || "Time TBA"}</p>
                                                    <div className="mt-1 min-w-0 flex-1 sm:mt-0">
                                                        <h3 className="text-2xl" style={{ fontFamily: theme.font }}>
                                                            {e.name}
                                                        </h3>
                                                        <div className="mt-2 space-y-1 text-sm opacity-85">
                                                            {e.location && (
                                                                <a
                                                                    href={mapsUrl(e.location, e.place)}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="flex items-start gap-2 underline-offset-4 hover:underline"
                                                                >
                                                                    <MapPin size={15} className="mt-0.5 shrink-0" /> {e.location}
                                                                </a>
                                                            )}
                                                            {e.dressCode && (
                                                                <p className="flex items-start gap-2">
                                                                    <Shirt size={15} className="mt-0.5 shrink-0" /> {e.dressCode}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {e.date && (
                                                        <button
                                                            type="button"
                                                            onClick={() => downloadIcs(e)}
                                                            className="mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition hover:opacity-80 sm:mt-0"
                                                            style={{ borderColor: line }}
                                                        >
                                                            <CalendarPlus size={14} /> Add to calendar
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Section>
            )}

            {show("party") && party && (
                <Section id="party" eyebrow="The people beside us" title="Wedding party" font={theme.font}>
                    <WeddingParty brideName={w.brideName} groomName={w.groomName} weddingParty={party} font={theme.font} lineColor={line} />
                </Section>
            )}

            {show("travel") && travel && (
                <Section id="travel" eyebrow="Getting there" title="Travel & stay" font={theme.font}>
                    <div className="grid gap-10 md:grid-cols-2">
                        {[
                            { title: "Venues", items: travel.venues },
                            { title: "Where to stay", items: travel.hotels },
                        ]
                            .filter((g) => g.items.length > 0)
                            .map((g) => (
                                <div key={g.title} className={travel.venues.length && travel.hotels.length ? "" : "md:col-span-2"}>
                                    <h3 className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] opacity-70">{g.title}</h3>
                                    <div className="space-y-4">
                                        {g.items.map(({ text, place }, i) => (
                                            <div key={i} className="rounded-2xl border p-5" style={cardStyle}>
                                                <RichLines text={text} />
                                                {place && (
                                                    <a
                                                        href={mapsUrl(place.name, place)}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="mt-3 inline-block text-sm underline underline-offset-4 opacity-80 hover:opacity-100"
                                                    >
                                                        Map & directions
                                                    </a>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                    </div>
                </Section>
            )}

            {show("registry") && (
                <Section id="registry" eyebrow="With gratitude" title="Registry" font={theme.font}>
                    {w.registryItems.length > 0 && (
                        <GiftRegistry weddingId={w.id} items={w.registryItems} theme={theme} cardStyle={cardStyle} lineColor={line} />
                    )}
                    {w.registries.length > 0 && (
                        <div className={w.registryItems.length > 0 ? "mt-14" : ""}>
                            {w.registryItems.length > 0 && (
                                <p className="mb-5 text-center font-sans text-xs font-semibold uppercase tracking-[0.3em] opacity-60">We&apos;re also registered at</p>
                            )}
                            <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-4">
                                {w.registries.map((r, i) => (
                                    <a
                                        key={i}
                                        href={ensureUrl(r.url)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group flex w-full items-center justify-between gap-4 rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:shadow-md sm:w-[calc(50%-0.5rem)]"
                                        style={cardStyle}
                                    >
                                        <span className="min-w-0">
                                            <span className="block truncate text-xl" style={{ fontFamily: theme.font }}>
                                                {r.label || hostOf(r.url)}
                                            </span>
                                            <span className="block truncate text-sm opacity-70">{hostOf(r.url)}</span>
                                        </span>
                                        <ExternalLink size={18} className="shrink-0 opacity-60 transition group-hover:opacity-100" />
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}
                </Section>
            )}

            {show("rsvp") && (
                <Section id="rsvp" eyebrow={deadline ? `Kindly reply by ${format(deadline, "MMMM d")}` : "Kindly reply"} title="RSVP" font={theme.font}>
                    <RSVP weddingId={w.id} />
                </Section>
            )}

            {show("faqs") && (
                <Section id="faqs" eyebrow="Good to know" title="Questions & answers" font={theme.font}>
                    <div className="mx-auto max-w-3xl space-y-3">
                        {w.faqs.map((f, i) => (
                            <details key={i} className="group rounded-2xl border p-5 [&_summary::-webkit-details-marker]:hidden" style={cardStyle}>
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium">
                                    {faqQuestion(f)}
                                    <span className="text-2xl leading-none opacity-60 transition group-open:rotate-45">+</span>
                                </summary>
                                <p className="mt-3 whitespace-pre-line leading-relaxed opacity-85">{f.answer}</p>
                            </details>
                        ))}
                    </div>
                    {w.contacts.length > 0 && (
                        <div className="mx-auto mt-12 max-w-3xl">
                            <h3 className="mb-4 text-center text-sm font-semibold uppercase tracking-[0.2em] opacity-70">Still have a question? Reach out</h3>
                            <div className="flex flex-wrap justify-center gap-4">
                                {w.contacts.map((c, i) => (
                                    <div key={i} className="w-full rounded-2xl border p-5 sm:w-[calc(50%-0.5rem)]" style={cardStyle}>
                                        <p className="text-lg font-semibold">{c.name}</p>
                                        <div className="mt-2 space-y-1 text-sm">
                                            {c.phone && (
                                                <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-2 opacity-85 hover:underline">
                                                    <Phone size={14} /> {c.phone}
                                                </a>
                                            )}
                                            {c.email && (
                                                <a href={`mailto:${c.email}`} className="flex items-center gap-2 break-all opacity-85 hover:underline">
                                                    <Mail size={14} /> {c.email}
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </Section>
            )}

            <footer className="border-t px-5 py-10 text-center text-sm" style={{ borderColor: line }}>
                <p className="text-2xl" style={{ fontFamily: theme.font }}>
                    {names.map((n) => n.trim().split(/\s+/)[0]).join(" & ")}
                </p>
                {day && <p className="mt-1 opacity-70">{format(day, "MMMM d, yyyy")}</p>}
                <p className="mt-6 text-xs opacity-60">
                    Made with{" "}
                    <Link href="/" className="underline underline-offset-4">
                        WedDesigner
                    </Link>
                </p>
            </footer>
        </main>
    );
}
