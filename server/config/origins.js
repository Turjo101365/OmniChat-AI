/**
 * Which websites may call the API from a browser: the address the app itself is
 * served from, the ones in CLIENT_URL (comma-separated), and localhost outside
 * production. Requests without an Origin header (curl, health checks, other
 * servers) are not browser cross-site calls and pass.
 */
const config = require('./env');

const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function sameHost(origin, host) {
  try {
    return Boolean(host) && new URL(origin).host === String(host).toLowerCase();
  } catch (e) {
    return false; // "null" and anything else that is not an address
  }
}

function isAllowedOrigin(origin, host) {
  if (!origin) return true;
  if (sameHost(origin, host) || config.clientUrls.includes(origin)) return true;
  return config.env !== 'production' && LOCALHOST.test(origin);
}

/** Answers 403 to browsers on any other website, before the API does anything */
function refuseUnknownOrigins(req, res, next) {
  if (isAllowedOrigin(req.headers.origin, req.headers.host)) return next();
  return res.status(403).json({
    success: false,
    error: 'This website is not allowed to use the API. Add its address to CLIENT_URL on the server to allow it.',
  });
}

module.exports = { isAllowedOrigin, refuseUnknownOrigins };
