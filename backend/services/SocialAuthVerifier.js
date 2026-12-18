/**
 * SocialAuthVerifier — independently verifies a social-login identity.
 *
 * The old /auth/social-sync endpoint accepted a caller-supplied email and
 * minted a JWT for it. Anyone could POST any email and become that user.
 *
 * Fix: the NextAuth server passes the provider's short-lived access token.
 * We call the provider's own userinfo endpoint and only trust identity fields
 * that the provider confirms. `_fetch` is injectable so this is unit-testable
 * without network access.
 */
const ApiError = require('../utils/ApiError');

const PROVIDERS = {
  google: {
    url: 'https://openidconnect.googleapis.com/v1/userinfo',
    identify(profile) {
      return {
        providerId: String(profile.sub || ''),
        email: profile.email || '',
        emailVerified: profile.email_verified === true,
        firstName: profile.given_name || '',
        lastName: profile.family_name || '',
      };
    },
  },
  github: {
    url: 'https://api.github.com/user',
    headers: { 'User-Agent': 'MMITPS-Auth', Accept: 'application/vnd.github+json' },
    identify(profile) {
      return {
        providerId: String(profile.id || ''),
        email: profile.email || '',
        // GitHub only exposes a verified flag via /user/emails. If the primary
        // profile email is present GitHub treats it as verified for OAuth apps,
        // but we still confirm below when email is missing.
        emailVerified: Boolean(profile.email),
        firstName: '',
        lastName: '',
        login: profile.login || '',
      };
    },
  },
};

class SocialAuthVerifier {
  constructor() {
    this._fetch = (...args) => globalThis.fetch(...args);
    this.timeoutMs = 8000;
  }

  async _get(url, token, headers = {}) {
    let res;
    try {
      res = await this._fetch(url, {
        headers: { Authorization: `Bearer ${token}`, ...headers },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw ApiError.unauthorized('Could not verify social identity with provider');
    }
    if (!res || !res.ok) {
      throw ApiError.unauthorized('Could not verify social identity with provider');
    }
    return res.json();
  }

  /**
   * Verify and normalize a claimed social profile.
   * @returns {Promise<{email:string, provider:string, providerId:string, firstName:string, lastName:string}>}
   */
  async verify({ provider, accessToken, email, providerId, firstName, lastName }) {
    const cfg = PROVIDERS[provider];
    if (!cfg) throw ApiError.badRequest('Unsupported social provider');
    if (!accessToken || typeof accessToken !== 'string') {
      throw ApiError.unauthorized('Provider access token is required');
    }

    const profile = await this._get(cfg.url, accessToken, cfg.headers || {});
    const identity = cfg.identify(profile);

    // GitHub may omit the profile email; resolve the primary verified address.
    if (!identity.email && provider === 'github') {
      const emails = await this._get('https://api.github.com/user/emails', accessToken, cfg.headers || {});
      const primary = Array.isArray(emails)
        ? emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified)
        : null;
      if (primary) {
        identity.email = primary.email || '';
        identity.emailVerified = true;
      }
    }

    if (!identity.email || !identity.emailVerified) {
      throw ApiError.unauthorized('Provider email is not verified');
    }
    if (!identity.providerId) {
      throw ApiError.unauthorized('Provider identity could not be confirmed');
    }
    if (providerId && String(providerId) !== identity.providerId) {
      throw ApiError.unauthorized('Social identity does not match provider record');
    }
    if (email && String(email).toLowerCase() !== identity.email.toLowerCase()) {
      throw ApiError.unauthorized('Social identity email does not match provider record');
    }

    return {
      email: identity.email.toLowerCase(),
      provider,
      providerId: identity.providerId,
      firstName: firstName || identity.firstName || '',
      lastName: lastName || identity.lastName || '',
    };
  }
}

module.exports = new SocialAuthVerifier();
