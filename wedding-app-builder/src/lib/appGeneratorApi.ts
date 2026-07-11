// Base URL for the app-generator Node/Express backend (deployed on Render).
// Centralized here so the RSVP, gallery, and wedding-data proxy routes don't
// each hardcode it separately.
export const APP_GENERATOR_BASE_URL =
    process.env.APP_GENERATOR_BASE_URL || 'https://wedding-platform.onrender.com';
