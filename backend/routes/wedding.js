const express = require('express');
const router = express.Router();
const db = require('../firebase/firebase');
const { findWeddingByCode } = require('../lib/codes');

// GET /api/wedding/:code
// The public site's wedding, by its wedding code. The code is read with the
// same rules as the app's (lib/codes.js), so a code that opens the wedding in
// one opens it in the other.
router.get('/:code', async (req, res) => {
    try {
        const found = await findWeddingByCode(db, req.params.code);
        if (!found) {
            return res.status(404).json({ error: 'Wedding not found' });
        }
        return res.status(200).json({ id: found.id, ...found.data });
    } catch (error) {
        console.error('Error fetching wedding data:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
