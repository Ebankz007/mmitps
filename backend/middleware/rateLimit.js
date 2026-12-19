const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: process.env.RATE_LIMIT_MAX_REQUESTS || 50, // Limit per IP+account per windowMs
    standardHeaders: true,
    legacyHeaders: false,
    // Key by IP only: IP+email keys let an attacker evade the limit simply by
    // varying the submitted email during credential stuffing.
    keyGenerator: (req) => req.ip,
    message: {
        success: false,
        message: 'Too many login attempts, please try again after 15 minutes'
    },
    handler: (req, res, next, options) => {
        logger.warn(`Auth Rate limit exceeded for IP ${req.ip}`);
        res.status(options.statusCode).send(options.message);
    }
});

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    // Authenticated dashboard pages fan out to many read endpoints (menus,
    // wallet, genealogy, market widgets); 300/15min per IP trips during
    // normal navigation and behind shared NAT. Keep brute-force protection
    // on the auth limiter above and use a generous general ceiling here.
    max: parseInt(process.env.API_RATE_LIMIT_MAX, 10) || 1500,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many requests, please try again later'
    }
});

const webhookLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 60, // 1 request per second average
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.ip, // req.ip already resolves X-Forwarded-For because `trust proxy` is set
    message: {
        success: false,
        message: 'Too many webhook requests'
    }
});

const uploadLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10, // Limit file uploads to 10 per hour per IP
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Upload limit exceeded, please try again later'
    }
});

module.exports = {
    authLimiter,
    apiLimiter,
    webhookLimiter,
    uploadLimiter
};
