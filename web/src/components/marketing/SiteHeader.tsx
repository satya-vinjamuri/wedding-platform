"use client";

// Header for the public pages (home, features, contact, find a couple, log in).

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
    { href: "/features", label: "Features" },
    { href: "/search", label: "Find a couple" },
    { href: "/contact-us", label: "Contact" },
];

export function Wordmark({ className }: { className?: string }) {
    return (
        <Link href="/" className={cn("font-serif text-2xl tracking-tight text-foreground", className)}>
            Wed<span className="text-brand">Designer</span>
        </Link>
    );
}

export default function SiteHeader() {
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 8);
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    useEffect(() => setOpen(false), [pathname]);

    return (
        <header
            className={cn(
                "sticky top-0 z-40 border-b transition-colors",
                scrolled || open ? "border-border bg-background/90 backdrop-blur" : "border-transparent bg-background"
            )}
        >
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
                <Wordmark />

                <nav className="hidden items-center gap-1 md:flex">
                    {NAV.map(({ href, label }) => (
                        <Link
                            key={href}
                            href={href}
                            className={cn(
                                "rounded-lg px-3 py-2 text-sm transition hover:text-foreground",
                                pathname === href ? "font-medium text-foreground" : "text-muted-foreground"
                            )}
                        >
                            {label}
                        </Link>
                    ))}
                </nav>

                <div className="hidden items-center gap-2 md:flex">
                    <Button variant="ghost" asChild>
                        <Link href="/log-in?mode=login">Log in</Link>
                    </Button>
                    <Button asChild>
                        <Link href="/log-in">Start for free</Link>
                    </Button>
                </div>

                <button
                    type="button"
                    className="-mr-2 rounded-lg p-2 text-foreground md:hidden"
                    aria-label={open ? "Close menu" : "Open menu"}
                    aria-expanded={open}
                    onClick={() => setOpen((v) => !v)}
                >
                    {open ? <X size={22} /> : <Menu size={22} />}
                </button>
            </div>

            {open && (
                <div className="border-t bg-background px-5 pb-6 pt-2 md:hidden">
                    <nav className="flex flex-col">
                        {NAV.map(({ href, label }) => (
                            <Link key={href} href={href} className="border-b py-3 text-base text-foreground">
                                {label}
                            </Link>
                        ))}
                    </nav>
                    <div className="mt-5 grid grid-cols-2 gap-3">
                        <Button variant="outline" asChild>
                            <Link href="/log-in?mode=login">Log in</Link>
                        </Button>
                        <Button asChild>
                            <Link href="/log-in">Start for free</Link>
                        </Button>
                    </div>
                </div>
            )}
        </header>
    );
}
