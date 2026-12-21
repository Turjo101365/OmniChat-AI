const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');
const usageService = require('../services/usage/usageService');

const router = express.Router();
router.use(authMiddleware);

// GET /api/usage?days=30: the signed-in user's tokens and cost
router.get('/', async (req, res, next) => {
  try {
    const data = await usageService.summary(req.user.id, req.query.days || 30);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
