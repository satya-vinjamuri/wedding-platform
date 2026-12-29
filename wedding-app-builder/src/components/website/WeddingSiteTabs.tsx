"use client";
import { Menu } from 'lucide-react';
import { useEffect, useState } from 'react';
import RSVP from '@/components/website/RSVP';
import Home from './Home';
import Contact from './Contact';
import Events from './Events';

export default function WeddingSiteTabs({ data }: { data: any }) {
    const [activeTab, setActiveTab] = useState("saveTheDate");
    const [menuOpen, setMenuOpen] = useState(false);

    const slug: string = data?.websiteSlug || '';

    useEffect(() => {
        const savedTab = localStorage.getItem("activeTab");
        if (savedTab) setActiveTab(savedTab);
    }, []);

    useEffect(() => {
        localStorage.setItem("activeTab", activeTab);
    }, [activeTab]);

    const tabs = [
        data.enableSaveDate && { id: 'saveTheDate', label: 'Home' },
        data.enableStory && { id: 'story', label: 'Our Story' },
        data.enableWeddingParty && { id: 'weddingParty', label: 'Wedding Party' },
        data.enableRSVP && { id: 'rsvp', label: 'RSVP' },
        data.enableItinerary && { id: 'events', label: 'Events' },
        data.contactInfo?.length > 0 && { id: 'contact', label: 'Contact' },
        data.enableRegistry && { id: 'registry', label: 'Registry' },
    ].filter(Boolean);

    return (
        <div className="w-full min-h-screen max-w-4xl mx-auto ">
            <div className="border-b mb-4">
                <div className="hidden md:flex justify-around">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`py-3 px-4 text-sm font-medium ${activeTab === tab.id ? 'border-b-2 border-black' : 'text-gray-500'}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <div className="flex md:hidden justify-between items-center px-4 py-3">
                    <h2 className="text-lg font-bold">{tabs.find(t => t.id === activeTab)?.label}</h2>
                    <button onClick={() => setMenuOpen(!menuOpen)}>
                        <Menu className="w-6 h-6 text-gray-600" />
                    </button>
                </div>
                {menuOpen && (
                    <div className="md:hidden flex flex-col px-4 pb-3 space-y-2">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    setMenuOpen(false);
                                }}
                                className={`text-left text-sm ${activeTab === tab.id ? 'text-black font-semibold' : 'text-gray-600'}`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="mt-4">
                {activeTab === 'saveTheDate' && data.enableSaveDate && <Home form={data} />}
                {activeTab === 'rsvp' && data.enableRSVP && <RSVP slug={slug} />}
                {activeTab === 'events' && data.enableItinerary && <Events form={data} />}
                {activeTab === 'story' && data.enableStory && (
                    <div className="space-y-4">
                        {data.storySections.map((s: any, i: number) => (
                            <div key={i}>
                                <h3 className="text-xl font-bold">{s.title}</h3>
                                <p>{s.paragraph}</p>
                            </div>
                        ))}
                    </div>
                )}
                {activeTab === 'weddingParty' && data.enableWeddingParty && (
                    <div className="flex justify-center w-full ml-[100px]">
                        <div className="flex flex-col md:flex-row justify-center gap-12 max-w-4xl w-full px-4">
                            {["bride", "groom"].map((side) => (
                                <div key={side} className="w-full">
                                    <h2 className="text-2xl font-bold capitalize mb-4 underline">
                                        {side === "bride" ? `${data.brideName}'s family` : `${data.groomName}'s family`}
                                    </h2>
                                    <div className="space-y-4">
                                        {data.weddingParty[side]?.map((person: any, i: number) => (
                                            <div key={i}>
                                                <h3 className="text-xl font-semibold">{person.name}</h3>
                                                <p className="text-gray-600">{person.role}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
                {activeTab === 'contact' && data.contactInfo?.length > 0 && <Contact form={data} />}
            </div>
        </div>
    );
}
