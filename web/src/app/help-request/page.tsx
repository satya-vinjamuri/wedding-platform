"use client";

// Help: a signed-in couple sends a question to the WedDesigner team.

import { useEffect, useState } from "react";
import { addDoc, collection, doc, getDoc } from "firebase/firestore";
import { CheckCircle2 } from "lucide-react";
import { db } from "@/lib/firebaseConfig";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, Field, PageHeader, TextArea, TextInput } from "@/components/dashboard/ui";
import AccountShell from "@/components/dashboard/AccountShell";

const empty = { firstName: "", lastName: "", email: "", message: "" };

export default function HelpRequest() {
    const { user } = useAuth();
    const [form, setForm] = useState(empty);
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!user) return;
        getDoc(doc(db, "users", user.uid))
            .then((snap) => {
                const data = snap.exists() ? snap.data() : {};
                const [firstName = "", ...rest] = String(data.name || user.displayName || "").split(" ");
                setForm((prev) => ({ ...prev, firstName, lastName: rest.join(" "), email: data.email || user.email || "" }));
            })
            .catch(() => setForm((prev) => ({ ...prev, email: user.email || "" })));
    }, [user]);

    const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm((prev) => ({ ...prev, [key]: e.target.value }));

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSending(true);
        setError("");
        try {
            // Field names match what the admin page reads.
            await addDoc(collection(db, "helpRequest"), {
                ...form,
                userId: user?.uid || "",
                responded: "",
                respondedDate: "",
                timestamp: new Date().toISOString(),
            });
            fetch("/api/send-alert", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type: "Help Request" }),
            }).catch(() => undefined);
            setSent(true);
            setForm((prev) => ({ ...prev, message: "" }));
        } catch (err) {
            console.error("Help request failed:", err);
            setError("We couldn't send your message. Please try again.");
        }
        setSending(false);
    };

    return (
        <AccountShell>
            <PageHeader eyebrow="Help" title="How can we help?" description="Tell us what you're stuck on and we'll reply by email, usually within a day." />
            {sent ? (
                <Card>
                    <div className="flex flex-col items-center py-6 text-center">
                        <CheckCircle2 className="text-success" size={36} />
                        <p className="mt-3 text-lg font-medium text-foreground">Message sent</p>
                        <p className="mt-1 text-sm text-muted-foreground">We&rsquo;ll get back to you at {form.email}.</p>
                        <Button variant="outline" className="mt-5" onClick={() => setSent(false)}>
                            Send another message
                        </Button>
                    </div>
                </Card>
            ) : (
                <Card>
                    <form onSubmit={submit} className="space-y-5">
                        <div className="grid gap-5 sm:grid-cols-2">
                            <Field label="First name" htmlFor="help-first">
                                <TextInput id="help-first" value={form.firstName} onChange={set("firstName")} required />
                            </Field>
                            <Field label="Last name" htmlFor="help-last">
                                <TextInput id="help-last" value={form.lastName} onChange={set("lastName")} />
                            </Field>
                        </div>
                        <Field label="Email" htmlFor="help-email">
                            <TextInput id="help-email" type="email" value={form.email} onChange={set("email")} required />
                        </Field>
                        <Field label="Message" htmlFor="help-message">
                            <TextArea id="help-message" rows={6} value={form.message} onChange={set("message")} placeholder="What were you trying to do, and what happened?" required />
                        </Field>
                        {error && (
                            <p role="alert" className="text-sm font-medium text-destructive">
                                {error}
                            </p>
                        )}
                        <Button type="submit" disabled={sending}>
                            {sending ? "Sending…" : "Send message"}
                        </Button>
                    </form>
                </Card>
            )}
        </AccountShell>
    );
}
