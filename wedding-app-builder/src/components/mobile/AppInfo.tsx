"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import SaveTheDate from "@/components/mobile/SaveTheDate";
import WeddingParty from "@/components/mobile/WeddingParty";
import Travel from "@/components/mobile/Travel";
import Settings from "@/components/mobile/Settings";
import Preview from "@/components/mobile/Preview";
import Themes from "@/components/mobile/Themes";
import { FormState, defaultFormState } from "@/types/FormState";
import { useRouter } from "next/navigation";
import { Menu, X, User } from "lucide-react";
import { signOut } from "firebase/auth";
import { auth, db } from "@/lib/firebaseConfig";
import { useAuth } from "@/context/AuthContext";
import { saveFormToFirestore } from "@/lib/saveFormToFirestore";
import { doc, getDoc } from "firebase/firestore";
import Registry from "./Registry";
import CalendarPage from "@/components/utilities/Calendar";
import { requiredScreens, screenToggles, getSidebarItems } from "@/types/ScreenTypes";
import { toast } from "react-toastify";
import GuestsStep from "@/components/dashboard/GuestsStep";
import { isWeddingCodeTaken } from "@/lib/weddingCode";


export default function Home() {
    const [step, setStep] = useState(0);
    const router = useRouter();
    const { user } = useAuth();
    const [isMobile, setIsMobile] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [showTooltip, setShowTooltip] = useState(false);
    // The wedding code as last saved to Firestore (the guest list lives under it).
    const [savedSlug, setSavedSlug] = useState("");


    const [form, setForm] = useState<FormState>(defaultFormState);
    const sidebarItems = useMemo(() => getSidebarItems(form), [form]);


    useEffect(() => {
        if (!showTooltip) return;
        const timer = setTimeout(() => setShowTooltip(false), 2500);
        return () => clearTimeout(timer);
    }, [showTooltip]);

    useEffect(() => {
        const fetchSavedForm = async () => {
            if (!user) return;

            try {
                const appRef = doc(db, "weddingApps", user.uid);
                const appSnap = await getDoc(appRef);
                if (appSnap.exists()) {
                    const data = appSnap.data();
                    setForm(prev => ({ ...prev, ...data }));
                    setSavedSlug(data.websiteSlug || "");
                }

            } catch (err) {
                console.error("Failed to load form:", err);
            }
        };

        fetchSavedForm();
    }, [user]);


    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 640); // sm breakpoint
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    const handleChange = (field: string, value: string | boolean) => {
        setForm(prev => ({ ...prev, [field]: value }));
    };

    const handleLogout = async () => {
        await handleSave();
        router.push("/");
        await signOut(auth);
    };

    const handleSave = async () => {
        if (!user) return;

        const code = (form.websiteSlug || "").trim();
        if (code && await isWeddingCodeTaken(code, user.uid)) {
            toast.error(`The wedding code "${code}" is already in use. Please choose another one.`);
            return;
        }

        const success = await saveFormToFirestore(user, { ...form, websiteSlug: code });
        if (success) {
            setSavedSlug(code);
            toast.success("Form saved successfully!");
        } else {
            toast.error("Failed to save form. Please try again.");
        }
    };

    const goNext = () => setStep(prev => Math.min(prev + 1, sidebarItems.length - 1));
    const goBack = () => setStep(prev => Math.max(prev - 1, 0));

    const handleToggle = (field: keyof FormState) => {
        setForm(prev => ({ ...prev, [field]: !prev[field] }));
    };

    return (
        <main className="min-h-screen bg-[#FFF5F7] text-[#4B2E2E] flex flex-col lg:flex-row">
            <div className="pb-10">
                <Button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    className="lg:hidden p-2 fixed top-3 left-3 z-50 bg-pink-500 rounded-md text-black shadow-md"
                >
                    {sidebarOpen ? <X size={16} /> : <Menu size={20} />}
                </Button>
            </div>

            <aside
                className={`fixed z-40 lg:static top-0 left-0 w-64 h-screen min-h-screen transform transition-transform duration-300 ease-in-out
    ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
    bg-[#fdf6f1] border-r border-gray-300 text-black shadow-lg lg:shadow-none`}
            >
                <div className="p-4 space-y-4 flex flex-col h-full pt-12 lg:pt-4">
                    <h1 className="text-xl font-bold text-pink-500">My WedDesigner</h1>

                    <div className="space-y-2">
                        {sidebarItems.map((item, idx) => (
                            <Button
                                key={item.key}
                                variant={step === idx ? "default" : "ghost"}
                                onClick={() => {
                                    setStep(idx);
                                    setSidebarOpen(false); // Close after selecting on mobile
                                }}
                                className={`w-full justify-start text-black text-sm ${step === idx
                                    ? "bg-purple-500 text-white font-semibold"
                                    : "font-semibold hover:text-pink-400"
                                    }`}
                            >
                                {item.label}
                            </Button>
                        ))}
                    </div>

                    <div className="mt-auto flex flex-col gap-2">
                        <Button
                            variant="outline"
                            className="text-black border border-gray-500 hover:bg-gray-100 text-sm font-bold"
                            onClick={handleSave}
                        >
                            Save Details
                        </Button>
                        {form.isPublished && form.websiteSlug && (
                            <Button
                                variant="outline"
                                className="text-black border border-gray-500 hover:bg-gray-100 text-sm font-bold"
                                onClick={() => { router.push(`/site/${form.websiteSlug}`); }}
                            >
                                Access My Wedding Website
                            </Button>
                        )}
                        <Button
                            variant="outline"
                            className="text-black border border-gray-500 hover:bg-gray-100 text-sm font-bold"
                            onClick={() => {
                                setSidebarOpen(false);
                                router.push("/designer-settings");
                            }}
                        >
                            <User size={16} className="mr-2" /> Account
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleLogout}
                            className="bg-pink-400 text-black px-4 py-2 font-bold text-sm"
                        >
                            Log Out
                        </Button>
                        <div className="py-6" />
                        <Button
                            variant="outline"
                            className="text-black border border-gray-500 hover:bg-gray-100 text-sm hover:font-bold"
                            onClick={() => {
                                setSidebarOpen(false);
                                router.push("/help-request");
                            }}
                        >
                            Need help?
                        </Button>
                        {/* <Button
                            variant="outline"
                            className="text-black border border-gray-500 hover:bg-gray-100 text-sm hover:font-bold"
                            onClick={() => {
                                setSidebarOpen(false);
                                router.push("/tutorials");
                            }}
                        >
                            Watch Example
                        </Button> */}
                    </div>
                </div>
            </aside>

            <section className="flex-1 px-4 sm:px-6 md:px-8 pt-10 lg:pt-10 ">

                {sidebarItems[step]?.key === "appInfo" && (
                    <div className="flex flex-col lg:flex-row gap-10 items-start w-full">
                        {/* Left Column: Couple Name + Calendar */}
                        <div className="flex-1 min-w-0">
                            <h2 className="text-2xl font-semibold text-pink-400 pb-6">Wedding Details</h2>
                            <div className="flex flex-col md:flex-row gap-6">
                                {/* Bride */}
                                <div className="flex-1">
                                    <Label className="text-black font-bold text-lg block mb-2">Bride&apos;s Name</Label>
                                    <Input
                                        required
                                        className="w-full max-w-md bg-beige text-black border border-pink-300 px-4 py-2" value={form.brideName}
                                        onChange={(e) => handleChange("brideName", e.target.value)}
                                    />
                                </div>

                                {/* Groom */}
                                <div className="flex-1">
                                    <Label className="text-black font-bold text-lg block mb-2">Groom&apos;s Name</Label>
                                    <Input
                                        required
                                        className="w-full max-w-md bg-beige text-black border border-pink-300 px-4 py-2" value={form.groomName}
                                        onChange={(e) => handleChange("groomName", e.target.value)}
                                    />
                                </div>
                            </div>
                            <div>
                                <CalendarPage form={form} setForm={setForm} />
                            </div>
                        </div>

                        {/* Right Column: App Name + Toggles */}
                        <div className={`flex-1 min-w-0 ${isMobile ? "mt-[-40px]" : "my-14"}  `}>
                            <div className="flex items-center gap-2 mb-2">
                                <Label className="text-black font-bold text-lg">My Wedding Code</Label>
                                <button
                                    type="button"
                                    onClick={() => setShowTooltip(!showTooltip)}
                                    className="text-white bg-gray-500 rounded-full px-2 text-xs font-bold"
                                >
                                    ?
                                </button>
                                {showTooltip && (
                                    <div className="absolute left-0 mt-[-150px] sm:mt-1 sm:left-auto sm:right-0 z-10 w-[90vw] sm:w-[280px] p-3 bg-black text-white text-sm rounded shadow-lg whitespace-pre-line break-words">
                                        Enter the code you want your guests to use to access your wedding details.
                                    </div>
                                )}
                            </div>

                            <Input
                                required
                                className="w-full max-w-md bg-beige text-black border border-pink-300 px-4 py-2"
                                value={form.websiteSlug}
                                onChange={(e) => handleChange("websiteSlug", e.target.value)}
                            />

                            <div className="font-bold text-lg pb-6 pt-6">
                                These screens are essential to ensure your app is easy to use and looks great.
                            </div>
                            <div className="flex flex-wrap gap-3 justify-center">
                                {requiredScreens.map(({ label, field }) => (
                                    <Button
                                        key={field}
                                        className={`px-4 py-2 rounded-full border text-sm font-bold transition 
                                            ${form[field]
                                                ? "bg-pink-400 text-white border-white"
                                                : "bg-transparent text-black border-[#6B5A7A] hover:border-white"}`}

                                    >
                                        {label}
                                    </Button>
                                ))}
                            </div>
                            <div className="font-bold text-lg pb-6 pt-6">
                                Select from the available screens below to personalize and enhance your app experience.
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 pt-12 gap-4">
                                {screenToggles.map(({ label, field }) => (
                                    <label
                                        key={field}
                                        className="flex items-center gap-3 p-3 bg-white rounded-lg border border-pink-300 text-black font-medium cursor-pointer"
                                    >
                                        <Input
                                            type="checkbox"
                                            checked={!!form[field]}
                                            onChange={() => handleToggle(field)}
                                            className="form-checkbox h-5 w-5 text-pink-500"
                                        />
                                        {label}
                                    </label>
                                ))}

                            </div>

                            <div className={`mt-10 ${isMobile ? "mb-4" : ""}`}>
                                <Button className="bg-pink-400 text-white font-bold" onClick={goNext}>Next</Button>
                            </div>
                        </div>
                    </div>
                )}


                {sidebarItems[step]?.key === "saveDate" && (
                    <SaveTheDate setForm={setForm} handleChange={handleChange} goNext={goNext} goBack={goBack} form={form} />
                )}

                {sidebarItems[step]?.key === "weddingParty" && (
                    <WeddingParty form={form} setForm={setForm} goNext={goNext} goBack={goBack} />
                )}

                {sidebarItems[step]?.key === "registry" && (
                    <Registry form={form} setForm={setForm} goNext={goNext} goBack={goBack} />
                )}

                {sidebarItems[step]?.key === "travel" && (
                    <Travel form={form} setForm={setForm} goNext={goNext} goBack={goBack} />
                )}

                {sidebarItems[step]?.key === "settings" && (
                    <Settings form={form} handleChange={handleChange} goNext={goNext} goBack={goBack} />
                )}
                {sidebarItems[step]?.key === "guests" && (
                    <GuestsStep form={form} savedSlug={savedSlug} goNext={goNext} goBack={goBack} />
                )}
                {sidebarItems[step]?.key === "themes" && (
                    <Themes form={form} handleChange={handleChange} goNext={goNext} goBack={goBack} />
                )}
                {sidebarItems[step]?.key === "preview" && (
                    <Preview form={form} goBack={goBack} isPublished={!!form.isPublished} navigateToSection={(key) => {
                        const index = sidebarItems.findIndex((item) => item.key === key);
                        if (index !== -1) setStep(index);
                    }}
                    />
                )}
            </section>
        </main >
    );
}

