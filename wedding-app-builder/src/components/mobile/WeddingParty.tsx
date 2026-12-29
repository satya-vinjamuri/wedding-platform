/* eslint-disable @next/next/no-img-element -- previews are blob: and Firebase Storage URLs */
"use client";

import React, { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormState, PartyMember } from "@/types/FormState";
import { weddingPartyRoles } from "@/types/WeddingParty";
import { PartySide, initials, sideLabel } from "@/lib/weddingParty";
import { ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";

type WeddingProps = {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
};

type Editing = { side: PartySide; index: number; isNew: boolean };

const emptyMember = (): PartyMember => ({ name: "", role: "", relation: "", image: null, imageUrl: null });

// A just-picked File wins over the stored URL. Object URLs are revoked when
// the file changes or the component unmounts.
function usePhotoSrc(member: PartyMember): string | null {
    const [fileUrl, setFileUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!(member.image instanceof File)) {
            setFileUrl(null);
            return;
        }
        const url = URL.createObjectURL(member.image);
        setFileUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [member.image]);

    return fileUrl ?? member.imageUrl ?? null;
}

function Avatar({ member, size }: { member: PartyMember; size: "sm" | "lg" }) {
    const src = usePhotoSrc(member);
    const box = size === "sm" ? "h-14 w-14 text-base" : "h-40 w-32 text-3xl";
    const shape = size === "sm" ? "rounded-full" : "rounded-2xl";

    return src ? (
        <img src={src} alt={member.name || "Photo"} className={`${box} ${shape} shrink-0 object-cover ring-1 ring-black/5`} />
    ) : (
        <div className={`${box} ${shape} flex shrink-0 items-center justify-center bg-gradient-to-br from-rose-100 to-stone-100 font-serif text-rose-900/50 ring-1 ring-black/5`}>
            {member.name ? initials(member.name) : <ImagePlus className="h-1/3 w-1/3 text-stone-400" />}
        </div>
    );
}

function MemberRow({ member, onEdit, onRemove }: { member: PartyMember; onEdit: () => void; onRemove: () => void }) {
    return (
        <div className="group flex items-center gap-4 rounded-xl border border-stone-200 bg-white p-3 shadow-sm transition hover:border-rose-200 hover:shadow">
            <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                <Avatar member={member} size="sm" />
                <div className="min-w-0">
                    <p className="truncate font-medium text-stone-900">{member.name || "Unnamed"}</p>
                    {member.role && (
                        <span className="mt-1 inline-block rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-rose-700">
                            {member.role}
                        </span>
                    )}
                    {member.relation && <p className="mt-0.5 truncate text-xs text-stone-500">{member.relation}</p>}
                </div>
            </button>
            <div className="flex shrink-0 gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <button type="button" onClick={onEdit} aria-label={`Edit ${member.name || "member"}`} className="rounded-md p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-800">
                    <Pencil size={16} />
                </button>
                <button type="button" onClick={onRemove} aria-label={`Remove ${member.name || "member"}`} className="rounded-md p-2 text-stone-500 hover:bg-red-50 hover:text-red-600">
                    <Trash2 size={16} />
                </button>
            </div>
        </div>
    );
}

