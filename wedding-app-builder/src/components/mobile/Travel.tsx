"use client";

// Venues and hotel blocks for out-of-town guests. Stored as plain text entries
// (venueDetails / hotelDetails) that the site and the app show as written.

import React from "react";
import { BedDouble, Landmark, Plus, Trash2 } from "lucide-react";
import { FormState } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, IconButton, PageHeader, StepNav, TextArea } from "@/components/dashboard/ui";

interface TravelProps {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    goNext: () => void;
    goBack: () => void;
}

type ListField = "venueDetails" | "hotelDetails";

const LISTS: { field: ListField; title: string; description: string; noun: string; icon: React.ReactNode; placeholder: string }[] = [
    {
        field: "venueDetails",
        title: "Venues",
        description: "Where things happen, with addresses and parking or shuttle notes.",
        noun: "venue",
        icon: <Landmark size={20} />,
        placeholder: "Meadowood Napa Valley\n900 Meadowood Ln, St Helena, CA\nFree valet parking at the main lodge.",
    },
    {
        field: "hotelDetails",
        title: "Hotels & room blocks",
        description: "Where guests can stay, with booking links, block codes and deadlines.",
        noun: "hotel",
        icon: <BedDouble size={20} />,
        placeholder: "Silverado Resort\nUse code SHARMAPATEL for our rate, book by May 1.\nhttps://…",
    },
];

const Travel: React.FC<TravelProps> = ({ form, setForm, goNext, goBack }) => {
    const update = (field: ListField, next: string[]) => setForm((prev) => ({ ...prev, [field]: next }));

    return (
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="Travel & stay"
                description="Everything out-of-town guests need to get there and find a place to sleep."
            />

            <div className="space-y-6">
                {LISTS.map(({ field, title, description, noun, icon, placeholder }) => {
                    const entries = form[field] || [];
                    const add = () => update(field, [...entries, ""]);
                    return (
                        <Card
                            key={field}
                            title={title}
                            description={description}
                            actions={
                                entries.length > 0 && (
                                    <Button variant="ghost" size="sm" onClick={add}>
                                        <Plus /> Add {noun}
                                    </Button>
                                )
                            }
                        >
                            {entries.length === 0 ? (
                                <EmptyState
                                    icon={icon}
                                    title={`No ${noun}s yet`}
                                    action={
                                        <Button variant="outline" onClick={add}>
                                            <Plus /> Add a {noun}
                                        </Button>
                                    }
                                />
                            ) : (
                                <div className="space-y-3">
                                    {entries.map((entry, idx) => (
                                        <div key={idx} className="flex gap-2">
                                            <TextArea
                                                aria-label={`${noun} ${idx + 1}`}
                                                rows={3}
                                                value={entry}
                                                placeholder={placeholder}
                                                onChange={(e) => update(field, entries.map((v, i) => (i === idx ? e.target.value : v)))}
                                            />
                                            <IconButton
                                                label={`Remove ${noun} ${idx + 1}`}
                                                tone="danger"
                                                onClick={() => update(field, entries.filter((_, i) => i !== idx))}
                                            >
                                                <Trash2 size={15} />
                                            </IconButton>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    );
                })}
            </div>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
};

export default Travel;
