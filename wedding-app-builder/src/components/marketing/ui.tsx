/* eslint-disable @next/next/no-img-element -- static marketing images, sized by CSS */
import React from "react";
import { cn } from "@/lib/utils";

// Building blocks for the public pages, on the same tokens as the dashboard.

export function Section({ className, children, id }: { className?: string; children: React.ReactNode; id?: string }) {
    return (
        <section id={id} className={cn("px-5 py-20 sm:px-8 sm:py-24", className)}>
            <div className="mx-auto max-w-6xl">{children}</div>
        </section>
    );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
    return <p className={cn("text-xs font-semibold uppercase tracking-[0.2em] text-brand", className)}>{children}</p>;
}

export function SectionHeading({
    eyebrow,
    title,
    description,
    align = "center",
}: {
    eyebrow?: string;
    title: React.ReactNode;
    description?: React.ReactNode;
    align?: "center" | "left";
}) {
    return (
        <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
            {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
            <h2 className="font-serif text-3xl leading-tight text-foreground sm:text-[2.6rem]">{title}</h2>
            {description && <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">{description}</p>}
        </div>
    );
}

// The phone renders sit on a pale rectangle; fade its edges so only the phone shows.
const PHONE_MASK = {
    maskImage:
        "linear-gradient(to right, transparent 0, #000 17%, #000 83%, transparent 100%), linear-gradient(to bottom, transparent 0, #000 4%, #000 96%, transparent 100%)",
    WebkitMaskImage:
        "linear-gradient(to right, transparent 0, #000 17%, #000 83%, transparent 100%), linear-gradient(to bottom, transparent 0, #000 4%, #000 96%, transparent 100%)",
    maskComposite: "intersect",
    WebkitMaskComposite: "source-in",
} as React.CSSProperties;

/** A product screenshot of a phone; its background is masked and blended into the page. */
export function PhoneShot({ src, alt, className }: { src: string; alt: string; className?: string }) {
    return <img src={src} alt={alt} style={PHONE_MASK} className={cn("pointer-events-none select-none mix-blend-multiply", className)} />;
}

export function FeatureCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
    return (
        <div className="rounded-2xl border bg-card p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">{icon}</span>
            <h3 className="mt-4 font-medium text-foreground">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{children}</p>
        </div>
    );
}
