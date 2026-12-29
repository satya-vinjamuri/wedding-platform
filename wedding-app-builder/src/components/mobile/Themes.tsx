/* eslint-disable @next/next/no-img-element -- preview photo is a blob: or Firebase Storage URL */
"use client";

// Theme: palette and typeface for the site and the app, with a live preview.

import React from "react";
import { AlertTriangle, Check } from "lucide-react";
import { FormState } from "@/types/FormState";
import { usePhotoSrc } from "@/lib/usePhotoSrc";
import { Card, PageHeader, StepNav } from "@/components/dashboard/ui";
import { cn } from "@/lib/utils";

type Props = {
    form: FormState;
    goNext: () => void;
    goBack: () => void;
    handleChange: (field: keyof FormState, value: unknown) => void;
};

type Font = FormState["selectedFont"];

export const THEME_FONTS: Record<Font, string> = {
    Serif: "var(--font-playfair), Georgia, serif",
    Sans: "var(--font-geist-sans), Helvetica, Arial, sans-serif",
    Script: "'Dancing Script', 'Brush Script MT', 'Snell Roundhand', cursive",
};
const FONT_NAMES: Record<Font, string> = { Serif: "Classic", Sans: "Modern", Script: "Romantic" };

const BACKGROUNDS = ["#FAF6F0", "#EECAC4", "#B0848B", "#A17956", "#826056", "#3C314D"];
const TEXT_COLORS = ["#5F0F40", "#2E294E", "#A4036F", "#D72638", "#048BA8", "#1B998B", "#FFD23F", "#FFFFFF"];

const PRESETS = [
    { name: "Ivory & Plum", bg: "#FAF6F0", font: "#5F0F40" },
    { name: "Blush & Plum", bg: "#EECAC4", font: "#5F0F40" },
    { name: "Rose & Navy", bg: "#EECAC4", font: "#2E294E" },
    { name: "Midnight Gold", bg: "#3C314D", font: "#FFD23F" },
    { name: "Warm Sunset", bg: "#A17956", font: "#FFD23F" },
    { name: "Mocha & Ivory", bg: "#826056", font: "#FFFFFF" },
];

