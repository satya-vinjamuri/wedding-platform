"use client";

// "FAQs & contacts": answers to common guest questions, who to call on the day,
// privacy passwords and guest reminders in the app.

import React from "react";
import { Lock, MessageCircleQuestion, Phone, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { FormState } from "@/types/FormState";
import { CUSTOM_QUESTION_KEY, faqQuestion } from "@/lib/faq";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Field, IconButton, PageHeader, StepNav, TextArea, TextInput, ToggleRow } from "@/components/dashboard/ui";
import Notifications from "./Notifications";

type FAQItem = FormState["faqs"][number];

type Props = {
    form: FormState;
    handleChange: (field: keyof FormState, value: unknown) => void;
    goNext: () => void;
    goBack: () => void;
};

const COMMON_QUESTIONS = [
    "What time should we arrive?",
    "Is there a dress code?",
    "Will there be parking available?",
    "Are kids allowed?",
    "Can I bring a plus-one?",
    "What's the venue address?",
];

const Settings: React.FC<Props> = ({ form, handleChange, goNext, goBack }) => {
    const faqs = form.faqs || [];
    const contacts = form.contactInfo || [];

    const setFaqs = (next: FAQItem[]) => handleChange("faqs", next);
    const setQuestion = (index: number, text: string) =>
        setFaqs(
            faqs.map((f, i) =>
                i !== index ? f : f.question === CUSTOM_QUESTION_KEY ? { ...f, customQuestion: text } : { ...f, question: text }
            )
        );
    const addFaq = (question = "") => setFaqs([...faqs, { question, answer: "", customQuestion: "" }]);

    const usedQuestions = new Set(faqs.map((f) => faqQuestion(f).toLowerCase()));
    const suggestions = COMMON_QUESTIONS.filter((q) => !usedQuestions.has(q.toLowerCase()));

    const setContacts = (next: FormState["contactInfo"]) => handleChange("contactInfo", next);

    return (
        <div>
            <PageHeader
                eyebrow="Your wedding"
                title="FAQs & contacts"
                description="Answer the questions guests always ask, so they don't have to text you."
            />

            <div className="space-y-6">
                <Card
                    title="Questions & answers"
                    actions={
                        faqs.length > 0 && (
                            <Button variant="ghost" size="sm" onClick={() => addFaq()}>
                                <Plus /> Add question
                            </Button>
                        )
                    }
                >
                    {faqs.length === 0 ? (
                        <EmptyState
                            icon={<MessageCircleQuestion size={20} />}
                            title="No questions yet"
                            description="Pick a common one below or write your own."
                            action={
                                <Button variant="outline" onClick={() => addFaq()}>
                                    <Plus /> Write a question
                                </Button>
                            }
                        />
                    ) : (
                        <div className="space-y-3">
                            {faqs.map((faq, index) => (
                                <div key={index} className="rounded-xl border bg-background/60 p-4">
                                    <div className="flex gap-2">
                                        <div className="min-w-0 flex-1 space-y-3">
                                            <TextInput
                                                aria-label={`Question ${index + 1}`}
                                                value={faqQuestion(faq)}
                                                placeholder="Question"
                                                className="font-medium"
                                                onChange={(e) => setQuestion(index, e.target.value)}
                                            />
                                            <TextArea
                                                aria-label={`Answer ${index + 1}`}
                                                rows={2}
                                                className="min-h-[72px]"
                                                value={faq.answer}
                                                placeholder="Your answer"
                                                onChange={(e) => setFaqs(faqs.map((f, i) => (i === index ? { ...f, answer: e.target.value } : f)))}
                                            />
                                        </div>
                                        <IconButton label={`Remove question ${index + 1}`} tone="danger" onClick={() => setFaqs(faqs.filter((_, i) => i !== index))}>
                                            <Trash2 size={15} />
                                        </IconButton>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {suggestions.length > 0 && (
                        <div className="mt-5">
                            <p className="mb-2 text-sm text-muted-foreground">Common questions</p>
                            <div className="flex flex-wrap gap-2">
                                {suggestions.map((q) => (
                                    <button
                                        key={q}
                                        type="button"
                                        onClick={() => addFaq(q)}
                                        className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm shadow-xs transition hover:border-brand/50 hover:text-brand"
                                    >
                                        <Plus size={13} /> {q}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </Card>

                <Card
                    title="Day-of contacts"
                    description="Who guests can call or text for help, like your planner or a best friend."
                    actions={
                        contacts.length > 0 && (
                            <Button variant="ghost" size="sm" onClick={() => setContacts([...contacts, { name: "", phone: "", email: "" }])}>
                                <Plus /> Add contact
                            </Button>
                        )
                    }
                >
                    {contacts.length === 0 ? (
                        <EmptyState
                            icon={<Phone size={20} />}
                            title="No contacts yet"
                            action={
                                <Button variant="outline" onClick={() => setContacts([{ name: "", phone: "", email: "" }])}>
                                    <Plus /> Add a contact
                                </Button>
                            }
                        />
                    ) : (
                        <div className="space-y-3">
                            {contacts.map((contact, index) => (
                                <div key={index} className="flex items-end gap-2">
                                    <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                                        <Field label="Name" htmlFor={`contact-name-${index}`} className={index > 0 ? "[&>label]:sm:sr-only" : ""}>
                                            <TextInput
                                                id={`contact-name-${index}`}
                                                value={contact.name}
                                                placeholder="e.g. Meera (planner)"
                                                onChange={(e) => setContacts(contacts.map((c, i) => (i === index ? { ...c, name: e.target.value } : c)))}
                                            />
                                        </Field>
                                        <Field label="Phone" htmlFor={`contact-phone-${index}`} className={index > 0 ? "[&>label]:sm:sr-only" : ""}>
                                            <TextInput
                                                id={`contact-phone-${index}`}
                                                type="tel"
                                                value={contact.phone}
                                                placeholder="(555) 123-4567"
                                                onChange={(e) => setContacts(contacts.map((c, i) => (i === index ? { ...c, phone: e.target.value } : c)))}
                                            />
                                        </Field>
                                    </div>
                                    <IconButton label={`Remove ${contact.name || "contact"}`} tone="danger" className="mb-1" onClick={() => setContacts(contacts.filter((_, i) => i !== index))}>
                                        <Trash2 size={15} />
                                    </IconButton>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>

                <Card title="Privacy" description="Keep your wedding details to the people you invite.">
                    <div className="divide-y">
                        <ToggleRow
                            icon={<Lock size={18} />}
                            title="Guest password"
                            description="Guests enter this before they can see your site or open your wedding in the app."
                            checked={!!form.enablePassword}
                            onCheckedChange={(v) => handleChange("enablePassword", v)}
                        >
                            <Field label="Password" htmlFor="guest-password" hint="Share it on your invitations.">
                                <TextInput
                                    id="guest-password"
                                    className="max-w-xs"
                                    value={form.appPassword || ""}
                                    autoComplete="off"
                                    onChange={(e) => handleChange("appPassword", e.target.value)}
                                />
                            </Field>
                        </ToggleRow>
                        <ToggleRow
                            icon={<ShieldCheck size={18} />}
                            title="Admin password"
                            description="Opens the mobile app in admin mode, for you or your planner."
                            checked={!!form.enableAdminPassword}
                            onCheckedChange={(v) => handleChange("enableAdminPassword", v)}
                        >
                            <Field label="Admin password" htmlFor="admin-password" hint="Use something different from the guest password.">
                                <TextInput
                                    id="admin-password"
                                    className="max-w-xs"
                                    value={form.adminAppPassword || ""}
                                    autoComplete="off"
                                    onChange={(e) => handleChange("adminAppPassword", e.target.value)}
                                />
                            </Field>
                        </ToggleRow>
                    </div>
                </Card>

                <Notifications form={form} handleChange={handleChange} />
            </div>

            <StepNav onBack={goBack} onNext={goNext} />
        </div>
    );
};

export default Settings;
