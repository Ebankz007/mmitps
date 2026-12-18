/**
 * TokenService — PostgreSQL edition.
 * Same interface as the Mongo version; uses user.id (UUID) instead of user._id
 * and reads session_duration_minutes from the system_configs table.
 */
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const SystemConfigRepository = require('../repositories/SystemConfigRepository');
const TokenRevocationService = require('./TokenRevocationService');

// Accept both the legacy numeric env names and the JWT-style names actually
// set in production (JWT_EXPIRES_IN=60m, JWT_REFRESH_EXPIRES_IN=30d).
function parseDurationToMinutes(value, unit = 'm') {
  if (value === undefined || value === null || value === '') return null;
  const match = String(value).trim().match(/^(\d+)\s*([smhd])?$/i);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  const suffix = (match[2] || unit).toLowerCase();
  if (suffix === 'd') return n * 1440;
  if (suffix === 'h') return n * 60;
  if (suffix === 's') return Math.ceil(n / 60);
  return n;
}

class TokenService {
  constructor() {
    // Fail closed in production: never sign tokens with a known fallback key.
    this.secret = process.env.JWT_SECRET;
    if (!this.secret && process.env.NODE_ENV === 'production') {
      throw new Error('FATAL: JWT_SECRET must be set in production');
    }
    if (!this.secret) {
      this.secret = 'your-super-secret-jwt-key-change-in-production';
      if (process.env.NODE_ENV !== 'test') {
        console.warn('[TokenService] JWT_SECRET not set — using DEVELOPMENT fallback. Do not deploy.');
      }
    }

    this.accessExpirationMinutes =
      parseDurationToMinutes(process.env.JWT_ACCESS_EXPIRATION_MINUTES, 'm') ??
      parseDurationToMinutes(process.env.JWT_EXPIRES_IN, 'm') ?? 60;

    this.refreshExpirationDays =
      parseDurationToMinutes(process.env.JWT_REFRESH_EXPIRATION_DAYS, 'd') !== null
        ? parseDurationToMinutes(process.env.JWT_REFRESH_EXPIRATION_DAYS, 'd') / 1440
        : (parseDurationToMinutes(process.env.JWT_REFRESH_EXPIRES_IN, 'd') ?? 43200) / 1440;

    // A user-controlled sessionDuration must never be able to mint a token that
    // outlives the platform's own refresh window. Cap it at 24h by default.
    this.maxSessionMinutes =
      parseDurationToMinutes(process.env.JWT_MAX_SESSION_MINUTES, 'm') ?? 1440;
  }

  generateToken(userId, expires, type, secret = this.secret) {
    const payload = {
      sub: userId,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(expires.getTime() / 1000),
      type,
      jti: crypto.randomUUID(),
    };
    return jwt.sign(payload, secret);
  }

  async generateAuthTokens(user) {
    // Fetch global timeout override from PG (non-fatal on failure)
    let globalDuration = this.accessExpirationMinutes;
    try {
      const dbConfig = await SystemConfigRepository.findByKey('session_duration_minutes');
      const raw = dbConfig?.value;
      const num = typeof raw === 'number' ? raw : parseInt(raw, 10);
      if (!isNaN(num)) globalDuration = num;
    } catch (e) {
      // config lookup failure is non-fatal — fall back to env default
    }

    // Bound both the DB override and the per-user preference to sane limits.
    globalDuration = Math.min(Math.max(Number(globalDuration) || this.accessExpirationMinutes, 1), this.maxSessionMinutes);
    let duration = user.preferences?.sessionDuration;
    duration = duration === undefined || duration === null
      ? globalDuration
      : Math.min(Math.max(Number(duration) || globalDuration, 1), this.maxSessionMinutes);
    const accessTokenExpires = new Date();
    accessTokenExpires.setMinutes(accessTokenExpires.getMinutes() + duration);

    const accessToken = this.generateToken(user.id, accessTokenExpires, 'access');

    const refreshTokenExpires = new Date();
    refreshTokenExpires.setDate(refreshTokenExpires.getDate() + this.refreshExpirationDays);

    const refreshToken = this.generateToken(user.id, refreshTokenExpires, 'refresh');

    return {
      access: { token: accessToken, expires: accessTokenExpires },
      refresh: { token: refreshToken, expires: refreshTokenExpires },
    };
  }

  async verifyToken(token, type) {
    let payload;
    try {
      payload = jwt.verify(token, this.secret);
    } catch (error) {
      throw ApiError.unauthorized('Invalid or expired token');
    }
    if (payload.type !== type) {
      throw ApiError.unauthorized('Invalid or expired token');
    }
    if (payload.jti && (await TokenRevocationService.isRevoked(payload.jti))) {
      throw ApiError.unauthorized('Token has been revoked');
    }
    return payload;
  }

  /** Revoke a token (logout / password reset). Safe to call repeatedly. */
  async revokeToken(token) {
    try {
      const payload = jwt.decode(token);
      if (payload?.jti) {
        await TokenRevocationService.revoke(payload.jti, (payload.exp || 0) * 1000);
      }
    } catch (_) {
      // A malformed token is already unusable; nothing to revoke.
    }
  }

  generateMagicLinkToken(email) {
    const expires = new Date();
    expires.setMinutes(expires.getMinutes() + 15);

    const payload = {
      email,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(expires.getTime() / 1000),
      type: 'magic_link',
    };
    return jwt.sign(payload, this.secret);
  }

  verifyMagicLinkToken(token) {
    try {
      const payload = jwt.verify(token, this.secret);
      if (payload.type !== 'magic_link') {
        throw new Error('Invalid token type');
      }
      return payload.email;
    } catch (error) {
      throw ApiError.unauthorized('Invalid or expired magic link');
    }
  }
}

module.exports = new TokenService();

