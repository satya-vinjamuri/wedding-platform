import Link from "next/link";
import {
    ArrowRight,
    BedDouble,
    CalendarDays,
    Check,
    Gift,
    HeartHandshake,
    Lock,
    MailCheck,
    MapPin,
    Palette,
    Smartphone,
    Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import SiteHeader from "@/components/marketing/SiteHeader";
import { Eyebrow, FeatureCard, PhoneShot, Section, SectionHeading } from "@/components/marketing/ui";

const SCHEDULE = [
    { day: "Thu", name: "Mehndi", time: "2:00 PM", place: "Sharma family home", who: "Priya's side", dot: "bg-[#d98aa6]" },
    { day: "Fri", name: "Sangeet", time: "7:00 PM", place: "Silverado Resort", who: "Everyone", dot: "bg-brand" },
    { day: "Sat", name: "Wedding ceremony", time: "4:00 PM", place: "Meadowood Napa Valley", who: "Everyone", dot: "bg-brand" },
    { day: "Sat", name: "Reception", time: "6:30 PM", place: "Meadowood Napa Valley", who: "Everyone", dot: "bg-brand" },
];

const STEPS = [
    { title: "Tell us the basics", body: "Your names, the date and a wedding code. It takes about a minute." },
    { title: "Add your details", body: "Events, wedding party, hotels, registry and FAQs, one clear step at a time." },
    { title: "Share one code", body: "Guests open your website or the app with the same code, and RSVP to each event." },
];

export default function HomePage() {
    return (
        <div className="font-sans">
            <SiteHeader />

            {/* Hero */}
            <section className="relative overflow-hidden px-5 pb-20 pt-12 sm:px-8 sm:pt-20">
                <div
                    aria-hidden
                    className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-brand-soft blur-3xl"
                />
                <div className="relative mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
                    <div>
                        <Eyebrow>Wedding website + guest app</Eyebrow>
                        <h1 className="mt-4 font-serif text-[2.75rem] leading-[1.05] tracking-tight text-foreground sm:text-6xl">
                            Every event, every guest, <span className="italic text-brand">one beautiful place.</span>
                        </h1>
                        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
                            Build your wedding website and a guest app together. Plan a weekend of events, collect RSVPs for each one,
                            and keep everyone in the loop. Edit any time; changes go live instantly.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <Button size="lg" asChild>
                                <Link href="/log-in">
                                    Start your wedding <ArrowRight />
                                </Link>
                            </Button>
                            <Button size="lg" variant="outline" asChild>
                                <Link href="/search">Find a couple</Link>
                            </Button>
                        </div>
                        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                            {["Free to start", "No design skills needed", "Website and app included"].map((t) => (
                                <li key={t} className="inline-flex items-center gap-1.5">
                                    <Check size={15} className="text-success" /> {t}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="relative mx-auto w-full max-w-[420px]">
                        <PhoneShot src="/assets/Image2.png" alt="A couple's save-the-date in the WedDesigner app" className="mx-auto w-[300px] sm:w-[340px]" />
                        <div className="absolute -left-2 top-[22%] w-56 rounded-2xl border bg-card p-4 shadow-xl sm:-left-10">
                            <p className="text-xs text-muted-foreground">RSVPs</p>
                            <p className="mt-1 font-serif text-2xl">128 attending</p>
                            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-muted">
                                <div className="w-[72%] bg-success" />
                                <div className="w-[8%] bg-destructive/60" />
                            </div>
                            <p className="mt-2 text-xs text-muted-foreground">72% replied · 3 days left</p>
                        </div>
                        <div className="absolute -right-2 bottom-[16%] w-60 rounded-2xl border bg-card p-4 shadow-xl sm:-right-8">
                            <div className="flex items-center gap-3">
                                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                                    <CalendarDays size={17} />
                                </span>
                                <div>
                                    <p className="text-sm font-medium">Sangeet</p>
                                    <p className="text-xs text-muted-foreground">Fri · 7:00 PM · Indian festive</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Everything in one place */}
            <Section className="bg-secondary/40">
                <SectionHeading
                    eyebrow="Everything in one place"
                    title="All the details guests ask you about"
                    description="Turn on the sections that fit your wedding. Each one is a simple step, and the site and app update together."
                />
                <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    <FeatureCard icon={<CalendarDays size={19} />} title="A schedule for the whole weekend">
                        Welcome dinner to farewell brunch, with times, places, dress codes and events just for one side of the family.
                    </FeatureCard>
                    <FeatureCard icon={<MailCheck size={19} />} title="RSVPs for each event">
                        Guests find their invitation with their name and phone and reply event by event. You see the numbers live.
                    </FeatureCard>
                    <FeatureCard icon={<Users size={19} />} title="Wedding party & family">
                        Introduce the people standing with you, with photos and roles, plus a section for parents and grandparents.
                    </FeatureCard>
                    <FeatureCard icon={<BedDouble size={19} />} title="Travel & stay">
                        Venues, hotels and room blocks, so out-of-town guests know where to go and where to sleep.
                    </FeatureCard>
                    <FeatureCard icon={<Gift size={19} />} title="Registry links">
                        Link every place you&apos;re registered, from stores to honeymoon funds.
                    </FeatureCard>
                    <FeatureCard icon={<Lock size={19} />} title="Private when you want it">
                        Add a guest password so only the people you invite can see your plans.
                    </FeatureCard>
                </div>
            </Section>

            {/* Multi-event */}
            <Section>
                <div className="grid items-center gap-14 lg:grid-cols-2">
                    <SectionHeading
                        align="left"
                        eyebrow="Made for multi-day weddings"
                        title="Four events, three venues, one schedule"
                        description="Add events for everyone or for one side only. Each event gets its own RSVP, and guests get a reminder in the app the day before."
                    />
                    <div className="rounded-2xl border bg-card shadow-card">
                        <div className="flex items-center justify-between border-b px-5 py-4">
                            <p className="font-medium">Wedding weekend</p>
                            <span className="text-xs text-muted-foreground">June 10 to 12</span>
                        </div>
                        <ol className="divide-y">
                            {SCHEDULE.map((e) => (
                                <li key={e.name} className="flex gap-4 px-5 py-4">
                                    <div className="w-16 shrink-0 text-sm">
                                        <p className="font-medium">{e.day}</p>
                                        <p className="text-muted-foreground">{e.time}</p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-medium">{e.name}</p>
                                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                                            <span className="inline-flex items-center gap-1.5">
                                                <span className={`h-2 w-2 rounded-full ${e.dot}`} /> {e.who}
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <MapPin size={12} /> {e.place}
                                            </span>
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            </Section>

            {/* Site + app */}
            <Section className="bg-secondary/40">
                <div className="grid items-center gap-14 lg:grid-cols-2">
                    <div className="order-2 flex justify-center gap-2 lg:order-1">
                        <PhoneShot src="/assets/rsvp_light.png" alt="RSVP lookup in the app" className="w-[48%] max-w-[260px] translate-y-6" />
                        <PhoneShot src="/assets/itinerary_light.png" alt="Wedding itinerary in the app" className="w-[48%] max-w-[260px]" />
                    </div>
                    <div className="order-1 lg:order-2">
                        <SectionHeading
                            align="left"
                            eyebrow="Website and app, together"
                            title="One wedding code opens both"
                            description="Guests who love their phones get the app; everyone else uses your website. Both show the same details, so nobody gets an outdated schedule."
                        />
                        <ul className="mt-6 space-y-3 text-sm">
                            {[
                                { icon: <Smartphone size={16} />, text: "A guest app with your schedule, RSVP and reminders" },
                                { icon: <Palette size={16} />, text: "Your colours and lettering on both" },
                                { icon: <HeartHandshake size={16} />, text: "Keep editing after you share. Changes go live right away" },
                            ].map(({ icon, text }) => (
                                <li key={text} className="flex items-center gap-3">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-brand shadow-xs">{icon}</span>
                                    {text}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </Section>

            {/* How it works */}
            <Section>
                <SectionHeading eyebrow="How it works" title="Ready to share in an afternoon" />
                <ol className="mt-14 grid gap-5 md:grid-cols-3">
                    {STEPS.map((s, i) => (
                        <li key={s.title} className="rounded-2xl border bg-card p-6 shadow-card">
                            <span className="font-serif text-3xl text-brand">{i + 1}</span>
                            <h3 className="mt-3 font-medium">{s.title}</h3>
                            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                        </li>
                    ))}
                </ol>
            </Section>

            {/* CTA */}
            <section className="px-5 pb-24 sm:px-8">
                <div className="mx-auto max-w-6xl overflow-hidden rounded-3xl bg-foreground px-6 py-14 text-center text-background sm:px-12">
                    <h2 className="font-serif text-3xl leading-tight sm:text-4xl">Start your wedding today</h2>
                    <p className="mx-auto mt-3 max-w-lg text-background/70">
                        It&apos;s free to start, and nothing is shared until you publish.
                    </p>
                    <div className="mt-8 flex flex-wrap justify-center gap-3">
                        <Button size="lg" variant="brand" asChild>
                            <Link href="/log-in">
                                Create your wedding <ArrowRight />
                            </Link>
                        </Button>
                        <Button size="lg" variant="ghost" className="text-background hover:bg-background/10 hover:text-background" asChild>
                            <Link href="/contact-us">Talk to us</Link>
                        </Button>
                    </div>
                </div>
            </section>
        </div>
    );
}
