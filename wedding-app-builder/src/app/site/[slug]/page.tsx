import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebaseConfig';
import { notFound } from 'next/navigation';
import WeddingSiteTabs from '@/components/website/WeddingSiteTabs';
import { format, isValid, parseISO } from 'date-fns';
import PasswordGate from '@/components/website/PasswordGate'; // New client component

export default async function WeddingSitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const q = query(collection(db, 'weddingApps'), where('websiteSlug', '==', slug));
  const snapshot = await getDocs(q);

  if (snapshot.empty) return notFound();

  const data = snapshot.docs[0].data();
  // Only published sites are public. Sites published before the isPublished
  // flag existed only have formCompleted / isSubmitted.
  const isLive = typeof data.isPublished === 'boolean' ? data.isPublished : !!(data.formCompleted || data.isSubmitted);
  if (!isLive) return notFound();

  const plainData = JSON.parse(JSON.stringify(data));
  const parsedDate = data.weddingDate ? parseISO(data.weddingDate) : null;
  const formattedDate = parsedDate && isValid(parsedDate) ? format(parsedDate, "EEEE, MMMM d, yyyy") : '';

  return plainData.enablePassword ? (
    <PasswordGate plainData={plainData} formattedDate={formattedDate} />
  ) : (
    <div
      className="min-h-screen text-gray-800 bg-cover bg-center relative"
      style={{ backgroundImage: "url('/backgrounds/floral-bg-1.jpg')" }}
    >
      <div className="absolute inset-0 bg-white/75 z-0" />
      <div className="relative z-10 px-6 pb-12">
        <div className="text-center py-10">
          <h1 className="text-5xl font-extrabold tracking-tight text-[#3B3B3B] drop-shadow">
            {plainData.brideName} <span className="text-pink-600">&</span> {plainData.groomName}
          </h1>
          <p className="text-lg font-medium text-gray-700 mt-2">
            {[formattedDate, plainData.weddingLocation].filter(Boolean).join(' · ')}
          </p>
        </div>

        <div className="max-w-4xl mx-auto mt-[-30px]">
          <WeddingSiteTabs data={plainData} />
        </div>
      </div>
    </div>
  );
}
