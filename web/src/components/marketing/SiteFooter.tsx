import Link from "next/link";
import { Wordmark } from "./SiteHeader";

// Footer for every page except the couple's dashboard (hidden there in globals.css).
export default function SiteFooter() {
    return (
        <footer className="border-t bg-secondary/40 font-sans text-foreground">
            <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
                <div>
                    <Wordmark className="text-xl" />
                    <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
                        A wedding website and guest app, built together. We&apos;re in beta and would love your feedback.
                    </p>
                </div>
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Product</p>
                    <ul className="mt-3 space-y-2 text-sm">
                        <li><Link href="/features" className="hover:text-brand">Features</Link></li>
                        <li><Link href="/log-in" className="hover:text-brand">Start for free</Link></li>
                        <li><Link href="/search" className="hover:text-brand">Find a couple</Link></li>
                    </ul>
                </div>
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Company</p>
                    <ul className="mt-3 space-y-2 text-sm">
                        <li><Link href="/contact-us" className="hover:text-brand">Contact &amp; feedback</Link></li>
                        <li><Link href="/privacy-policy" className="hover:text-brand">Privacy</Link></li>
                    </ul>
                </div>
            </div>
            <div className="border-t">
                <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-muted-foreground sm:px-8">
                    © {new Date().getFullYear()} WedDesigner · Beta
                </p>
            </div>
        </footer>
    );
}
