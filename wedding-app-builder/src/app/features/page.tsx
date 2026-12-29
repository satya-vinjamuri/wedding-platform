import Link from "next/link";
import {
    ArrowRight,
    BedDouble,
    Bell,
    BookHeart,
    CalendarDays,
    Eye,
    Gift,
    KeyRound,
    ListChecks,
    Lock,
    MailCheck,
    MessageCircleQuestion,
    Palette,
    Rocket,
    Smartphone,
    Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import SiteHeader from "@/components/marketing/SiteHeader";
import { FeatureCard, PhoneShot, Section, SectionHeading } from "@/components/marketing/ui";

const GROUPS = [
    {
        eyebrow: "Build",
        title: "Everything your guests need to know",
        items: [
            { icon: <CalendarDays size={19} />, title: "Schedule", body: "Every event with time, place and dress code, including events for just one side of the family." },
            { icon: <BookHeart size={19} />, title: "Home page & story", body: "A welcome photo, a countdown and your story told in short chapters." },
            { icon: <Users size={19} />, title: "Wedding party & family", body: "Photos, roles and how you know them, with family shown in its own section." },
            { icon: <BedDouble size={19} />, title: "Travel & stay", body: "Venues, hotels, room-block codes and booking deadlines." },
            { icon: <Gift size={19} />, title: "Registry", body: "Links to every registry and fund, opened straight from your site and the app." },
            { icon: <MessageCircleQuestion size={19} />, title: "FAQs & contacts", body: "Answers to the usual questions and who to call on the day." },
        ],
    },
    {
        eyebrow: "Guests",
        title: "RSVPs that keep up with a multi-day wedding",
        items: [
            { icon: <MailCheck size={19} />, title: "RSVP by event", body: "Guests find their invitation with their name and phone and reply to each event they're invited to." },
            { icon: <ListChecks size={19} />, title: "Live guest list", body: "Totals, replies per event, search and filters. Import or export a spreadsheet any time." },
            { icon: <Bell size={19} />, title: "Reminders", body: "Weekly RSVP nudges until your deadline and a reminder before each event, sent through the app." },
        ],
    },
    {
        eyebrow: "Share",
        title: "Make it yours, then share one code",
        items: [
            { icon: <Palette size={19} />, title: "Your look", body: "Palettes, lettering and colours with a live preview as you choose." },
            { icon: <Eye size={19} />, title: "Preview before you publish", body: "See exactly what guests will see, with a checklist of anything missing." },
            { icon: <KeyRound size={19} />, title: "One wedding code", body: "The same code opens your website and the guest app. We'll suggest one from your names." },
            { icon: <Lock size={19} />, title: "Guest password", body: "Keep your details private to the people you invite." },
            { icon: <Smartphone size={19} />, title: "A guest app", body: "Schedule, RSVP and reminders in guests' pockets, always in sync with your site." },
            { icon: <Rocket size={19} />, title: "Edit after publishing", body: "Nothing locks when you go live. Save a change and guests see it right away." },
        ],
    },
];

export default function FeaturesPage() {
    return (
        <div className="font-sans">
            <SiteHeader />

            <section className="px-5 pb-8 pt-16 sm:px-8 sm:pt-20">
                <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.2fr_1fr]">
                    <SectionHeading
                        align="left"
                        eyebrow="Features"
                        title={<span className="text-[2.6rem] sm:text-5xl">Everything for your wedding, in one calm dashboard</span>}
                        description="One place to build your website and guest app, track RSVPs for every event, and keep guests informed until the last dance."
                    />
                    <div className="flex justify-center">
                        <PhoneShot src="/assets/rsvp_light.png" alt="The RSVP screen in the guest app" className="w-[280px]" />
                    </div>
                </div>
            </section>

            {GROUPS.map((group, i) => (
                <Section key={group.eyebrow} className={i % 2 === 0 ? "bg-secondary/40" : undefined}>
                    <SectionHeading align="left" eyebrow={group.eyebrow} title={group.title} />
                    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {group.items.map((item) => (
                            <FeatureCard key={item.title} icon={item.icon} title={item.title}>
                                {item.body}
                            </FeatureCard>
                        ))}
                    </div>
                </Section>
            ))}

            <Section>
                <div className="flex flex-col items-center text-center">
                    <h2 className="font-serif text-3xl sm:text-4xl">See it with your own wedding</h2>
                    <p className="mt-3 max-w-md text-muted-foreground">Free to start. Nothing is shared until you publish.</p>
                    <Button size="lg" className="mt-8" asChild>
                        <Link href="/log-in">
                            Start your wedding <ArrowRight />
                        </Link>
                    </Button>
                </div>
            </Section>
        </div>
    );
}
