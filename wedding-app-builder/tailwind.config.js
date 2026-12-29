/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./app/**/*.{js,ts,jsx,tsx}",
        "./components/**/*.{js,ts,jsx,tsx}",
        "./src/**/*.{js,ts,jsx,tsx}"
    ],
    theme: {
        extend: {
            colors: {
                lightpink: "#3a2e33",
                // Design tokens: see src/app/globals.css
                background: "rgb(var(--background) / <alpha-value>)",
                foreground: "rgb(var(--foreground) / <alpha-value>)",
                card: { DEFAULT: "rgb(var(--card) / <alpha-value>)", foreground: "rgb(var(--card-foreground) / <alpha-value>)" },
                popover: { DEFAULT: "rgb(var(--popover) / <alpha-value>)", foreground: "rgb(var(--popover-foreground) / <alpha-value>)" },
                primary: { DEFAULT: "rgb(var(--primary) / <alpha-value>)", foreground: "rgb(var(--primary-foreground) / <alpha-value>)" },
                secondary: { DEFAULT: "rgb(var(--secondary) / <alpha-value>)", foreground: "rgb(var(--secondary-foreground) / <alpha-value>)" },
                muted: { DEFAULT: "rgb(var(--muted) / <alpha-value>)", foreground: "rgb(var(--muted-foreground) / <alpha-value>)" },
                accent: { DEFAULT: "rgb(var(--accent) / <alpha-value>)", foreground: "rgb(var(--accent-foreground) / <alpha-value>)" },
                brand: { DEFAULT: "rgb(var(--brand) / <alpha-value>)", foreground: "rgb(var(--brand-foreground) / <alpha-value>)", soft: "rgb(var(--brand-soft) / <alpha-value>)" },
                destructive: "rgb(var(--destructive) / <alpha-value>)",
                success: "rgb(var(--success) / <alpha-value>)",
                border: "rgb(var(--border) / <alpha-value>)",
                input: "rgb(var(--input) / <alpha-value>)",
                ring: "rgb(var(--ring) / <alpha-value>)",
            },
            borderRadius: {
                xl: "var(--radius)",
                "2xl": "calc(var(--radius) + 0.25rem)",
            },
            boxShadow: {
                xs: "0 1px 2px 0 rgb(31 26 23 / 0.05)",
                card: "0 1px 2px rgb(31 26 23 / 0.04), 0 4px 16px -4px rgb(31 26 23 / 0.06)",
            },
            fontFamily: {
                serif: ["var(--font-playfair)", "Playfair Display", "serif"],
                sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
            },
        },
    },
    plugins: [require("tailwind-scrollbar-hide")], //
};
