/**
 * Single source of truth for browser origins allowed to call the API.
 *
 * Consumed by BOTH the Express CORS middleware (server.js) and the socket.io
 * handshake gate (websocket.js) — the two used to hold separate hardcoded
 * lists, and websocket.js silently defaulted to http://localhost:3000, which
 * would have rejected every real site's realtime connections in production.
 *
 * Override with CORS_ORIGIN (comma-separated) in the environment.
 * dotenv has already run by the time either consumer requires this module.
 */
const FALLBACK_ORIGINS = [
    // canonical production domain (decided 2026-12-16)
    'https://mmitps.com',
    'https://www.mmitps.com',
    'https://app.mmitps.com',
    // local development (Next dev server, backend itself)
    'http://localhost:3000',
    'http://localhost:3005',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:3005',
    'http://localhost:5066'
];

const raw = process.env.CORS_ORIGIN;
const allowedOrigins = (raw && raw.trim() ? raw.split(',') : FALLBACK_ORIGINS)
    .map((s) => s.trim())
    .filter(Boolean);

module.exports = { allowedOrigins, FALLBACK_ORIGINS };