const WeddingParty: React.FC<WeddingProps> = ({ form, setForm, goNext, goBack }) => {
    const [editing, setEditing] = useState<Editing | null>(null);

    const sides: PartySide[] = ["bride", "groom"];
    const label = (side: PartySide) => sideLabel(side, form.brideName, form.groomName);

    const setSide = (side: PartySide, update: (members: PartyMember[]) => PartyMember[]) =>
        setForm((prev) => ({
            ...prev,
            weddingParty: { ...prev.weddingParty, [side]: update([...prev.weddingParty[side]]) },
        }));

    const addMember = (side: PartySide) => {
        const index = form.weddingParty[side].length;
        setSide(side, (members) => [...members, emptyMember()]);
        setEditing({ side, index, isNew: true });
    };

    const removeMember = (side: PartySide, index: number) => {
        setSide(side, (members) => members.filter((_, i) => i !== index));
        setEditing(null);
    };

    const updateMember = (side: PartySide, index: number, changes: Partial<PartyMember>) =>
        setSide(side, (members) => members.map((m, i) => (i === index ? { ...m, ...changes } : m)));

    // Closing the dialog on a person who was just added and left blank drops them.
    const closeEditor = () => {
        if (editing?.isNew) {
            const m = form.weddingParty[editing.side][editing.index];
            if (m && !m.name.trim() && !m.role && !m.relation.trim() && !m.image) {
                removeMember(editing.side, editing.index);
                return;
            }
        }
        setEditing(null);
    };

    const current = editing ? form.weddingParty[editing.side][editing.index] : undefined;

    return (
        <div className="max-w-5xl space-y-8 pb-6">
            <header>
                <h2 className="text-2xl font-semibold text-pink-400">Wedding Party</h2>
                <p className="mt-1 text-sm text-stone-600">
                    Add the people standing with you. Family roles (parents, siblings, grandparents) appear in their own
                    Family section on your site.
                </p>
            </header>

            <div className="grid gap-6 md:grid-cols-2">
                {sides.map((side) => {
                    const members = form.weddingParty[side];
                    return (
                        <section key={side} className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4 sm:p-5">
                            <div className="mb-4 flex items-baseline justify-between">
                                <h3 className="font-serif text-xl text-stone-900">{label(side)}</h3>
                                <span className="text-xs text-stone-500">
                                    {members.length} {members.length === 1 ? "person" : "people"}
                                </span>
                            </div>
                            <div className="space-y-3">
                                {members.map((member, index) => (
                                    <MemberRow
                                        key={index}
                                        member={member}
                                        onEdit={() => setEditing({ side, index, isNew: false })}
                                        onRemove={() => removeMember(side, index)}
                                    />
                                ))}
                                <button
                                    type="button"
                                    onClick={() => addMember(side)}
                                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 py-4 text-sm font-medium text-stone-600 transition hover:border-rose-300 hover:bg-white hover:text-rose-700"
                                >
                                    <Plus size={16} /> Add to {label(side)}
                                </button>
                            </div>
                        </section>
                    );
                })}
            </div>

            <Dialog open={!!editing && !!current} onOpenChange={(open) => !open && closeEditor()}>
                {editing && current && (
                    <DialogContent className="max-w-xl rounded-2xl border border-stone-200 bg-white text-stone-900 shadow-xl">
                        <DialogTitle className="font-serif text-2xl">
                            {editing.isNew ? "Add a person" : "Edit person"}
                        </DialogTitle>
                        <DialogDescription className="text-stone-500">{label(editing.side)}</DialogDescription>

                        <div className="flex flex-col gap-6 sm:flex-row">
                            <div className="flex flex-col items-center gap-2">
                                <Avatar member={current} size="lg" />
                                <label className="cursor-pointer text-sm font-medium text-rose-700 hover:underline">
                                    {current.image || current.imageUrl ? "Change photo" : "Add photo"}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="sr-only"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) updateMember(editing.side, editing.index, { image: file });
                                            e.target.value = "";
                                        }}
                                    />
                                </label>
                                {(current.image || current.imageUrl) && (
                                    <button
                                        type="button"
                                        onClick={() => updateMember(editing.side, editing.index, { image: null, imageUrl: null })}
                                        className="flex items-center gap-1 text-xs text-stone-500 hover:text-red-600"
                                    >
                                        <X size={12} /> Remove photo
                                    </button>
                                )}
                            </div>

                            <div className="flex-1 space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="party-name">Name</Label>
                                    <Input
                                        id="party-name"
                                        autoFocus
                                        value={current.name}
                                        placeholder="Full name"
                                        onChange={(e) => updateMember(editing.side, editing.index, { name: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="party-role">Role</Label>
                                    <select
                                        id="party-role"
                                        value={current.role}
                                        onChange={(e) => updateMember(editing.side, editing.index, { role: e.target.value })}
                                        className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                                    >
                                        <option value="">Select a role</option>
                                        {weddingPartyRoles.map((group) => (
                                            <optgroup key={group.label} label={group.label}>
                                                {group.options.map((role) => (
                                                    <option key={role} value={role}>{role}</option>
                                                ))}
                                            </optgroup>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="party-relation">How you know them</Label>
                                    <Input
                                        id="party-relation"
                                        value={current.relation}
                                        placeholder="e.g. College roommate"
                                        onChange={(e) => updateMember(editing.side, editing.index, { relation: e.target.value })}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-stone-100 pt-4">
                            <Button
                                variant="ghost"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => removeMember(editing.side, editing.index)}
                            >
                                <Trash2 size={16} className="mr-1" /> Remove
                            </Button>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    disabled={!current.name.trim()}
                                    onClick={() => {
                                        const side = editing.side;
                                        setEditing(null);
                                        addMember(side);
                                    }}
                                >
                                    Save &amp; add another
                                </Button>
                                <Button className="bg-pink-400 font-bold text-white hover:bg-pink-500" onClick={() => setEditing(null)}>
                                    Done
                                </Button>
                            </div>
                        </div>
                    </DialogContent>
                )}
            </Dialog>

            <div className="flex justify-start gap-4">
                <Button variant="outline" className="font-bold" onClick={goBack}>Back</Button>
                <Button className="bg-pink-400 font-bold text-white" onClick={goNext}>Next</Button>
            </div>
        </div>
    );
};

export default WeddingParty;
