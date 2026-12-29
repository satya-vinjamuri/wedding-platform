"use client";

import { useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { CheckCircle2, MessageSquareHeart } from "lucide-react";
import { db } from "@/lib/firebaseConfig";
import { Button } from "@/components/ui/button";
import SiteHeader from "@/components/marketing/SiteHeader";
import { Section, SectionHeading } from "@/components/marketing/ui";
import { Card, Field, TextArea, TextInput } from "@/components/dashboard/ui";

const EMPTY = { firstName: "", lastName: "", email: "", message: "" };

export default function ContactUsPage() {
    const [form, setForm] = useState(EMPTY);
    const [submitted, setSubmitted] = useState(false);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");

    const update = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSending(true);
        setError("");
        try {
            await addDoc(collection(db, "contactRequests"), {
                ...form,
                responded: "",
                respondedDate: "",
                timestamp: new Date().toISOString(),
            });
            await fetch("/api/send-alert", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type: "Contact Request" }),
            }).catch(() => undefined);
            setSubmitted(true);
            setForm(EMPTY);
        } catch (err) {
            console.error("Failed to submit contact request:", err);
            setError("Your message didn't send. Please try again.");
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="font-sans">
            <SiteHeader />
            <Section>
                <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr]">
                    <div>
                        <SectionHeading
                            align="left"
                            eyebrow="Contact"
                            title="We'd love to hear from you"
                            description="Questions, ideas or something not working the way you'd like? We're in beta, and your feedback shapes what we build next."
                        />
                        <div className="mt-8 flex items-start gap-3 rounded-2xl bg-secondary/60 p-5 text-sm">
                            <MessageSquareHeart size={18} className="mt-0.5 shrink-0 text-brand" />
                            <p className="text-muted-foreground">
                                Already planning with us? Use <span className="font-medium text-foreground">Help</span> in your dashboard so we can see your wedding.
                            </p>
                        </div>
                    </div>

                    <Card>
                        {submitted ? (
                            <div className="flex flex-col items-center py-10 text-center">
                                <CheckCircle2 size={36} className="text-success" />
                                <p className="mt-4 font-serif text-2xl">Thank you!</p>
                                <p className="mt-1 text-muted-foreground">Your message is on its way. We&apos;ll reply by email.</p>
                                <Button variant="outline" className="mt-6" onClick={() => setSubmitted(false)}>
                                    Send another message
                                </Button>
                            </div>
                        ) : (
                            <form className="space-y-4" onSubmit={handleSubmit}>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label="First name" htmlFor="firstName">
                                        <TextInput id="firstName" name="firstName" autoComplete="given-name" value={form.firstName} onChange={update} required />
                                    </Field>
                                    <Field label="Last name" htmlFor="lastName">
                                        <TextInput id="lastName" name="lastName" autoComplete="family-name" value={form.lastName} onChange={update} required />
                                    </Field>
                                </div>
                                <Field label="Email" htmlFor="email">
                                    <TextInput id="email" name="email" type="email" autoComplete="email" value={form.email} onChange={update} required />
                                </Field>
                                <Field label="Message" htmlFor="message">
                                    <TextArea id="message" name="message" rows={6} value={form.message} onChange={update} required />
                                </Field>
                                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                                <Button type="submit" size="lg" disabled={sending}>
                                    {sending ? "Sending…" : "Send message"}
                                </Button>
                            </form>
                        )}
                    </Card>
                </div>
            </Section>
        </div>
    );
}