function luminance(hex: string): number {
    const parts = hex.replace("#", "").match(/.{2}/g);
    if (!parts || parts.length < 3) return 1;
    const [r, g, b] = parts.slice(0, 3).map((c) => {
        const v = parseInt(c, 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
};

function Swatch({ color, selected, onClick, label }: { color: string; selected: boolean; onClick: () => void; label: string }) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-pressed={selected}
            title={color}
            onClick={onClick}
            className={cn(
                "relative h-9 w-9 rounded-full ring-1 ring-foreground/10 transition",
                selected ? "ring-2 ring-foreground ring-offset-2 ring-offset-card" : "hover:scale-105"
            )}
            style={{ backgroundColor: color }}
        >
            {selected && <Check size={14} strokeWidth={3} className="absolute inset-0 m-auto" style={{ color: luminance(color) > 0.5 ? "#1f1a17" : "#fff" }} />}
        </button>
    );
}

const Themes: React.FC<Props> = ({ form, goNext, goBack, handleChange }) => {
    const font: Font = form.selectedFont || "Serif";
    const bg = form.selectedColor || PRESETS[0].bg;
    const text = form.selectedFontColor || PRESETS[0].font;
    const photo = usePhotoSrc(form.saveTheDateImage, form.saveTheDateImageUrl);
    const readable = contrast(bg, text) >= 4.5;

    const first = (n?: string) => n?.trim().split(/\s+/)[0] || "";
    const names = [first(form.brideName), first(form.groomName)].filter(Boolean).join(" & ") || "Your names";
    const date = form.weddingDate
        ? new Date(`${form.weddingDate}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
        : "Your wedding date";

    return (
        <div>
            <PageHeader eyebrow="Look & publish" title="Theme" description="Choose the colours and lettering for your site and the app." />

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
                <div className="space-y-6">
                    <Card title="Palettes" description="A starting point. Fine-tune it below.">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {PRESETS.map((p) => {
                                const active = p.bg === bg && p.font === text;
                                return (
                                    <button
                                        key={p.name}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                            handleChange("selectedColor", p.bg);
                                            handleChange("selectedFontColor", p.font);
                                        }}
                                        className={cn(
                                            "overflow-hidden rounded-xl border text-left transition",
                                            active ? "border-foreground ring-1 ring-foreground" : "hover:border-foreground/30"
                                        )}
                                    >
                                        <div className="flex h-20 items-center justify-center text-xl" style={{ backgroundColor: p.bg, color: p.font, fontFamily: THEME_FONTS[font] }}>
                                            {first(form.brideName) && first(form.groomName) ? `${first(form.brideName)[0]} & ${first(form.groomName)[0]}` : "A & B"}
                                        </div>
                                        <div className="flex items-center justify-between bg-card px-3 py-2 text-sm">
                                            <span className="font-medium">{p.name}</span>
                                            {active && <Check size={14} className="text-brand" />}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </Card>

                    <Card title="Lettering">
                        <div className="grid grid-cols-3 gap-3">
                            {(Object.keys(THEME_FONTS) as Font[]).map((f) => (
                                <button
                                    key={f}
                                    type="button"
                                    aria-pressed={font === f}
                                    onClick={() => handleChange("selectedFont", f)}
                                    className={cn(
                                        "rounded-xl border px-3 py-4 text-center transition",
                                        font === f ? "border-foreground bg-muted/60 ring-1 ring-foreground" : "hover:border-foreground/30"
                                    )}
                                >
                                    <span className="block truncate text-2xl leading-tight" style={{ fontFamily: THEME_FONTS[f] }}>
                                        {first(form.brideName) || "Priya"}
                                    </span>
                                    <span className="mt-1 block text-xs text-muted-foreground">{FONT_NAMES[f]}</span>
                                </button>
                            ))}
                        </div>
                    </Card>

                    <Card title="Colours">
                        <div className="space-y-5">
                            <div>
                                <p className="mb-2.5 text-sm font-medium">Background</p>
                                <div className="flex flex-wrap gap-3">
                                    {BACKGROUNDS.map((c) => (
                                        <Swatch key={c} color={c} label={`Background ${c}`} selected={c === bg} onClick={() => handleChange("selectedColor", c)} />
                                    ))}
                                </div>
                            </div>
                            <div>
                                <p className="mb-2.5 text-sm font-medium">Text</p>
                                <div className="flex flex-wrap gap-3">
                                    {TEXT_COLORS.map((c) => (
                                        <Swatch key={c} color={c} label={`Text ${c}`} selected={c === text} onClick={() => handleChange("selectedFontColor", c)} />
                                    ))}
                                </div>
                            </div>
                            {!readable && (
                                <p role="status" className="flex items-start gap-2 rounded-lg bg-[#fff6e5] px-3 py-2.5 text-sm text-[#8a5a00]">
                                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                                    This text colour may be hard to read on this background. Try a darker or lighter one.
                                </p>
                            )}
                        </div>
                    </Card>
                </div>

                {/* Live preview */}
                <div className="xl:sticky xl:top-24 xl:self-start">
                    <p className="mb-3 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">Live preview</p>
                    <div className="mx-auto w-[260px] rounded-[2.5rem] bg-foreground p-2.5 shadow-2xl">
                        <div
                            className="flex h-[500px] flex-col items-center overflow-hidden rounded-[2rem] px-6 pt-12 text-center"
                            style={{ backgroundColor: bg, color: text, fontFamily: THEME_FONTS[font] }}
                        >
                            <p className="text-[10px] uppercase tracking-[0.3em] opacity-80" style={{ fontFamily: THEME_FONTS.Sans }}>
                                Save the date
                            </p>
                            <p className="mt-4 text-3xl leading-tight">{names}</p>
                            <p className="mt-3 text-sm opacity-90" style={{ fontFamily: THEME_FONTS.Sans }}>
                                {date}
                            </p>
                            {form.weddingLocation && (
                                <p className="text-sm opacity-80" style={{ fontFamily: THEME_FONTS.Sans }}>
                                    {form.weddingLocation}
                                </p>
                            )}
                            <div className="mt-6 aspect-[4/5] w-full overflow-hidden rounded-2xl" style={{ backgroundColor: `${text}1f` }}>
                                {photo ? (
                                    <img src={photo} alt="" className="h-full w-full object-cover" />
                                ) : (
                                    <div className="flex h-full items-center justify-center text-xs opacity-60" style={{ fontFamily: THEME_FONTS.Sans }}>
                                        Your welcome photo
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
};

export default Themes;
