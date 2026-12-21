const authService = require('../services/authService');

/**
 * Reads the Bearer token and sets req.user.
 *
 * Every visitor has an account (the app starts a guest one on first visit), so
 * a request without a valid token is refused. AUTH_REQUIRED=false restores the
 * old single-user mode, where requests without a token act as the demo user.
 */
function authRequired() {
  return String(process.env.AUTH_REQUIRED || 'true').toLowerCase() !== 'false';
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = authService.verifyToken(authHeader.slice(7));
      req.user = { id: decoded.id, name: decoded.name, guest: Boolean(decoded.guest) };
      return next();
    } catch (err) {
      return res.status(401).json({
        success: false,
        error: 'Your session has expired. Reload the page to start a new one.',
      });
    }
  }

  if (!authRequired()) {
    req.user = { id: 1, name: 'Demo User', guest: false };
    return next();
  }

  return res.status(401).json({
    success: false,
    error: 'Sign in, or open the app to start a guest session.',
  });
}

authMiddleware.authRequired = authRequired;

module.exports = authMiddleware;
