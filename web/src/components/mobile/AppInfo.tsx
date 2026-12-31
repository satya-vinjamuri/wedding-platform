"use client";

// The couple's dashboard: loads their wedding (their own, or one they're a
// creator/admin of), tracks unsaved changes, saves, and renders the current
// step inside DashboardShell.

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
import { clearCurrentWedding, setCurrentWeddingId, startingWeddingId, type EditableWedding } from "@/lib/currentWedding";
import { loadEditableWeddings } from "@/lib/members";

import DashboardShell from "@/components/dashboard/DashboardShell";
import GettingStarted from "@/components/dashboard/GettingStarted";
import Schedule from "@/components/dashboard/Schedule";
import GuestsStep from "@/components/dashboard/GuestsStep";
import CreatorsCard from "@/components/dashboard/CreatorsCard";
import WeddingSwitcher from "@/components/dashboard/WeddingSwitcher";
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
    const [activeKey, setActiveKey] = useState("appInfo");
    // Coming back from the bank setup (Stripe) opens the Registry step.
    useEffect(() => {
        if (new URLSearchParams(window.location.search).get("payouts")) setActiveKey("registry");
    }, []);
    // The wedding being edited (its id is the uid of the account that made
    // it), whether it has been saved yet, and every wedding this account can
    // edit, for the sidebar picker.
    const [weddingId, setWeddingId] = useState<string | null>(null);
    const [weddingSaved, setWeddingSaved] = useState(false);
    const [editable, setEditable] = useState<EditableWedding[]>([]);
    const [hasOwnWedding, setHasOwnWedding] = useState(false);

    const items = useMemo(() => getSidebarItems(form), [form]);
    const dirty = useMemo(() => snapshotOf(form) !== savedSnapshot, [form, savedSnapshot]);

    const openWedding = useCallback(
        async (id: string) => {
            if (!user) return;
            try {
                const snap = await getDoc(doc(db, "weddingApps", id));
                if (!snap.exists() && id !== user.uid) {
                    toast.error("That wedding no longer exists.");
                    return openWedding(user.uid);
                }
                const data = snap.exists() ? snap.data() : {};
                const loaded = { ...defaultFormState, ...data } as FormState;
                setCurrentWeddingId(id);
                setWeddingId(id);
                setWeddingSaved(snap.exists());
                setForm(loaded);
                setSavedSnapshot(snapshotOf(loaded));
                setSavedSlug((data as { websiteSlug?: string }).websiteSlug || "");
            } catch (err) {
                console.error("Failed to load form:", err);
                toast.error("We couldn't load your wedding. Please refresh the page.");
            }
        },
        [user]
    );

    // The weddings this account can edit. If the people service can't be
    // reached, the dashboard still opens the account's own wedding.
    const refreshEditable = useCallback(async () => {
        try {
            const data = await loadEditableWeddings();
            setEditable(data.weddings);
            setHasOwnWedding(data.hasOwnWedding);
            return data;
        } catch (err) {
            console.warn("Couldn't load the weddings you can edit:", err);
            return null;
        }
    }, []);

    useEffect(() => {
        if (!user) return;
        (async () => {
            const data = await refreshEditable();
            await openWedding(data ? startingWeddingId(user.uid, data.weddings, data.hasOwnWedding) : user.uid);
        })();
    }, [user, refreshEditable, openWedding]);

    const switchWedding = async (id: string) => {
        if (id === weddingId) return;
        if (dirty && !window.confirm("You have unsaved changes. Switch weddings without saving?")) return;
        setActiveKey("appInfo");
        await openWedding(id);
    };

    const onJoined = async (id: string, isCreator: boolean) => {
        await refreshEditable();
        if (isCreator) await switchWedding(id);
    };

    const handleSave = useCallback(async (): Promise<boolean> => {
        if (!user || !weddingId) return false;

        const code = (form.websiteSlug || "").trim();
        if (code && (await isWeddingCodeTaken(code, weddingId))) {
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
            if (!weddingSaved) {
                setWeddingSaved(true);
                if (weddingId === user.uid) refreshEditable();
            }
            toast.success("Saved");
        } else if (weddingId !== user.uid) {
            // Maybe they were removed as a creator since opening it.
            const data = await refreshEditable();
            if (data && !data.weddings.some((w) => w.weddingId === weddingId)) {
                toast.error("You're no longer a creator on this wedding, so your changes weren't saved.");
                await openWedding(startingWeddingId(user.uid, data.weddings, data.hasOwnWedding));
            } else {
                toast.error("Saving failed. Please try again.");
            }
        } else {
            toast.error("Saving failed. Please try again.");
        }
        return success;
    }, [form, user, weddingId, weddingSaved, refreshEditable, openWedding]);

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
        clearCurrentWedding();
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
            weddingSwitcher={
                user && weddingId ? (
                    <WeddingSwitcher
                        myUid={user.uid}
                        weddings={editable}
                        hasOwnWedding={hasOwnWedding}
                        currentId={weddingId}
                        onSwitch={switchWedding}
                        onJoined={onJoined}
                    />
                ) : null
            }
        >
            <React.Fragment key={weddingId ?? "loading"}>
            {activeKey === "appInfo" && (
                <GettingStarted
                    form={form}
                    setForm={setForm}
                    {...nav}
                    creators={user && weddingId ? <CreatorsCard weddingId={weddingId} myUid={user.uid} saved={weddingSaved} /> : null}
                />
            )}
            {activeKey === "schedule" && <Schedule form={form} setForm={setForm} {...nav} />}
            {activeKey === "saveDate" && <SaveTheDate form={form} setForm={setForm} handleChange={handleChange} {...nav} />}
            {activeKey === "weddingParty" && <WeddingParty form={form} setForm={setForm} {...nav} />}
            {activeKey === "travel" && <Travel form={form} setForm={setForm} {...nav} />}
            {activeKey === "registry" && <Registry form={form} setForm={setForm} {...nav} />}
            {activeKey === "settings" && <Settings form={form} handleChange={handleChange} {...nav} />}
            {activeKey === "guests" && <GuestsStep form={form} handleChange={handleChange} savedSlug={savedSlug} {...nav} />}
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
            </React.Fragment>
        </DashboardShell>
    );
}
