"use client";

import React, { useEffect, useState } from "react";
import {
    BookHeart, CalendarDays, Check, ExternalLink, Gift, HelpCircle, Home, Loader2, LogOut, Menu,
    MessageCircleQuestion, Palette, Plane, Rocket, Sparkles, User, Users, UsersRound, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarItem, StepGroup } from "@/types/ScreenTypes";
import { cn } from "@/lib/utils";

const stepIcons: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
    appInfo: Sparkles,
    schedule: CalendarDays,
    saveDate: Home,
    weddingParty: UsersRound,
    travel: Plane,
    registry: Gift,
    settings: MessageCircleQuestion,
    guests: Users,
    themes: Palette,
    preview: Rocket,
};

const groups: StepGroup[] = ["Your wedding", "Guests", "Look & publish"];

export type SaveState = { dirty: boolean; saving: boolean };

type Props = {
    items: SidebarItem[];
    activeKey: string;
    onSelect: (key: string) => void;
    coupleNames: string;
    weddingDate?: string;
    saveState: SaveState;
    onSave: () => void;
    siteUrl?: string | null;
    onAccount: () => void;
    onHelp: () => void;
    onLogout: () => void;
    /** Shown under the couple's names: which wedding is being edited, and joining one. */
    weddingSwitcher?: React.ReactNode;
    children: React.ReactNode;
};

function daysUntil(date?: string): number | null {
    if (!date) return null;
    const target = new Date(`${date}T00:00:00`);
    if (isNaN(target.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function formatDate(date?: string): string | null {
    if (!date) return null;
    const d = new Date(`${date}T00:00:00`);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function SaveStatus({ saveState }: { saveState: SaveState }) {
    if (saveState.saving) {
        return (
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Loader2 size={14} className="animate-spin" /> Saving…
            </span>
        );
    }
    if (saveState.dirty) {
        return (
            <span className="flex items-center gap-1.5 text-sm text-amber-700">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Unsaved changes
            </span>
        );
    }
    return (
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Check size={14} className="text-success" /> All changes saved
        </span>
    );
}

function Sidebar({
    items, activeKey, onSelect, coupleNames, weddingDate, onAccount, onHelp, onLogout, weddingSwitcher,
}: Omit<Props, "children" | "saveState" | "onSave" | "siteUrl">) {
    const progressItems = items.filter((i) => i.key !== "guests");
    const done = progressItems.filter((i) => i.complete).length;
    const days = daysUntil(weddingDate);
    const dateLabel = formatDate(weddingDate);

    return (
        <div className="flex h-full flex-col">
            <div className="px-5 pb-4 pt-6">
                <p className="font-serif text-xl text-foreground">
                    Wed<span className="text-brand">Designer</span>
                </p>
            </div>

            <div className="mx-3 rounded-xl border bg-card p-4 shadow-xs">
                <p className="truncate font-serif text-lg leading-tight text-foreground">{coupleNames || "Your wedding"}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                    {dateLabel ? (
                        <>
                            {dateLabel}
                            {days !== null && days >= 0 && <> · {days === 0 ? "today!" : `${days} days to go`}</>}
                        </>
                    ) : (
                        "Add your date to start the countdown"
                    )}
                </p>
                <div className="mt-3">
                    <div className="mb-1.5 flex justify-between text-xs">
                        <span className="text-muted-foreground">Site progress</span>
                        <span className="font-medium text-foreground">{done} of {progressItems.length}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(done / Math.max(progressItems.length, 1)) * 100}%` }} />
                    </div>
                </div>
                {weddingSwitcher}
            </div>

            <nav className="mt-4 flex-1 space-y-5 overflow-y-auto px-3 pb-4">
                {groups.map((group) => {
                    const groupItems = items.filter((i) => i.group === group);
                    if (groupItems.length === 0) return null;
                    return (
                        <div key={group}>
                            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">{group}</p>
                            <ul className="space-y-0.5">
                                {groupItems.map((item) => {
                                    const Icon = stepIcons[item.key] ?? BookHeart;
                                    const active = item.key === activeKey;
                                    return (
                                        <li key={item.key}>
                                            <button
                                                type="button"
                                                onClick={() => onSelect(item.key)}
                                                aria-current={active ? "page" : undefined}
                                                className={cn(
                                                    "group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition",
                                                    active ? "bg-card font-medium text-foreground shadow-xs ring-1 ring-border" : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
                                                )}
                                            >
                                                <Icon size={17} className={active ? "text-brand" : ""} />
                                                <span className="flex-1 truncate">{item.label}</span>
                                                {item.complete && (
                                                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-success/15 text-success" aria-label="Done">
                                                        <Check size={11} strokeWidth={3} />
                                                    </span>
                                                )}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    );
                })}
            </nav>

            <div className="space-y-0.5 border-t px-3 py-3">
                <button type="button" onClick={onHelp} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition hover:bg-card/70 hover:text-foreground">
                    <HelpCircle size={17} /> Help
                </button>
                <button type="button" onClick={onAccount} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition hover:bg-card/70 hover:text-foreground">
                    <User size={17} /> Account
                </button>
                <button type="button" onClick={onLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition hover:bg-card/70 hover:text-foreground">
                    <LogOut size={17} /> Log out
                </button>
            </div>
        </div>
    );
}

export default function DashboardShell(props: Props) {
    const { items, activeKey, saveState, onSave, siteUrl, children } = props;
    const [drawerOpen, setDrawerOpen] = useState(false);
    const active = items.find((i) => i.key === activeKey);

    // Close the mobile drawer whenever the step changes.
    useEffect(() => setDrawerOpen(false), [activeKey]);

    const saveButton = (
        <Button onClick={onSave} disabled={saveState.saving || !saveState.dirty} size="sm" className="h-9 px-4">
            {saveState.saving ? <Loader2 className="animate-spin" /> : null}
            Save
        </Button>
    );

    return (
        <div data-dashboard className="min-h-screen bg-background font-sans text-foreground lg:grid lg:grid-cols-[272px_1fr]">
            {/* Desktop sidebar: the column carries the background, the inner panel sticks. */}
            <div className="hidden border-r bg-secondary/40 lg:block">
                <aside className="sticky top-0 h-screen">
                    <Sidebar {...props} />
                </aside>
            </div>

            {/* Mobile drawer */}
            {drawerOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div className="absolute inset-0 bg-foreground/30 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
                    <aside className="absolute inset-y-0 left-0 w-[86%] max-w-xs border-r bg-background shadow-xl">
                        <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="absolute right-3 top-5 rounded-lg p-2 text-muted-foreground hover:bg-muted">
                            <X size={18} />
                        </button>
                        <Sidebar {...props} />
                    </aside>
                </div>
            )}

            <div className="flex min-w-0 flex-col">
                {/* Top bar */}
                <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-8">
                    <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open menu" className="-ml-1 rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden">
                        <Menu size={20} />
                    </button>
                    <div className="min-w-0 flex-1">
                        <p className="hidden text-xs text-muted-foreground sm:block">{active?.group}</p>
                        <p className="truncate text-sm font-medium text-foreground">{active?.label}</p>
                    </div>
                    <div className="hidden sm:block">
                        <SaveStatus saveState={saveState} />
                    </div>
                    {siteUrl && (
                        <Button variant="outline" size="sm" className="h-9" asChild>
                            <a href={siteUrl} target="_blank" rel="noreferrer">
                                <ExternalLink /> <span className="hidden sm:inline">View site</span>
                            </a>
                        </Button>
                    )}
                    {saveButton}
                </header>

                <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-8 lg:py-12">{children}</main>
            </div>
        </div>
    );
}
