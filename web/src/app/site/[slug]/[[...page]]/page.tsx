import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import WeddingSite from "@/components/website/WeddingSite";
import PasswordGate from "@/components/website/PasswordGate";
import { getWeddingBySlug, isLive, publicWedding, siteAccessCookie, siteAccessToken } from "@/lib/publicWedding";
import { siteTheme } from "@/lib/theme";
import { SITE_PAGES, resolveSitePage } from "@/lib/sitePages";

type Params = { params: Promise<{ slug: string; page?: string[] }> };

async function load(slug: string) {
    const data = await getWeddingBySlug(slug);
    return data && isLive(data) ? data : null;
}

const coupleTitle = (d: Record<string, unknown>) =>
    [d.brideName, d.groomName].filter((n) => typeof n === "string" && n.trim()).join(" & ") || "Our wedding";

export async function generateMetadata({ params }: Params): Promise<Metadata> {
    const { slug, page } = await params;
    const data = await load(slug).catch(() => null);
    if (!data) return { title: "Wedding not found" };
    const pageLabel = SITE_PAGES.find((p) => p.id === page?.[0]?.toLowerCase())?.label;
    return {
        title: pageLabel ? `${pageLabel} · ${coupleTitle(data)}` : `${coupleTitle(data)} · Wedding`,
        // Password-protected sites stay out of search results.
        robots: data.enablePassword ? { index: false, follow: false } : undefined,
    };
}

export default async function WeddingSitePage({ params }: Params) {
    const { slug, page: segments } = await params;
    const data = await load(slug);
    if (!data) notFound();

    const theme = siteTheme({
        selectedColor: typeof data.selectedColor === "string" ? data.selectedColor : "",
        selectedFontColor: typeof data.selectedFontColor === "string" ? data.selectedFontColor : "",
        selectedFont: data.selectedFont === "Sans" || data.selectedFont === "Script" ? data.selectedFont : "Serif",
    });

    const password = typeof data.appPassword === "string" ? data.appPassword.trim() : "";
    if (data.enablePassword && password) {
        const store = await cookies();
        if (store.get(siteAccessCookie(slug))?.value !== siteAccessToken(slug, password)) {
            return <PasswordGate slug={slug} coupleNames={coupleTitle(data)} theme={theme} />;
        }
    }

    // Checked after the password, so a locked site doesn't reveal which pages it has.
    const wedding = publicWedding(slug, data);
    const page = resolveSitePage(wedding, segments);
    if (!page) notFound();

    return <WeddingSite wedding={wedding} theme={theme} page={page} />;
}
