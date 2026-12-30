"use client";

// "Preview & publish": a phone preview of the app, a live checklist of what's
// left, and publishing. Publishing never locks the dashboard; couples keep
// editing and their saves go live.

import React, { useState } from "react";
import { BookOpen, CalendarDays, Check, CircleAlert, Copy, ExternalLink, Home, Info, PartyPopper, Rocket, Settings, Users2 } from "lucide-react";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { toast } from "react-toastify";

import { FormState } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, PageHeader, StepNav } from "@/components/dashboard/ui";
import AppPreviewRenderer from "@/components/utilities/AppPreviewRenderer";
import { getPublishIssues } from "@/components/utilities/FormValidation";
import { isWeddingCodeTaken, suggestWeddingCode } from "@/lib/weddingCode";
import { saveFormToFirestore } from "@/lib/saveFormToFirestore";
import { currentWeddingId } from "@/lib/currentWedding";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebaseConfig";
import { cn } from "@/lib/utils";

type Props = {
    form: FormState;
    goBack: () => void;
    isPublished: boolean;
    navigateToSection: (sectionId: string) => void;
    /** Called with the wedding code after a successful publish (which also saves the form). */
    onPublished?: (slug: string) => void;
    /** Called after the couple takes their wedding offline. */
    onUnpublished?: () => void;
};

const SITE_HOST = "weddesigner.io";

