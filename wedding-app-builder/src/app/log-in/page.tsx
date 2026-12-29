/* eslint-disable @next/next/no-img-element -- small static icon */
"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { CalendarDays, Check, MailCheck, Users } from "lucide-react";
import { signup, login, loginWithGoogle } from "@/lib/authService";
import { auth } from "@/lib/firebaseConfig";
import { Button } from "@/components/ui/button";
import { Field, TextInput } from "@/components/dashboard/ui";
import { Wordmark } from "@/components/marketing/SiteHeader";
import { PhoneShot } from "@/components/marketing/ui";

// Firebase error codes, in words a couple would understand.
function friendlyError(err: unknown): string {
    const code = (err as { code?: string })?.code || "";
    const messages: Record<string, string> = {
        "auth/invalid-credential": "That email and password don't match. Please try again.",
        "auth/wrong-password": "That email and password don't match. Please try again.",
        "auth/user-not-found": "We couldn't find an account with that email.",
        "auth/email-already-in-use": "There's already an account with that email. Try logging in.",
        "auth/weak-password": "Please choose a password with at least 6 characters.",
        "auth/invalid-email": "That email address doesn't look right.",
        "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
        "auth/popup-closed-by-user": "The Google window was closed before signing in.",
    };
    return messages[code] || (err as Error)?.message || "Something went wrong. Please try again.";
}

function LoginForm() {
    const router = useRouter();
    const params = useSearchParams();
    const [isSignup, setIsSignup] = useState(params.get("mode") !== "login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [updatesOptIn, setUpdatesOptIn] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            if (user) router.push("/app-info");
        });
        return () => unsubscribe();
    }, [router]);

    const switchMode = () => {
        setIsSignup((v) => !v);
        setError("");
        setNotice("");
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setNotice("");
        if (isSignup && password !== confirmPassword) {
            setError("Those passwords don't match.");
            return;
        }
        setBusy(true);
        try {
            if (isSignup) {
                await signup(email, password, name, updatesOptIn);
                setNotice("Check your inbox: we sent a link to verify your email. Once you've clicked it, log in here.");
                setIsSignup(false);
                setPassword("");
                setConfirmPassword("");
            } else {
                await login(email, password);
                router.push("/app-info");
            }
        } catch (err) {
            setError(friendlyError(err));
        } finally {
            setBusy(false);
        }
    };

    const google = async () => {
        setError("");
        try {
            await loginWithGoogle();
            router.push("/app-info");
        } catch (err) {
            setError(friendlyError(err));
        }
    };

    return (
        <div className="w-full max-w-sm">
            <h1 className="font-serif text-4xl leading-tight text-foreground">{isSignup ? "Start your wedding" : "Welcome back"}</h1>
            <p className="mt-2 text-muted-foreground">
                {isSignup ? "Create a free account. Nothing is shared until you publish." : "Log in to keep planning."}
            </p>

            <Button type="button" variant="outline" size="lg" className="mt-8 w-full" onClick={google}>
                <img src="/google_icon.png" alt="" width={18} height={18} /> Continue with Google
            </Button>

            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" /> or with email <span className="h-px flex-1 bg-border" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                {isSignup && (
                    <Field label="Your name" htmlFor="name">
                        <TextInput id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
                    </Field>
                )}
                <Field label="Email" htmlFor="email">
                    <TextInput id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </Field>
                <Field label="Password" htmlFor="password" hint={isSignup ? "At least 6 characters." : undefined}>
                    <TextInput
                        id="password"
                        type="password"
                        autoComplete={isSignup ? "new-password" : "current-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                </Field>
                {isSignup && (
                    <>
                        <Field label="Confirm password" htmlFor="confirm">
                            <TextInput
                                id="confirm"
                                type="password"
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                required
                            />
                        </Field>
                        <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
                            <input
                                type="checkbox"
                                checked={updatesOptIn}
                                onChange={() => setUpdatesOptIn(!updatesOptIn)}
                                className="mt-0.5 h-4 w-4 accent-[rgb(var(--brand))]"
                            />
                            Email me product updates and tips
                        </label>
                    </>
                )}

                {error && (
                    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                        {error}
                    </p>
                )}
                {notice && (
                    <p role="status" className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
                        {notice}
                    </p>
                )}

                <Button type="submit" size="lg" className="w-full" disabled={busy}>
                    {busy ? "One moment…" : isSignup ? "Create account" : "Log in"}
                </Button>
            </form>

            <p className="mt-6 text-center text-sm text-muted-foreground">
                {isSignup ? "Already have an account?" : "New here?"}{" "}
                <button type="button" onClick={switchMode} className="font-medium text-brand hover:underline">
                    {isSignup ? "Log in" : "Create an account"}
                </button>
            </p>
        </div>
    );
}

export default function LoginPage() {
    return (
        <div className="grid min-h-screen font-sans lg:grid-cols-[1fr_1fr]">
            <div className="flex flex-col px-6 py-8 sm:px-12">
                <Wordmark />
                <div className="flex flex-1 items-center justify-center py-12">
                    <Suspense>
                        <LoginForm />
                    </Suspense>
                </div>
            </div>

            <aside className="relative hidden overflow-hidden bg-secondary/60 lg:flex lg:flex-col lg:items-center lg:justify-center lg:px-12">
                <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-soft blur-3xl" />
                <PhoneShot src="/assets/itinerary_light.png" alt="A wedding itinerary in the guest app" className="relative w-[300px]" />
                <ul className="relative mt-4 space-y-2.5 text-sm">
                    {[
                        { icon: <CalendarDays size={15} />, text: "A schedule for every event of the weekend" },
                        { icon: <MailCheck size={15} />, text: "RSVPs per event, counted for you" },
                        { icon: <Users size={15} />, text: "Website and guest app from one dashboard" },
                    ].map(({ icon, text }) => (
                        <li key={text} className="flex items-center gap-3">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-card text-brand shadow-xs">{icon}</span>
                            {text}
                        </li>
                    ))}
                    <li className="flex items-center gap-3 pt-1 text-muted-foreground">
                        <Check size={15} className="ml-1.5 text-success" /> Free to start
                    </li>
                </ul>
            </aside>
        </div>
    );
}
