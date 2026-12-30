// Base URL of the shared backend (backend/, an Express server on Render) that
// the website, the mobile app and RSVPs read and save wedding data through.
// BACKEND_URL is the setting's new name; APP_GENERATOR_BASE_URL still works.
export const BACKEND_BASE_URL =
    process.env.BACKEND_URL || process.env.APP_GENERATOR_BASE_URL || 'https://wedding-platform.onrender.com';

// Headers for couple-only backend calls: passes the caller's Firebase ID token
// through so the backend can check they may change the wedding, and which
// wedding they mean when it isn't their own (X-Wedding-Id).
export function ownerAuthHeaders(req: Request, extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { ...extra };
    const authorization = req.headers.get('authorization');
    if (authorization) headers.Authorization = authorization;
    const weddingId = req.headers.get('x-wedding-id');
    if (weddingId) headers['X-Wedding-Id'] = weddingId;
    return headers;
}
