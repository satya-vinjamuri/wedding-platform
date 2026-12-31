console.log('[debug] app.js starting');
const express = require('express');
console.log('[debug] required express');
const cors = require('cors');
console.log('[debug] required cors');
const weddingRoute = require('./routes/wedding');
console.log('[debug] required routes/wedding');
const galleryRoute = require('./routes/gallery');
console.log('[debug] required routes/gallery');
const rsvpRoute = require('./routes/rsvp');
console.log('[debug] required routes/rsvp');
const { sendBlastNotification } = require('./routes/sendNotification'); // ✅ Import the correct function
console.log('[debug] required routes/sendNotification');
require('dotenv').config();
console.log('[debug] dotenv configured');

const app = express();
console.log('[debug] express app created');

// ✅ Allow preflight and dynamic origin handling
// const allowedOrigins = [
//   'http://localhost:3000',
//   'https://wedding-platform-zeta.vercel.app',
//   'https://master.d23l4mo9odzywu.amplifyapp.com',
//   'https://www.weddesigner.io'
// ];

// app.use(cors({
//   origin: function (origin, callback) {
//     if (!origin || allowedOrigins.includes(origin)) {
//       callback(null, true);
//     } else {
//       callback(new Error('Not allowed by CORS'));
//     }
//   },
//   methods: ['GET', 'POST', 'OPTIONS'],
//   allowedHeaders: ['Content-Type', 'Authorization'],
//   credentials: true,
// }));

// // ✅ Explicitly handle preflight OPTIONS requests
// app.options('*', cors());


app.use(cors({
  origin: ['http://localhost:3000', 'https://wedding-platform-zeta.vercel.app', 'https://master.d23l4mo9odzywu.amplifyapp.com/', 'https://www.weddesigner.io/'],
  methods: ['GET', 'POST'],
}));


// Stripe signs the exact bytes it sends, so its webhook gets the raw body.
app.post('/api/registry/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), (req, res) =>
  require('./routes/registry').stripeWebhook(req, res)
);
app.use(express.json());

// ✅ Fixed send-blast route
app.post('/send-blast', async (req, res) => {
  console.log(req.body);
  const { title, body, weddingCode } = req.body;

  const topic = weddingCode || 'all_users';

  try {
    const result = await sendBlastNotification(title, body, topic);
    if (result.success) {
      res.status(200).send(result);
    } else {
      res.status(500).send(result);
    }
  } catch (error) {
    console.error('❌ Error in sendBlastNotification handler:', error);
    res.status(500).send({ success: false, error });
  }
});

// NOTE: /api/generate-app (per-couple ZIP export) was removed — the Flutter
// app now reads WeddingConfig from Firestore at runtime instead of being
// compiled per couple. See REFACTOR_ROADMAP.md Phase 7.
app.use('/api/wedding', weddingRoute); // ✅ Wedding API route — still used by the public web site
app.use('/api/gallery', galleryRoute); // Server-side proxy for the Drive gallery — see routes/gallery.js
// Firestore-backed RSVP API — replaces the old shared Google Apps Script /
// Google Sheets flow. See routes/rsvp.js.
app.use('/api/rsvp', rsvpRoute);
// Roles per wedding and invitations; chats use these. See routes/members.js.
app.use('/api/members', require('./routes/members'));
// Wedding codes and invitation codes: what a typed code opens, and whether a
// wedding code is free. The rules live in lib/codes.js. See routes/codes.js.
app.use('/api/codes', require('./routes/codes'));
// Gift registry: guests marking gifts bought, link previews. See routes/registry.js.
app.use('/api/registry', require('./routes/registry'));

console.log('[debug] routes mounted, about to listen');
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
});
console.log('[debug] app.listen() call returned');
