// Privacy policy for weddesigner.io and the WedDesigner iOS/Android app.
// Keep this in step with the App Store "App Privacy" answers: if the app or
// site starts collecting something new, add it here first.
import type { Metadata } from "next";
import SiteHeader from "@/components/marketing/SiteHeader";

export const metadata: Metadata = {
    title: "Privacy Policy · WedDesigner",
    description: "What WedDesigner collects, why, and how to delete it.",
};

const CONTACT_EMAIL = "satya.vinjamuri@lambdatechservices.com";
const UPDATED = "December 29, 2026";

export default function PrivacyPolicy() {
    return (
        <div className="font-sans">
            <SiteHeader />
            <article className="mx-auto max-w-2xl px-5 py-16 leading-relaxed text-foreground sm:px-8 [&_h2]:mb-2 [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-medium [&_li]:text-muted-foreground [&_p]:text-muted-foreground [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
                <h1 className="mb-2 font-serif text-4xl">Privacy Policy</h1>
                <p className="text-sm">Last updated {UPDATED}</p>

                <p>
                    WedDesigner (&ldquo;we&rdquo;) lets couples build a wedding website and app, and lets their guests view
                    the wedding and RSVP. This policy covers the website at weddesigner.io and the WedDesigner mobile app.
                    It explains what we collect, why, who can see it, and how to delete it.
                </p>

                <h2>What we collect</h2>
                <p><strong className="font-medium text-foreground">From couples (account holders)</strong></p>
                <ul>
                    <li>Your name and email address, and whether you asked for product updates.</li>
                    <li>Everything you add to your wedding: names, dates, venues, schedule, travel, story, wedding party, registry links, FAQs, contacts, announcements and settings, including any site or guest passwords you set.</li>
                    <li>Photos you upload from your computer, camera or photo library.</li>
                    <li>Your guest list: the names of the people on each invitation, any phone numbers and email addresses you enter, how many plus-ones each invitation allows, and which events each guest is invited to.</li>
                </ul>
                <p><strong className="font-medium text-foreground">From guests</strong></p>
                <ul>
                    <li>When you RSVP, you search for your name to find your invitation. Your answers are saved for the couple: who on the invitation is attending each event, the name of any guest you bring, and meal choices if the couple asks for them.</li>
                    <li>You don&rsquo;t need an account. The app remembers the last wedding code you opened, and that you entered its password, on your device only.</li>
                </ul>
                <p><strong className="font-medium text-foreground">From anyone who contacts us</strong></p>
                <ul>
                    <li>The name, email address and message you send through our contact or help forms.</li>
                </ul>

                <h2>What we don&rsquo;t collect</h2>
                <ul>
                    <li>No advertising, no ad identifiers, and no tracking across other apps or websites.</li>
                    <li>No analytics or crash-reporting tools.</li>
                    <li>No location, contacts, payment details or health data.</li>
                    <li>Face ID, when you use it in the app, happens entirely on your device. We never receive it.</li>
                </ul>

                <h2>How we use it</h2>
                <p>
                    Only to run WedDesigner: to sign you in, show the wedding to its guests, record RSVPs for the couple,
                    send account emails (such as verifying your email or resetting your password), and answer your
                    messages. We don&rsquo;t sell personal information or share it for marketing.
                </p>

                <h2>Who can see it</h2>
                <ul>
                    <li><strong className="font-medium text-foreground">Guests</strong> see what the couple publishes. A couple can unpublish their wedding or protect it with a password at any time.</li>
                    <li><strong className="font-medium text-foreground">The couple</strong> sees their guest list and the RSVPs for their wedding.</li>
                    <li><strong className="font-medium text-foreground">Our service providers</strong> store and process data for us: Google Firebase (sign-in, database and photo storage) and Render (our server). If a couple links a Google Drive folder for their gallery, those photos are read from Google Drive.</li>
                    <li>We may disclose information if the law requires it.</li>
                </ul>

                <h2>Cookies and storage on your device</h2>
                <p>
                    We use only what the service needs: staying signed in, and remembering that you unlocked a
                    password-protected wedding. There are no advertising or analytics cookies.
                </p>

                <h2>Keeping and deleting your data</h2>
                <p>
                    We keep your data while your account exists. Couples can delete their account at any time, on the
                    website under Account, or in the app from the account menu. This removes the account, the wedding
                    site and app, the guest list and RSVPs, and the uploaded photos. Messages sent through our contact
                    forms are kept until we delete them; ask us and we will.
                </p>
                <p>
                    Guests who want an RSVP or their contact details removed can ask the couple, who can edit their guest
                    list, or write to us.
                </p>

                <h2>Security</h2>
                <p>
                    Data is sent over encrypted connections and stored with Google Firebase. Access rules let only the
                    couple change their wedding and guest list. No system is perfectly secure, but we work to protect
                    your information.
                </p>

                <h2>Children</h2>
                <p>
                    WedDesigner accounts are for adults planning a wedding. We don&rsquo;t knowingly collect personal
                    information from children under 13. If you think a child has given us information, contact us and
                    we&rsquo;ll delete it.
                </p>

                <h2>Changes</h2>
                <p>If we change this policy, we&rsquo;ll update this page and the date at the top.</p>

                <h2>Contact us</h2>
                <p>
                    Questions or requests:{" "}
                    <a href={`mailto:${CONTACT_EMAIL}`} className="text-brand underline">{CONTACT_EMAIL}</a>
                </p>
            </article>
        </div>
    );
}
