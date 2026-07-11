const express = require('express');
const axios = require('axios');
const router = express.Router();

// GET /api/gallery/:folderId
// Server-side proxy for Google Drive folder listings.
//
// Replaces the old approach of shipping a Drive API key inside the Flutter
// app binary (flagged by Google as a publicly exposed/abused key — see
// REFACTOR_ROADMAP.md / punch-list item "Move Drive Gallery API key
// server-side"). The key now lives only in this server's environment
// (GOOGLE_DRIVE_API_KEY) and never reaches the client.
router.get('/:folderId', async (req, res) => {
  const { folderId } = req.params;

  if (!folderId) {
    return res.status(400).json({ error: 'folderId is required' });
  }

  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  if (!apiKey) {
    console.error('GOOGLE_DRIVE_API_KEY is not set on the server.');
    return res.status(500).json({ error: 'Gallery is not configured.' });
  }

  try {
    const driveUrl = 'https://www.googleapis.com/drive/v3/files';
    const response = await axios.get(driveUrl, {
      params: {
        q: `'${folderId}' in parents and mimeType contains 'image/'`,
        key: apiKey,
        fields: 'files(id,name)',
      },
    });

    const files = response.data.files || [];
    const imageUrls = files.map(
      (file) => `https://drive.google.com/uc?export=view&id=${file.id}`
    );

    return res.status(200).json({ imageUrls });
  } catch (error) {
    console.error('Error fetching Drive gallery:', error?.response?.data || error.message);
    return res.status(500).json({ error: 'Failed to load gallery images.' });
  }
});

module.exports = router;
