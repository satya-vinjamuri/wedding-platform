"use client";

// Shown instead of a password-protected wedding site. The password is checked
// on the server, which remembers the guest with a cookie.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import type { SiteTheme } from "@/lib/theme";

export default function PasswordGate({ slug, coupleNames, theme }: { slug: string; coupleNames: string; theme: SiteTheme }) {
    const router = useRouter();
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [checking, setChecking] = useState(false);

    const unlock = async (e: React.FormEvent) => {
        e.preventDefault();
        setChecking(true);
        setError("");
        try {
            const res = await fetch("/api/site/unlock", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ slug, password }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(data.error || "That password isn't right.");
                setChecking(false);
                return;
            }
            router.refresh();
        } catch {
            setError("We couldn't check the password. Please try again.");
            setChecking(false);
        }
    };

    return (
        <main
            data-wedding-site
            className="flex min-h-screen items-center justify-center px-6"
            style={{ backgroundColor: theme.bg, color: theme.ink }}
        >
            <form onSubmit={unlock} className="w-full max-w-sm text-center">
                <span
                    className="mx-auto flex h-12 w-12 items-center justify-center rounded-full"
                    style={{ backgroundColor: `color-mix(in srgb, ${theme.ink} 10%, transparent)` }}
                >
                    <Lock size={20} />
                </span>
                <h1 className="mt-6 text-4xl leading-tight sm:text-5xl" style={{ fontFamily: theme.font }}>
                    {coupleNames}
                </h1>
                <p className="mt-3 font-sans text-sm opacity-75">Enter the password from your invitation to see our wedding site.</p>
                <input
                    type="password"
                    autoFocus
                    aria-label="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="mt-6 w-full rounded-xl border bg-white px-4 py-3 font-sans text-base text-gray-900 focus:outline-none focus:ring-2"
                    style={{ borderColor: `color-mix(in srgb, ${theme.ink} 25%, transparent)` }}
                    required
                />
                {error && (
                    <p role="alert" className="mt-3 font-sans text-sm font-medium">
                        {error}
                    </p>
                )}
                <button
                    type="submit"
                    disabled={checking}
                    className="mt-4 w-full rounded-xl px-4 py-3 font-sans font-semibold transition hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: theme.ink, color: theme.bg }}
                >
                    {checking ? "Checking…" : "Enter"}
                </button>
            </form>
        </main>
    );
}
