"use client";

import React, { useState } from "react";
import { FormState } from "@/types/FormState";
import { Button } from "@/components/ui/button";
import {
    Home, BookOpen, Users2, CalendarDays, Settings,
} from "lucide-react";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { isWeddingCodeTaken } from "@/lib/weddingCode";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebaseConfig";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { saveFormToFirestore } from "@/lib/saveFormToFirestore";
import AppPreviewRenderer from "@/components/utilities/AppPreviewRenderer";
import { validateRequiredFields } from "@/components/utilities/FormValidation";
import { generateSlug } from "@/lib/generateSlug";


type Props = {
    form: FormState;
    goBack: () => void;
    isPublished: boolean;
    navigateToSection: (sectionId: string) => void;
    /** Called with the wedding code after a successful publish (which also saves the form). */
    onPublished?: (slug: string) => void;
};

export default function Preview({ form, goBack, navigateToSection, isPublished, onPublished }: Props) {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState("home");
    const [publishedSlug, setPublishedSlug] = useState<string | null>(null);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [showErrorModal, setShowErrorModal] = useState(false);
    const [errorMessages, setErrorMessages] = useState<string[]>([]);

    // Publishing makes the site and the mobile app visible to guests. It no
    // longer locks the form: couples can keep editing after they publish, and
    // the mobile app reads the same document live.
    const handlePublish = async (): Promise<string | null> => {
        if (!user) return null;

        const errors = validateRequiredFields(form, setErrorMessages);
        if (errors.length > 0) {
            setShowErrorModal(true);
            return null;
        }

        // Keep the wedding code the couple chose on "Getting Started"; only
        // fall back to a generated one if they left it blank.
        const slug = (form.websiteSlug || "").trim() ||
            generateSlug(form.brideName, form.groomName, form.weddingDate);

        try {
            if (await isWeddingCodeTaken(slug, user.uid)) {
                setErrorMessages([`The wedding code "${slug}" is already in use. Please choose another one on Getting Started.`]);
                setShowErrorModal(true);
                return null;
            }

            const saved = await saveFormToFirestore(user, { ...form, websiteSlug: slug });
            if (!saved) throw new Error("Saving the form failed");

            await setDoc(doc(db, "weddingApps", user.uid), {
                websiteSlug: slug,
                isPublished: true,
                formCompleted: true,
                publishedAt: serverTimestamp(),
            }, { merge: true });

            await fetch('/api/send-alert', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type: 'Wedding Published' })
            });
            return slug;
        } catch (error) {
            console.error("Error publishing wedding:", error);
            setErrorMessages(["Something went wrong while publishing. Please try again."]);
            setShowErrorModal(true);
            return null;
        }
    };


    const tabs = [
        { id: "home", label: "Home", icon: <Home size={18} /> },
        ...(form.enableStory ? [{ id: "story", label: "Our Story", icon: <BookOpen size={18} /> }] : []),
        ...(form.enableWeddingParty ? [{ id: "party", label: "Wedding Party", icon: <Users2 size={18} /> }] : []),
        ...(form.enableItinerary ? [{ id: "itinerary", label: "Itinerary", icon: <CalendarDays size={18} /> }] : []),
        ...(form.enableSettings ? [{ id: "settings", label: "Settings", icon: <Settings size={18} /> }] : []),
    ];

    return (
        <div>

            <div className="pb-6">
                <h2 className="text-2xl font-semibold text-pink-400">Preview of your Mobile View</h2>
                {isPublished ? (
                    <p className="mt-4 text-sm text-black font-bold italic bg-petal px-4 py-2 rounded-md border max-w-2xl">
                        Your wedding is live. Changes you save here show up on your site and in the app right away.
                    </p>
                ) : (
                    <p className="mt-4 text-sm text-red-500 font-bold italic bg-petal px-4 py-2 rounded-md border max-w-2xl">
                        This is a preview. Guests can&apos;t see your wedding until you publish it.
                    </p>
                )}
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-center gap-12">
                <div className="relative shadow-2xl rounded-[40px] w-[300px] h-[600px] overflow-hidden scrollbar-hide border-[6px] border-gray-200 text-black" style={{ backgroundColor: form.selectedColor }}>
                    <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-24 h-4 bg-gray-300 rounded-b-xl z-10" />
                    <div className="p-6 pt-8 overflow-y-scroll scrollbar-hide pb-20 max-h-[600px]">
                        <AppPreviewRenderer form={form} activeTab={activeTab} setActiveTab={setActiveTab} />
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 bg-neutral-100 p-2 rounded-b-[40px] flex justify-around text-xs border-t">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex flex-col items-center w-[60px] text-center ${activeTab === tab.id ? "text-blue-600 font-semibold" : "text-gray-600"}`}
                            >
                                {tab.icon}
                                <span className="text-[11px] leading-tight truncate">{tab.label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex flex-col items-center gap-4 pb-12">

                    <div>
                        <h2 className="text-2xl font-semibold text-black">{form.appName}</h2>
                        <Button className="w-[200px] bg-pink-400 text-white font-bold" onClick={() => setShowConfirmModal(true)}>
                            {isPublished ? "Save & Republish" : "Publish Site & Mobile"}
                        </Button>
                    </div>
                    <Button variant="outline" className="w-[200px] font-bold" onClick={goBack}>
                        Back
                    </Button>
                </div>


            </div>

            <Dialog open={showConfirmModal} onOpenChange={setShowConfirmModal}>
                <DialogContent className="bg-[#f5f5dc] text-black">
                    <DialogHeader>
                        <DialogTitle>Publish your wedding?</DialogTitle>
                        <DialogDescription>Guests with your wedding code will be able to see your site and app. You can keep editing afterwards.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowConfirmModal(false)}>Cancel</Button>
                        <Button
                            variant="outline"
                            onClick={async () => {
                                setShowConfirmModal(false);
                                const slug = await handlePublish();
                                if (slug) {
                                    setPublishedSlug(slug);
                                    onPublished?.(slug);
                                    setShowSuccessModal(true);
                                }
                            }}
                        >
                            Yes, Continue
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showSuccessModal} onOpenChange={setShowSuccessModal}>
                <DialogContent className="bg-[#f5f5dc] text-black">
                    <DialogHeader>
                        <DialogTitle>Your wedding is published!</DialogTitle>
                        <DialogDescription>
                            Share your wedding code <span className="font-bold">{publishedSlug}</span> with guests. They can open your site at /site/{publishedSlug} or enter the code in the mobile app.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button onClick={() => setShowSuccessModal(false)}>OK</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={showErrorModal} onOpenChange={setShowErrorModal}>
                <DialogContent className="bg-[#f5f5dc] text-black">
                    <DialogHeader>
                        <DialogTitle className="text-red-500 font-bold">Can&apos;t publish yet</DialogTitle>
                    </DialogHeader>
                    <div className="text-sm text-black px-1 pb-2">
                        Please fix the following before publishing:
                        <ul className="list-disc mt-2 ml-6 space-y-1">
                            {errorMessages.map((msg, index) => (
                                <li
                                    key={index}
                                    className="text-blue-700 underline cursor-pointer hover:text-blue-900 transition"
                                    onClick={() => {
                                        setShowErrorModal(false);
                                        if (msg.toLowerCase().includes("save the date")) {
                                            navigateToSection("saveDate");
                                        } else if (msg.toLowerCase().includes("story")) {
                                            navigateToSection("saveDate");
                                        } else if (msg.toLowerCase().includes("hotel") || msg.toLowerCase().includes("venue")) {
                                            navigateToSection("travel");
                                        } else if (msg.toLowerCase().includes("settings")) {
                                            navigateToSection("settings");
                                        } else if (msg.toLowerCase().includes("registry")) {
                                            navigateToSection("registry");
                                        }
                                    }}
                                >
                                    {msg}
                                </li>
                            ))}
                        </ul>


                        {/* <ul className="list-disc mt-2 ml-6">
                            {errorMessages.map((msg, index) => (
                                <li key={index}>{msg}</li>
                            ))}
                        </ul> */}
                        <p className="text-red-500 font-bold font-italic">Please fill out the complete form to get the best experience!</p>
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setShowErrorModal(false)}>OK</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div >
    );
}