export default function Preview({ form, goBack, navigateToSection, isPublished, onPublished, onUnpublished }: Props) {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState("home");
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const [publishedSlug, setPublishedSlug] = useState<string | null>(null);

    const issues = getPublishIssues(form);
    const required = issues.filter((i) => i.level === "required");
    const recommended = issues.filter((i) => i.level === "recommended");
    const code = (form.websiteSlug || "").trim();
    const siteUrl = code ? `https://${SITE_HOST}/site/${code}` : "";

    const publish = async () => {
        if (!user || required.length > 0) return;
        setPublishing(true);
        try {
            // Keep the couple's wedding code; only suggest one if it's blank.
            const slug = code || (await suggestWeddingCode(form, "", currentWeddingId() ?? user.uid));
            if (await isWeddingCodeTaken(slug, currentWeddingId() ?? user.uid)) {
                toast.error(`The wedding code "${slug}" is already taken. Choose another on Getting started.`);
                navigateToSection("appInfo");
                return;
            }
            const saved = await saveFormToFirestore(user, { ...form, websiteSlug: slug });
            if (!saved) throw new Error("Saving the form failed");

            await setDoc(
                doc(db, "weddingApps", currentWeddingId() ?? user.uid),
                { websiteSlug: slug, isPublished: true, formCompleted: true, publishedAt: serverTimestamp() },
                { merge: true }
            );
            fetch("/api/send-alert", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type: "Wedding Published" }),
            }).catch(() => undefined);

            setPublishedSlug(slug);
            onPublished?.(slug);
        } catch (error) {
            console.error("Error publishing wedding:", error);
            toast.error("Something went wrong while publishing. Please try again.");
        } finally {
            setPublishing(false);
            setConfirmOpen(false);
        }
    };

    // Takes the site and guest RSVPs offline; everything stays saved.
    const unpublish = async () => {
        if (!user || !window.confirm("Take your wedding offline? Guests won't be able to open your site, use the app or RSVP until you publish again.")) return;
        setPublishing(true);
        try {
            await setDoc(doc(db, "weddingApps", currentWeddingId() ?? user.uid), { isPublished: false }, { merge: true });
            onUnpublished?.();
            toast.success("Your wedding is offline. Publish again any time.");
        } catch (error) {
            console.error("Error unpublishing wedding:", error);
            toast.error("We couldn't take your wedding offline. Please try again.");
        } finally {
            setPublishing(false);
        }
    };

    const copyLink = async (url: string) => {
        try {
            await navigator.clipboard.writeText(url);
            toast.success("Link copied");
        } catch {
            toast.error("Couldn't copy. Select the link and copy it instead.");
        }
    };

    const tabs = [
        { id: "home", label: "Home", icon: Home },
        ...(form.enableStory ? [{ id: "story", label: "Story", icon: BookOpen }] : []),
        ...(form.enableWeddingParty ? [{ id: "party", label: "Party", icon: Users2 }] : []),
        ...(form.enableItinerary ? [{ id: "itinerary", label: "Schedule", icon: CalendarDays }] : []),
        ...(form.enableSettings ? [{ id: "settings", label: "Info", icon: Settings }] : []),
    ];

    return (
        <div>
            <PageHeader
                eyebrow="Look & publish"
                title="Preview & publish"
                description="See your wedding the way guests will, then share it."
            />

            <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
                {/* Phone preview */}
                <div className="lg:sticky lg:top-24 lg:self-start">
                    <div className="mx-auto w-[300px] rounded-[2.75rem] bg-foreground p-2.5 shadow-2xl">
                        <div className="relative h-[600px] overflow-hidden rounded-[2.25rem]" style={{ backgroundColor: form.selectedColor || "#ffffff" }}>
                            <div className="scrollbar-hide h-full overflow-y-auto p-5 pb-24 pt-8">
                                <AppPreviewRenderer form={form} activeTab={activeTab} setActiveTab={setActiveTab} />
                            </div>
                            <nav className="absolute inset-x-0 bottom-0 flex justify-around border-t border-black/5 bg-white/90 px-2 pb-4 pt-2 backdrop-blur">
                                {tabs.map(({ id, label, icon: Icon }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setActiveTab(id)}
                                        className={cn("flex w-14 flex-col items-center gap-0.5 text-[10px]", activeTab === id ? "font-semibold text-[#1f1a17]" : "text-[#8a8079]")}
                                    >
                                        <Icon size={18} />
                                        {label}
                                    </button>
                                ))}
                            </nav>
                        </div>
                    </div>
                    <p className="mt-3 text-center text-xs text-muted-foreground">Tap the tabs to look around.</p>
                </div>

                <div className="space-y-6">
                    {/* Status & publish */}
                    <Card>
                        <div className="flex items-start gap-4">
                            <span
                                className={cn(
                                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
                                    isPublished ? "bg-success/10 text-success" : "bg-brand-soft text-brand"
                                )}
                            >
                                {isPublished ? <Check size={20} /> : <Rocket size={20} />}
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="font-medium text-foreground">{isPublished ? "Your wedding is live" : "Not published yet"}</p>
                                <p className="mt-0.5 text-sm text-muted-foreground">
                                    {isPublished
                                        ? "Changes you save show up on your site and in the app right away."
                                        : "Only you can see your wedding until you publish. You can keep editing afterwards."}
                                </p>
                                {!isPublished && (
                                    <Button
                                        variant="brand"
                                        size="lg"
                                        className="mt-4"
                                        disabled={required.length > 0 || publishing}
                                        onClick={() => setConfirmOpen(true)}
                                    >
                                        <Rocket /> Publish my wedding
                                    </Button>
                                )}
                                {isPublished && (
                                    <button
                                        type="button"
                                        onClick={unpublish}
                                        disabled={publishing}
                                        className="mt-3 text-sm text-muted-foreground underline-offset-4 hover:text-destructive hover:underline disabled:opacity-50"
                                    >
                                        Take my wedding offline
                                    </button>
                                )}
                                {!isPublished && required.length > 0 && (
                                    <p className="mt-2 text-xs text-muted-foreground">Finish the items marked “Needed” first.</p>
                                )}
                            </div>
                        </div>

                        {isPublished && siteUrl && (
                            <div className="mt-5 rounded-xl bg-muted/60 p-4">
                                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Share with guests</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <code className="min-w-0 flex-1 truncate rounded-lg border bg-card px-3 py-2 text-sm">{siteUrl}</code>
                                    <Button variant="outline" size="sm" onClick={() => copyLink(siteUrl)}>
                                        <Copy /> Copy
                                    </Button>
                                    <Button variant="outline" size="sm" asChild>
                                        <a href={`/site/${code}`} target="_blank" rel="noopener noreferrer">
                                            <ExternalLink /> Open
                                        </a>
                                    </Button>
                                </div>
                                <p className="mt-2 text-sm text-muted-foreground">
                                    In the app, guests enter the code <span className="font-medium text-foreground">{code}</span>.
                                </p>
                            </div>
                        )}
                    </Card>

                    {/* Checklist */}
                    <Card
                        title={issues.length === 0 ? "Everything looks great" : "Before you share"}
                        description={
                            issues.length === 0
                                ? "Every section you turned on has what guests need."
                                : `${required.length ? `${required.length} needed` : "Nothing needed"} · ${recommended.length} recommended`
                        }
                        padded={issues.length === 0}
                    >
                        {issues.length === 0 ? (
                            <p className="flex items-center gap-2 text-sm text-success">
                                <PartyPopper size={16} /> Ready when you are.
                            </p>
                        ) : (
                            <ul className="divide-y">
                                {[...required, ...recommended].map((issue) => (
                                    <li key={issue.message}>
                                        <button
                                            type="button"
                                            onClick={() => navigateToSection(issue.step)}
                                            className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm transition hover:bg-muted/50 sm:px-6"
                                        >
                                            {issue.level === "required" ? (
                                                <CircleAlert size={16} className="shrink-0 text-destructive" />
                                            ) : (
                                                <Info size={16} className="shrink-0 text-muted-foreground" />
                                            )}
                                            <span className="flex-1 text-foreground">{issue.message}</span>
                                            <span
                                                className={cn(
                                                    "rounded-full px-2 py-0.5 text-xs font-medium",
                                                    issue.level === "required" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
                                                )}
                                            >
                                                {issue.level === "required" ? "Needed" : "Recommended"}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>
            </div>

            <StepNav onBack={goBack} />

            <Dialog open={confirmOpen} onOpenChange={(open) => !publishing && setConfirmOpen(open)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="font-serif text-2xl font-normal">Publish your wedding?</DialogTitle>
                        <DialogDescription>
                            Guests with your link or wedding code will see your site and app. You can keep editing afterwards
                            {recommended.length > 0 ? `, and finish the ${recommended.length} recommended item${recommended.length === 1 ? "" : "s"} any time` : ""}.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" disabled={publishing} onClick={() => setConfirmOpen(false)}>
                            Not yet
                        </Button>
                        <Button variant="brand" disabled={publishing} onClick={publish}>
                            {publishing ? "Publishing…" : "Publish"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={!!publishedSlug} onOpenChange={(open) => !open && setPublishedSlug(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
                            <PartyPopper size={22} />
                        </span>
                        <DialogTitle className="font-serif text-2xl font-normal">You&apos;re live!</DialogTitle>
                        <DialogDescription>
                            Share your link, or tell guests to enter <span className="font-medium text-foreground">{publishedSlug}</span> in the app.
                        </DialogDescription>
                    </DialogHeader>
                    {publishedSlug && (
                        <code className="block truncate rounded-lg border bg-muted/60 px-3 py-2 text-sm">
                            https://{SITE_HOST}/site/{publishedSlug}
                        </code>
                    )}
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => publishedSlug && copyLink(`https://${SITE_HOST}/site/${publishedSlug}`)}>
                            <Copy /> Copy link
                        </Button>
                        <Button onClick={() => setPublishedSlug(null)}>Done</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
