/* eslint-disable @next/next/no-img-element -- previews are blob: and Firebase Storage URLs */
"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormState, PartyMember } from "@/types/FormState";
import { weddingPartyRoles } from "@/types/WeddingParty";
import { PartySide, initials, sideLabel } from "@/lib/weddingParty";
import { usePhotoSrc } from "@/lib/usePhotoSrc";
import { Card, Field, IconButton, PageHeader, Select, StepNav, TextInput } from "@/components/dashboard/ui";
import { ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";

type WeddingProps = {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
};

type Editing = { side: PartySide; index: number; isNew: boolean };

const emptyMember = (): PartyMember => ({ name: "", role: "", relation: "", image: null, imageUrl: null });

function Avatar({ member, size }: { member: PartyMember; size: "sm" | "lg" }) {
    const src = usePhotoSrc(member.image, member.imageUrl);
    const box = size === "sm" ? "h-14 w-14 text-base" : "h-40 w-32 text-3xl";
    const shape = size === "sm" ? "rounded-full" : "rounded-2xl";

    return src ? (
        <img src={src} alt={member.name || "Photo"} className={`${box} ${shape} shrink-0 object-cover ring-1 ring-foreground/5`} />
    ) : (
        <div className={`${box} ${shape} flex shrink-0 items-center justify-center bg-gradient-to-br from-brand-soft to-muted font-serif text-brand/60 ring-1 ring-foreground/5`}>
            {member.name ? initials(member.name) : <ImagePlus className="h-1/3 w-1/3 text-muted-foreground" />}
        </div>
    );
}

function MemberRow({ member, onEdit, onRemove }: { member: PartyMember; onEdit: () => void; onRemove: () => void }) {
    return (
        <div className="group flex items-center gap-4 rounded-xl border bg-card p-3 shadow-xs transition hover:border-brand/30 hover:shadow-card">
            <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                <Avatar member={member} size="sm" />
                <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{member.name || "Unnamed"}</p>
                    {member.role && (
                        <span className="mt-1 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-brand">
                            {member.role}
                        </span>
                    )}
                    {member.relation && <p className="mt-0.5 truncate text-xs text-muted-foreground">{member.relation}</p>}
                </div>
            </button>
            <div className="flex shrink-0 gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <IconButton label={`Edit ${member.name || "member"}`} onClick={onEdit}>
                    <Pencil size={15} />
                </IconButton>
                <IconButton label={`Remove ${member.name || "member"}`} tone="danger" onClick={onRemove}>
                    <Trash2 size={15} />
                </IconButton>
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
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="Wedding party & family"
                description="Introduce the people standing with you. Parents, siblings and grandparents appear in their own Family section on your site."
            />

            <div className="grid gap-6 md:grid-cols-2">
                {sides.map((side) => {
                    const members = form.weddingParty[side];
                    return (
                        <Card
                            key={side}
                            title={<span className="font-serif text-xl font-normal">{label(side)}</span>}
                            actions={
                                <span className="text-xs text-muted-foreground">
                                    {members.length} {members.length === 1 ? "person" : "people"}
                                </span>
                            }
                            className="bg-secondary/30"
                        >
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
                                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-input py-4 text-sm font-medium text-muted-foreground transition hover:border-brand/50 hover:bg-card hover:text-brand"
                                >
                                    <Plus size={16} /> Add to {label(side)}
                                </button>
                            </div>
                        </Card>
                    );
                })}
            </div>

            <Dialog open={!!editing && !!current} onOpenChange={(open) => !open && closeEditor()}>
                {editing && current && (
                    <DialogContent className="sm:max-w-xl">
                        <DialogTitle className="font-serif text-2xl font-normal">
                            {editing.isNew ? "Add a person" : "Edit person"}
                        </DialogTitle>
                        <DialogDescription>{label(editing.side)}</DialogDescription>

                        <div className="flex flex-col gap-6 sm:flex-row">
                            <div className="flex flex-col items-center gap-2">
                                <Avatar member={current} size="lg" />
                                <label className="cursor-pointer text-sm font-medium text-brand hover:underline">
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
                                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
                                    >
                                        <X size={12} /> Remove photo
                                    </button>
                                )}
                            </div>

                            <div className="flex-1 space-y-4">
                                <Field label="Name" htmlFor="party-name">
                                    <TextInput
                                        id="party-name"
                                        autoFocus
                                        value={current.name}
                                        placeholder="Full name"
                                        onChange={(e) => updateMember(editing.side, editing.index, { name: e.target.value })}
                                    />
                                </Field>
                                <Field label="Role" htmlFor="party-role">
                                    <Select
                                        id="party-role"
                                        value={current.role}
                                        onChange={(e) => updateMember(editing.side, editing.index, { role: e.target.value })}
                                    >
                                        <option value="">Select a role</option>
                                        {weddingPartyRoles.map((group) => (
                                            <optgroup key={group.label} label={group.label}>
                                                {group.options.map((role) => (
                                                    <option key={role} value={role}>{role}</option>
                                                ))}
                                            </optgroup>
                                        ))}
                                    </Select>
                                </Field>
                                <Field label="How you know them" htmlFor="party-relation" optional>
                                    <TextInput
                                        id="party-relation"
                                        value={current.relation}
                                        placeholder="e.g. College roommate"
                                        onChange={(e) => updateMember(editing.side, editing.index, { relation: e.target.value })}
                                    />
                                </Field>
                            </div>
                        </div>

                        <div className="flex items-center justify-between border-t pt-4">
                            <Button
                                variant="ghost"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => removeMember(editing.side, editing.index)}
                            >
                                <Trash2 /> Remove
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
                                <Button onClick={() => setEditing(null)}>
                                    Done
                                </Button>
                            </div>
                        </div>
                    </DialogContent>
                )}
            </Dialog>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
};

export default WeddingParty;
