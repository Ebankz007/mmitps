/**
 * TokenRevocationService — bearer-token revocation for stateless JWTs.
 *
 * Every issued access/refresh token carries a `jti`. Logging out records that
 * jti here so `TokenService.verifyToken` can reject it before it expires.
 *
 * Persistence strategy (best-effort, in priority order):
 *   1. `token_blacklist` table if it exists (durable across restarts / workers)
 *      — see db/migrations/0001_token_blacklist.sql.
 *   2. In-memory Map fallback (single-process only) if the table is absent.
 *
 * The DB path is deliberately best-effort: a missing table or a DB outage must
 * not take authentication down. When the table is unavailable we degrade to
 * in-memory revocation and log once.
 */
const logger = require('../utils/logger');

class TokenRevocationService {
  constructor() {
    this.memory = new Map(); // jti -> expiresAt (epoch ms)
    this._dbUnavailable = false;
    this._warned = false;
  }

  async _pool() {
    if (this._dbUnavailable) return null;
    try {
      const { pool } = require('../../db');
      return pool;
    } catch (_) {
      this._dbUnavailable = true;
      return null;
    }
  }

  _warnOnce() {
    if (this._warned) return;
    this._warned = true;
    logger.warn('[REVOCATION] token_blacklist unavailable — using in-memory revocation (single process only)');
  }

  /** Record a jti as revoked until expiresAt. */
  async revoke(jti, expiresAtMs) {
    if (!jti) return false;
    this.memory.set(jti, expiresAtMs);
    this._sweep();

    const pool = await this._pool();
    if (!pool) {
      this._warnOnce();
      return true;
    }
    try {
      await pool.query(
        `INSERT INTO token_blacklist (jti, expires_at)
         VALUES ($1, to_timestamp($2 / 1000.0))
         ON CONFLICT (jti) DO NOTHING`,
        [jti, expiresAtMs]
      );
      return true;
    } catch (err) {
      this._dbUnavailable = true;
      this._warnOnce();
      return true; // in-memory still effective for this process
    }
  }

  /** Is this jti revoked? */
  async isRevoked(jti) {
    if (!jti) return false;
    const memExpiry = this.memory.get(jti);
    if (memExpiry !== undefined && memExpiry > Date.now()) return true;
    if (memExpiry !== undefined) this.memory.delete(jti);

    const pool = await this._pool();
    if (!pool) return false;
    try {
      const { rows } = await pool.query(
        'SELECT 1 FROM token_blacklist WHERE jti = $1 AND expires_at > NOW() LIMIT 1',
        [jti]
      );
      return rows.length > 0;
    } catch (err) {
      this._dbUnavailable = true;
      this._warnOnce();
      return false;
    }
  }

  _sweep() {
    const now = Date.now();
    for (const [jti, exp] of this.memory) {
      if (exp <= now) this.memory.delete(jti);
    }
  }
}

module.exports = new TokenRevocationService();
