"use client";

// The couple's dashboard: loads their wedding, tracks unsaved changes, saves,
// and renders the current step inside DashboardShell.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { toast } from "react-toastify";

import { FormState, defaultFormState } from "@/types/FormState";
import { getSidebarItems } from "@/types/ScreenTypes";
import { auth, db } from "@/lib/firebaseConfig";
import { useAuth } from "@/context/AuthContext";
import { saveFormToFirestore } from "@/lib/saveFormToFirestore";
import { isWeddingCodeTaken } from "@/lib/weddingCode";

import DashboardShell from "@/components/dashboard/DashboardShell";
import GettingStarted from "@/components/dashboard/GettingStarted";
import Schedule from "@/components/dashboard/Schedule";
import GuestsStep from "@/components/dashboard/GuestsStep";
import SaveTheDate from "@/components/mobile/SaveTheDate";
import WeddingParty from "@/components/mobile/WeddingParty";
import Travel from "@/components/mobile/Travel";
import Registry from "@/components/mobile/Registry";
import Settings from "@/components/mobile/Settings";
import Themes from "@/components/mobile/Themes";
import Preview from "@/components/mobile/Preview";

// Files can't be compared by JSON, so describe them by name/size/date.
const snapshotOf = (form: FormState) =>
    JSON.stringify(form, (_key, value) =>
        value instanceof File ? `file:${value.name}:${value.size}:${value.lastModified}` : value
    );

export default function Dashboard() {
    const router = useRouter();
    const { user } = useAuth();

    const [form, setForm] = useState<FormState>(defaultFormState);
    const [savedSnapshot, setSavedSnapshot] = useState(() => snapshotOf(defaultFormState));
    const [saving, setSaving] = useState(false);
    // The wedding code as last saved to Firestore (used for the site link).
    const [savedSlug, setSavedSlug] = useState("");
    // Whether the wedding has been saved at least once. The guest list lives
    // under the wedding itself, not its code, so this is all Guests needs.
    const [weddingSaved, setWeddingSaved] = useState(false);
    const [activeKey, setActiveKey] = useState("appInfo");

    const items = useMemo(() => getSidebarItems(form), [form]);
    const dirty = useMemo(() => snapshotOf(form) !== savedSnapshot, [form, savedSnapshot]);

    useEffect(() => {
        if (!user) return;
        (async () => {
            try {
                const snap = await getDoc(doc(db, "weddingApps", user.uid));
                if (snap.exists()) {
                    const data = snap.data();
                    const loaded = { ...defaultFormState, ...data } as FormState;
                    setForm(loaded);
                    setSavedSnapshot(snapshotOf(loaded));
                    setSavedSlug(data.websiteSlug || "");
                    setWeddingSaved(true);
                }
            } catch (err) {
                console.error("Failed to load form:", err);
                toast.error("We couldn't load your wedding. Please refresh the page.");
            }
        })();
    }, [user]);

    const handleSave = useCallback(async (): Promise<boolean> => {
        if (!user) return false;

        const code = (form.websiteSlug || "").trim();
        if (code && (await isWeddingCodeTaken(code, user.uid))) {
            toast.error(`The wedding code "${code}" is already taken. Please choose another on Getting started.`);
            setActiveKey("appInfo");
            return false;
        }

        setSaving(true);
        const toSave = { ...form, websiteSlug: code };
        const success = await saveFormToFirestore(user, toSave);
        setSaving(false);

        if (success) {
            setSavedSnapshot(snapshotOf(toSave));
            setSavedSlug(code);
            setWeddingSaved(true);
            toast.success("Saved");
        } else {
            toast.error("Saving failed. Please try again.");
        }
        return success;
    }, [form, user]);

    // Ctrl/Cmd+S saves.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                if (dirty && !saving) handleSave();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [dirty, saving, handleSave]);

    // Warn before leaving with unsaved changes.
    useEffect(() => {
        if (!dirty) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }, [dirty]);

    // If a step disappears (its feature was switched off), fall back to the first step.
    useEffect(() => {
        if (!items.some((i) => i.key === activeKey)) setActiveKey(items[0]?.key ?? "appInfo");
    }, [items, activeKey]);

    const selectStep = (key: string) => {
        setActiveKey(key);
        window.scrollTo({ top: 0 });
    };
    const index = items.findIndex((i) => i.key === activeKey);
    const goNext = () => index < items.length - 1 && selectStep(items[index + 1].key);
    const goBack = () => index > 0 && selectStep(items[index - 1].key);

    const handleChange = (field: string, value: unknown) => setForm((prev) => ({ ...prev, [field]: value }));

    const handleLogout = async () => {
        if (dirty && !window.confirm("You have unsaved changes. Log out without saving?")) return;
        router.push("/");
        await signOut(auth);
    };

    const leaveTo = (path: string) => {
        if (dirty && !window.confirm("You have unsaved changes. Leave without saving?")) return;
        router.push(path);
    };

    const coupleNames = [form.brideName, form.groomName].map((n) => n?.trim().split(/\s+/)[0]).filter(Boolean).join(" & ");
    const siteUrl = form.isPublished && savedSlug ? `/site/${savedSlug}` : null;
    const nav = { goNext, goBack };

    return (
        <DashboardShell
            items={items}
            activeKey={activeKey}
            onSelect={selectStep}
            coupleNames={coupleNames}
            weddingDate={form.weddingDate}
            saveState={{ dirty, saving }}
            onSave={handleSave}
            siteUrl={siteUrl}
            onAccount={() => leaveTo("/designer-settings")}
            onHelp={() => leaveTo("/help-request")}
            onLogout={handleLogout}
        >
            {activeKey === "appInfo" && <GettingStarted form={form} setForm={setForm} {...nav} />}
            {activeKey === "schedule" && <Schedule form={form} setForm={setForm} {...nav} />}
            {activeKey === "saveDate" && <SaveTheDate form={form} setForm={setForm} handleChange={handleChange} {...nav} />}
            {activeKey === "weddingParty" && <WeddingParty form={form} setForm={setForm} {...nav} />}
            {activeKey === "travel" && <Travel form={form} setForm={setForm} {...nav} />}
            {activeKey === "registry" && <Registry form={form} setForm={setForm} {...nav} />}
            {activeKey === "settings" && <Settings form={form} handleChange={handleChange} {...nav} />}
            {activeKey === "guests" && <GuestsStep form={form} savedSlug={savedSlug} weddingSaved={weddingSaved} {...nav} />}
            {activeKey === "themes" && <Themes form={form} handleChange={handleChange} {...nav} />}
            {activeKey === "preview" && (
                <Preview
                    form={form}
                    goBack={goBack}
                    isPublished={!!form.isPublished}
                    onPublished={(slug) => {
                        // Publishing saves the form, so it's clean afterwards.
                        const published = { ...form, websiteSlug: slug, isPublished: true };
                        setForm(published);
                        setSavedSnapshot(snapshotOf(published));
                        setSavedSlug(slug);
                        setWeddingSaved(true);
                    }}
                    onUnpublished={() => {
                        setForm((prev) => ({ ...prev, isPublished: false }));
                        setSavedSnapshot((prev) => {
                            try {
                                return JSON.stringify({ ...JSON.parse(prev), isPublished: false });
                            } catch {
                                return prev;
                            }
                        });
                    }}
                    navigateToSection={selectStep}
                />
            )}
        </DashboardShell>
    );
}
