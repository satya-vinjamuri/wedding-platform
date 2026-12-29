import type { FormState } from "@/types/FormState";

// The couple's theme: background, text colour and typeface. Used by the
// Theme step's previews and by the published wedding site.

export type ThemeFont = FormState["selectedFont"];

export const THEME_FONTS: Record<ThemeFont, string> = {
    Serif: "var(--font-playfair), Georgia, serif",
    Sans: "var(--font-geist-sans), Helvetica, Arial, sans-serif",
    Script: "var(--font-script), 'Brush Script MT', 'Snell Roundhand', cursive",
};

export const DEFAULT_THEME = { bg: "#FAF6F0", ink: "#5F0F40" };

export function luminance(hex: string): number {
    const parts = hex.replace("#", "").match(/.{2}/g);
    if (!parts || parts.length < 3) return 1;
    const [r, g, b] = parts.slice(0, 3).map((c) => {
        const v = parseInt(c, 16) / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
}

export type SiteTheme = { bg: string; ink: string; font: string; dark: boolean };

export function siteTheme(form: Pick<FormState, "selectedColor" | "selectedFontColor" | "selectedFont">): SiteTheme {
    const bg = form.selectedColor || DEFAULT_THEME.bg;
    let ink = form.selectedFontColor || DEFAULT_THEME.ink;
    // Never publish unreadable text: fall back to near-black or white.
    if (contrast(bg, ink) < 3) ink = luminance(bg) > 0.4 ? "#1f1a17" : "#ffffff";
    return { bg, ink, font: THEME_FONTS[form.selectedFont] || THEME_FONTS.Serif, dark: luminance(bg) < 0.4 };
}
