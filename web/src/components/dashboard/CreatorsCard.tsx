"use client";

// Who can edit this wedding: the account that made it and any creators/admins
// it added. Creators edit everything (details, guest list, RSVPs, publishing);
// only the account that made the wedding adds or removes them. Adding one
// makes a single-use code they enter after signing in, on the website or in
// the app.

import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, UserPlus, X } from "lucide-react";
import { toast } from "react-toastify";
import { Card, Field, TextInput } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import { cancelInvite, formatCode, inviteCreator, loadCreators, removeCreator, type Creator, type CreatorInvite } from "@/lib/members";

type Props = {
    weddingId: string;
    /** The signed-in account. */
    myUid: string;
    /** The wedding has been saved at least once (codes need it to exist). */
    saved: boolean;
};

const inviteMessage = (code: string) =>
    `Join me in editing our wedding on WedDesigner. Sign in or sign up at weddesigner.io (or in the WedDesigner app), choose "Join a wedding" and enter ${formatCode(code)}. The code works once and lasts 30 days.`;

export default function CreatorsCard({ weddingId, myUid, saved }: Props) {
    const isOwner = weddingId === myUid;
    const [creators, setCreators] = useState<Creator[] | null>(null);
    const [invites, setInvites] = useState<CreatorInvite[]>([]);
    const [error, setError] = useState("");
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [newCode, setNewCode] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const refresh = useCallback(async () => {
        try {
            const data = await loadCreators(weddingId);
            setCreators(data.creators);
            setInvites(data.invites);
            setError("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't load who can edit this wedding.");
        }
    }, [weddingId]);

    useEffect(() => {
        setCreators(null);
        setNewCode(null);
        if (saved) refresh();
    }, [saved, refresh]);

    const add = async () => {
        setBusy(true);
        try {
            const invite = await inviteCreator(weddingId, name.trim());
            setNewCode(invite.code);
            setCopied(false);
            setName("");
            await refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Couldn't make a code. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    const copy = async (code: string) => {
        try {
            await navigator.clipboard.writeText(inviteMessage(code));
            setCopied(true);
        } catch {
            toast.info(`Code: ${formatCode(code)}`);
        }
    };

    const cancel = async (code: string) => {
        try {
            await cancelInvite(weddingId, code);
            if (newCode === code) setNewCode(null);
            await refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Couldn't cancel that code.");
        }
    };

    const remove = async (c: Creator) => {
        if (!window.confirm(`Remove ${c.displayName || c.email || "this creator"}? They won't be able to edit your wedding any more.`)) return;
        try {
            await removeCreator(weddingId, c.uid);
            await refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Couldn't remove them.");
        }
    };

    return (
        <Card
            title="Who can edit this wedding"
            description={
                isOwner
                    ? "Add a partner, parent or planner as a creator. They can edit everything here, including the guest list and RSVPs."
                    : "You're a creator on this wedding, so you can edit everything here. Only the account that made it can add or remove creators."
            }
        >
            {!saved ? (
                <p className="text-sm text-muted-foreground">Save your wedding first, then you can add a creator.</p>
            ) : error ? (
                <p className="text-sm text-muted-foreground">{error}</p>
            ) : creators === null ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 size={14} className="animate-spin" /> Loading…
                </p>
            ) : (
                <div className="space-y-5">
                    <ul className="divide-y rounded-xl border">
                        {creators.map((c) => (
                            <li key={c.uid} className="flex items-center justify-between gap-3 px-4 py-3">
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">
                                        {c.displayName || c.email || "Creator"}
                                        {c.uid === myUid && <span className="font-normal text-muted-foreground"> (you)</span>}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {c.isOwner ? "Made this wedding" : "Creator"}
                                        {c.email && c.displayName ? ` · ${c.email}` : ""}
                                    </p>
                                </div>
                                {isOwner && !c.isOwner && (
                                    <Button variant="ghost" size="sm" onClick={() => remove(c)} aria-label={`Remove ${c.displayName || c.email}`}>
                                        Remove
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>

                    {invites.length > 0 && (
                        <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Waiting to join</p>
                            <ul className="space-y-2">
                                {invites.map((i) => (
                                    <li key={i.code} className="flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm">
                                        <span className="min-w-0 truncate">
                                            <span className="font-mono font-medium">{formatCode(i.code)}</span>
                                            {i.name && <span className="text-muted-foreground"> · {i.name}</span>}
                                        </span>
                                        {isOwner && (
                                            <span className="flex shrink-0 gap-1">
                                                <Button variant="ghost" size="sm" onClick={() => copy(i.code)}>
                                                    <Copy /> Copy
                                                </Button>
                                                <Button variant="ghost" size="sm" onClick={() => cancel(i.code)} aria-label={`Cancel code ${formatCode(i.code)}`}>
                                                    <X /> Cancel
                                                </Button>
                                            </span>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {isOwner && (
                        <div className="rounded-xl bg-muted/50 p-4">
                            {newCode ? (
                                <div className="space-y-3">
                                    <p className="text-sm text-foreground">
                                        Send them this code. It works once and lasts 30 days.
                                    </p>
                                    <p className="font-mono text-2xl font-semibold tracking-widest">{formatCode(newCode)}</p>
                                    <div className="flex flex-wrap gap-2">
                                        <Button variant="brand" size="sm" onClick={() => copy(newCode)}>
                                            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy invitation"}
                                        </Button>
                                        <Button variant="outline" size="sm" onClick={() => setNewCode(null)}>
                                            Done
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                    <Field label="Their name" optional htmlFor="creator-name" className="flex-1">
                                        <TextInput
                                            id="creator-name"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            placeholder="e.g. Jordan"
                                            maxLength={80}
                                        />
                                    </Field>
                                    <Button variant="brand" onClick={add} disabled={busy}>
                                        {busy ? <Loader2 className="animate-spin" /> : <UserPlus />} Add a creator
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </Card>
    );
}
