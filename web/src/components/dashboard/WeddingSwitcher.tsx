"use client";

// In the dashboard sidebar: which wedding you're editing, when you can edit
// more than one (your own and any you're a creator/admin of), and a place to
// enter a creator code someone sent you.

import React, { useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import { Select, TextInput } from "@/components/dashboard/ui";
import { Button } from "@/components/ui/button";
import type { EditableWedding } from "@/lib/currentWedding";
import { joinWithCode } from "@/lib/members";

type Props = {
    myUid: string;
    weddings: EditableWedding[];
    hasOwnWedding: boolean;
    currentId: string;
    onSwitch: (weddingId: string) => void;
    /** After a code is accepted: refresh the list, and open it if it's a creator code. */
    onJoined: (weddingId: string, isCreator: boolean) => void;
};

export default function WeddingSwitcher({ myUid, weddings, hasOwnWedding, currentId, onSwitch, onJoined }: Props) {
    const [joining, setJoining] = useState(false);
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);

    // Your own wedding is always a choice, even before you start one.
    const options = [
        ...weddings.filter((w) => !w.isOwner),
        { weddingId: myUid, isOwner: true, coupleName: "", websiteSlug: "", weddingDate: "" },
    ];
    const ownLabel = () => {
        const named = weddings.find((x) => x.isOwner)?.coupleName;
        return hasOwnWedding ? `Your wedding${named ? ` (${named})` : ""}` : "Start your own wedding";
    };
    const label = (w: EditableWedding) => (w.isOwner ? ownLabel() : `${w.coupleName || "A wedding"} · creator`);

    const join = async () => {
        setBusy(true);
        try {
            const w = await joinWithCode(code);
            const isCreator = w.role === "couple";
            toast.success(isCreator ? `You can now edit ${w.coupleName || "this wedding"}.` : "You've joined the wedding. Open it in the WedDesigner app.");
            setCode("");
            setJoining(false);
            onJoined(w.weddingId, isCreator);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "That code didn't work.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="mt-3 space-y-2 border-t pt-3">
            {options.length > 1 && (
                <label className="block">
                    <span className="mb-1 block text-xs text-muted-foreground">Editing</span>
                    <Select value={currentId} onChange={(e) => onSwitch(e.target.value)} aria-label="Wedding you're editing" className="h-9">
                        {options.map((w) => (
                            <option key={w.weddingId} value={w.weddingId}>
                                {label(w)}
                            </option>
                        ))}
                    </Select>
                </label>
            )}
            {joining ? (
                <div className="space-y-2">
                    <TextInput
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="ABCD-EFGH"
                        aria-label="Invitation code"
                        autoFocus
                        className="h-9 font-mono uppercase"
                        onKeyDown={(e) => e.key === "Enter" && code.trim() && !busy && join()}
                    />
                    <div className="flex gap-2">
                        <Button size="sm" variant="brand" onClick={join} disabled={busy || !code.trim()}>
                            {busy && <Loader2 className="animate-spin" />} Join
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setJoining(false)}>
                            Cancel
                        </Button>
                    </div>
                </div>
            ) : (
                <button type="button" onClick={() => setJoining(true)} className="flex items-center gap-1.5 text-xs text-muted-foreground transition hover:text-foreground">
                    <KeyRound size={13} /> Have a code? Join a wedding
                </button>
            )}
        </div>
    );
}
