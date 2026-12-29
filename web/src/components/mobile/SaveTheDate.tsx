"use client";

// "Home page & story": the welcome photo, the countdown and, when switched on,
// the couple's story told in short chapters.

import React from "react";
import { Timer } from "lucide-react";
import { FormState } from "@/types/FormState";
import { Card, PageHeader, PhotoPicker, StepNav, ToggleRow } from "@/components/dashboard/ui";
import OurStory from "./OurStory";

interface SaveTheDateProps {
    goNext: () => void;
    goBack: () => void;
    form: FormState;
    setForm: React.Dispatch<React.SetStateAction<FormState>>;
    handleChange?: (field: keyof FormState, value: unknown) => void;
}

const SaveTheDate: React.FC<SaveTheDateProps> = ({ goNext, goBack, form, setForm }) => {
    return (
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="Home page & story"
                description="The first thing guests see when they open your site or the app."
            />

            <div className="space-y-6">
                <Card title="Welcome photo" description="A photo of the two of you. Landscape photos work best.">
                    <div className="grid gap-6 sm:grid-cols-[minmax(0,1.2fr)_1fr] sm:items-start">
                        <PhotoPicker
                            file={form.saveTheDateImage}
                            savedUrl={form.saveTheDateImageUrl}
                            onPick={(file) => setForm((prev) => ({ ...prev, saveTheDateImage: file }))}
                            onRemove={() => setForm((prev) => ({ ...prev, saveTheDateImage: null, saveTheDateImageUrl: "" }))}
                            aspect="aspect-[3/2]"
                            label="Add your welcome photo"
                            hint="JPG or PNG"
                        />
                        <div className="rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">
                            <p className="font-medium text-foreground">Tips for a great cover</p>
                            <ul className="mt-2 list-disc space-y-1 pl-4">
                                <li>Pick a photo with your faces near the middle.</li>
                                <li>Engagement or save-the-date photos work well.</li>
                                <li>You can swap it any time, even after publishing.</li>
                            </ul>
                        </div>
                    </div>
                </Card>

                <Card title="On the home page">
                    <div className="divide-y">
                        <ToggleRow
                            icon={<Timer size={18} />}
                            title="Countdown"
                            description="Show how many days are left until the wedding."
                            checked={!!form.enableCountdown}
                            onCheckedChange={(v) => setForm((prev) => ({ ...prev, enableCountdown: v }))}
                        />
                    </div>
                </Card>

                <OurStory form={form} setForm={setForm} />
            </div>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
};

export default SaveTheDate;
