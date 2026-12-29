"use client";

// The couple's story as short chapters, each with an optional photo.

import React from "react";
import { ArrowDown, ArrowUp, BookHeart, Plus, Trash2 } from "lucide-react";
import { FormState, StorySection } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Field, IconButton, PhotoPicker, TextArea, TextInput, Toggle } from "@/components/dashboard/ui";

interface OurStoryProps {
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
}

const TITLE_IDEAS = ["How we met", "The first date", "The proposal", "Our journey", "Where we are now"];

const OurStory: React.FC<OurStoryProps> = ({ form, setForm }) => {
    const sections = form.storySections || [];

    const update = (next: StorySection[]) => setForm((prev) => ({ ...prev, storySections: next }));
    const patch = (index: number, changes: Partial<StorySection>) =>
        update(sections.map((s, i) => (i === index ? { ...s, ...changes } : s)));
    const move = (index: number, by: number) => {
        const next = [...sections];
        const [item] = next.splice(index, 1);
        next.splice(index + by, 0, item);
        update(next);
    };
    const add = () => {
        const title = TITLE_IDEAS.find((t) => !sections.some((s) => s.title === t)) || "";
        update([...sections, { title, paragraph: "", image: null, imageUrl: "" }]);
    };

    return (
        <Card
            title="Our story"
            description="Tell guests how you got here, in a few short chapters."
            actions={
                <Toggle
                    checked={!!form.enableStory}
                    onCheckedChange={(v) => setForm((prev) => ({ ...prev, enableStory: v }))}
                    label="Show our story"
                />
            }
        >
            {!form.enableStory ? (
                <p className="text-sm text-muted-foreground">Switch this on to add your story to the site.</p>
            ) : sections.length === 0 ? (
                <EmptyState
                    icon={<BookHeart size={20} />}
                    title="Start with how you met"
                    description="A chapter or two is plenty. Guests love the details only you two know."
                    action={
                        <Button onClick={add}>
                            <Plus /> Add a chapter
                        </Button>
                    }
                />
            ) : (
                <div className="space-y-4">
                    {sections.map((section, idx) => (
                        <div key={idx} className="rounded-xl border bg-background/60 p-4 sm:p-5">
                            <div className="mb-4 flex items-center justify-between">
                                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Chapter {idx + 1}</p>
                                <div className="flex gap-0.5">
                                    <IconButton label="Move up" disabled={idx === 0} onClick={() => move(idx, -1)} className="disabled:opacity-30">
                                        <ArrowUp size={15} />
                                    </IconButton>
                                    <IconButton label="Move down" disabled={idx === sections.length - 1} onClick={() => move(idx, 1)} className="disabled:opacity-30">
                                        <ArrowDown size={15} />
                                    </IconButton>
                                    <IconButton
                                        label="Delete chapter"
                                        tone="danger"
                                        onClick={() => window.confirm("Delete this chapter?") && update(sections.filter((_, i) => i !== idx))}
                                    >
                                        <Trash2 size={15} />
                                    </IconButton>
                                </div>
                            </div>
                            <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
                                <PhotoPicker
                                    file={section.image}
                                    savedUrl={section.imageUrl}
                                    onPick={(file) => patch(idx, { image: file })}
                                    onRemove={() => patch(idx, { image: null, imageUrl: "" })}
                                    aspect="aspect-square"
                                    label="Add a photo"
                                    hint="Optional"
                                />
                                <div className="space-y-4">
                                    <Field label="Title" htmlFor={`story-title-${idx}`}>
                                        <TextInput
                                            id={`story-title-${idx}`}
                                            list="story-title-ideas"
                                            value={section.title}
                                            placeholder="How we met"
                                            onChange={(e) => patch(idx, { title: e.target.value })}
                                        />
                                    </Field>
                                    <Field label="The story" htmlFor={`story-text-${idx}`}>
                                        <TextArea
                                            id={`story-text-${idx}`}
                                            rows={5}
                                            value={section.paragraph}
                                            placeholder="It was a rainy Tuesday in Boston…"
                                            onChange={(e) => patch(idx, { paragraph: e.target.value })}
                                        />
                                    </Field>
                                </div>
                            </div>
                        </div>
                    ))}
                    <datalist id="story-title-ideas">
                        {TITLE_IDEAS.map((t) => (
                            <option key={t} value={t} />
                        ))}
                    </datalist>
                    <Button variant="outline" onClick={add}>
                        <Plus /> Add a chapter
                    </Button>
                </div>
            )}
        </Card>
    );
};

export default OurStory;
