// Base URL for the app-generator Node/Express backend (deployed on Render).
// Centralized here so the RSVP, gallery, and wedding-data proxy routes don't
// each hardcode it separately.
export const APP_GENERATOR_BASE_URL =
    process.env.APP_GENERATOR_BASE_URL || 'https://wedding-platform.onrender.com';

// Headers for couple-only backend calls: passes the caller's Firebase ID token
// through so app-generator can check that they own the wedding.
export function ownerAuthHeaders(req: Request, extra: Record<string, string> = {}): Record<string, string> {
    const authorization = req.headers.get('authorization');
    return authorization ? { ...extra, Authorization: authorization } : extra;
}
