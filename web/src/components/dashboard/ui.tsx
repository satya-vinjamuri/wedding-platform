/* eslint-disable @next/next/no-img-element -- photo previews are blob: and Firebase Storage URLs */
"use client";

// Building blocks for the couple's dashboard. Every step uses these so the
// dashboard reads as one product: same headers, cards, fields and actions.

import React from "react";
import { ArrowLeft, ArrowRight, ChevronDown, ImagePlus, X } from "lucide-react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePhotoSrc } from "@/lib/usePhotoSrc";

// ── Page structure ─────────────────────────────────────────────────────────

export function PageHeader({
    eyebrow,
    title,
    description,
    actions,
}: {
    eyebrow?: string;
    title: string;
    description?: React.ReactNode;
    actions?: React.ReactNode;
}) {
    return (
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
                {eyebrow && (
                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand">{eyebrow}</p>
                )}
                <h1 className="font-serif text-3xl leading-tight text-foreground sm:text-4xl">{title}</h1>
                {description && <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
            </div>
            {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
        </header>
    );
}

export function Card({
    title,
    description,
    actions,
    children,
    className,
    padded = true,
}: {
    title?: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    children?: React.ReactNode;
    className?: string;
    padded?: boolean;
}) {
    return (
        <section className={cn("rounded-2xl border bg-card shadow-card", className)}>
            {(title || actions) && (
                <div className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
                    <div>
                        {title && <h2 className="text-base font-semibold text-foreground">{title}</h2>}
                        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
                    </div>
                    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
                </div>
            )}
            <div className={cn(padded && "p-5 sm:p-6")}>{children}</div>
        </section>
    );
}

export function EmptyState({
    icon,
    title,
    description,
    action,
}: {
    icon?: React.ReactNode;
    title: string;
    description?: string;
    action?: React.ReactNode;
}) {
    return (
        <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center">
            {icon && <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand">{icon}</div>}
            <p className="font-medium text-foreground">{title}</p>
            {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export function StepNav({
    onBack,
    onNext,
    nextLabel = "Continue",
    backLabel = "Back",
}: {
    onBack?: () => void;
    onNext?: () => void;
    nextLabel?: string;
    backLabel?: string;
}) {
    return (
        <div className="mt-10 flex items-center justify-between border-t pt-6">
            {onBack ? (
                <Button variant="ghost" onClick={onBack} className="text-muted-foreground">
                    <ArrowLeft /> {backLabel}
                </Button>
            ) : (
                <span />
            )}
            {onNext && (
                <Button onClick={onNext} size="lg">
                    {nextLabel} <ArrowRight />
                </Button>
            )}
        </div>
    );
}

// ── Form controls ──────────────────────────────────────────────────────────

export function Field({
    label,
    hint,
    htmlFor,
    optional,
    children,
    className,
}: {
    label: string;
    hint?: React.ReactNode;
    htmlFor?: string;
    optional?: boolean;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn("space-y-1.5", className)}>
            <label htmlFor={htmlFor} className="flex items-baseline justify-between text-sm font-medium text-foreground">
                <span>{label}</span>
                {optional && <span className="text-xs font-normal text-muted-foreground">Optional</span>}
            </label>
            {children}
            {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
        </div>
    );
}

const controlBase =
    "w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-xs outline-none transition placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50";

export const TextInput = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(function TextInput(
    { className, ...props },
    ref
) {
    return <input ref={ref} className={cn(controlBase, "h-10", className)} {...props} />;
});

export const TextArea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(function TextArea(
    { className, ...props },
    ref
) {
    return <textarea ref={ref} className={cn(controlBase, "min-h-[96px] py-2.5 leading-relaxed", className)} {...props} />;
});

export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
    return (
        <div className={cn("relative", className)}>
            <select className={cn(controlBase, "h-10 appearance-none pr-9")} {...props}>
                {children}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        </div>
    );
}

export function Toggle({
    checked,
    onCheckedChange,
    label,
    id,
}: {
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    label?: string;
    id?: string;
}) {
    return (
        <SwitchPrimitive.Root
            id={id}
            checked={checked}
            onCheckedChange={onCheckedChange}
            aria-label={label}
            className="peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-input transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 data-[state=checked]:bg-brand"
        >
            <SwitchPrimitive.Thumb className="pointer-events-none block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[1.375rem]" />
        </SwitchPrimitive.Root>
    );
}

/** A setting with a title, explanation and switch: the standard way to turn something on. */
export function ToggleRow({
    title,
    description,
    checked,
    onCheckedChange,
    icon,
    children,
}: {
    title: string;
    description?: React.ReactNode;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    icon?: React.ReactNode;
    children?: React.ReactNode;
}) {
    const id = React.useId();
    return (
        <div className="py-4 first:pt-0 last:pb-0">
            <div className="flex items-start gap-4">
                {icon && <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">{icon}</div>}
                <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                    <span className="block text-sm font-medium text-foreground">{title}</span>
                    {description && <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>}
                </label>
                <Toggle id={id} checked={checked} onCheckedChange={onCheckedChange} label={title} />
            </div>
            {checked && children && <div className={cn("mt-4", icon && "sm:pl-[3.25rem]")}>{children}</div>}
        </div>
    );
}

/** Photo upload with preview, change and remove. */
export function PhotoPicker({
    file,
    savedUrl,
    onPick,
    onRemove,
    aspect = "aspect-[4/3]",
    label = "Add a photo",
    hint,
    className,
}: {
    file: File | string | null | undefined;
    savedUrl?: string | null;
    onPick: (file: File) => void;
    onRemove?: () => void;
    aspect?: string;
    label?: string;
    hint?: string;
    className?: string;
}) {
    const src = usePhotoSrc(file, savedUrl);
    const inputId = React.useId();

    return (
        <div className={cn("space-y-2", className)}>
            <label
                htmlFor={inputId}
                className={cn(
                    "group relative flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border bg-muted/60 transition hover:border-brand/50",
                    !src && "border-dashed",
                    aspect
                )}
            >
                {src ? (
                    <>
                        <img src={src} alt="" className="h-full w-full object-cover" />
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-2.5 pt-8 text-center text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                            Change photo
                        </span>
                    </>
                ) : (
                    <span className="flex flex-col items-center gap-2 px-4 text-center text-sm text-muted-foreground">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-card shadow-xs">
                            <ImagePlus size={18} />
                        </span>
                        <span className="font-medium text-foreground">{label}</span>
                        {hint && <span className="text-xs">{hint}</span>}
                    </span>
                )}
                <input
                    id={inputId}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                        const picked = e.target.files?.[0];
                        if (picked) onPick(picked);
                        e.target.value = "";
                    }}
                />
            </label>
            {src && onRemove && (
                <button type="button" onClick={onRemove} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive">
                    <X size={12} /> Remove photo
                </button>
            )}
        </div>
    );
}

/** Small round icon button for row actions (edit, delete). */
export function IconButton({
    label,
    tone = "default",
    className,
    children,
    ...props
}: React.ComponentProps<"button"> & { label: string; tone?: "default" | "danger" }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition",
                tone === "danger" ? "hover:bg-destructive/10 hover:text-destructive" : "hover:bg-muted hover:text-foreground",
                className
            )}
            {...props}
        >
            {children}
        </button>
    );
}
