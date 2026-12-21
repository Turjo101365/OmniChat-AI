const express = require('express');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');
const authService = require('../services/authService');

const router = express.Router();

// Slow down password guessing and guest-account floods
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT || '30', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});

// Reads a token if there is one, without requiring it (register upgrades a guest)
function optionalUser(req, res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      const decoded = authService.verifyToken(header.slice(7));
      req.user = { id: decoded.id, name: decoded.name, guest: Boolean(decoded.guest) };
    } catch (e) {
      // an expired token just means "no current user"
    }
  }
  next();
}

router.post('/guest', authLimiter, authController.guest);
router.post('/register', authLimiter, optionalUser, authController.register);
router.post('/login', authLimiter, authController.login);
router.get('/me', authMiddleware, authController.me);

module.exports = router;
