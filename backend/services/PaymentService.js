/**
 * PaymentService — the single gateway boundary for paid actions.
 *
 * Root cause fixed here: the old endpoints created *completed*, balance-
 * changing transactions and activated entitlements from user-supplied input,
 * with no payment ever occurring. Now:
 *   1. Checkout requires a gateway that is actually configured (non-empty keys).
 *   2. Checkout creates a PENDING transaction carrying a reference; only the
 *      signature-verified webhook can mark it completed (see webhookController).
 *   3. Activation/credit requires a completed transaction verified here.
 * If no gateway is configured the service fails closed with HTTP 503 — it never
 * silently simulates success.
 */
const ApiServiceManager = require('./ApiServiceManager');
const TransactionRepository = require('../repositories/TransactionRepository');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

const REQUIRED_KEYS = {
  stripe: ['secretKey', 'webhookSecret'],
  cellulant: ['clientId', 'clientSecret', 'serviceCode', 'accessKey'],
  coinpayments: ['merchantId', 'ipnSecret'],
  korapay: ['secretKey', 'publicKey', 'encryptionKey'],
};

// Config produced by older admin builds used "KoraPay" with a capital P while
// the code reads "korapay". Normalize keys so the same gateway is recognised.
function normalizeGateways(payments = {}) {
  const out = {};
  for (const [name, cfg] of Object.entries(payments)) {
    if (!cfg || typeof cfg !== 'object') continue;
    out[name.toLowerCase()] = { name: name.toLowerCase(), config: cfg };
  }
  return out;
}

class PaymentService {
  _hasKeys(name, cfg) {
    const required = REQUIRED_KEYS[name];
    if (!required) return false;
    return required.every((k) => {
      const v = cfg[k];
      return typeof v === 'string' && v.trim() !== '' && !/^x{2,}/i.test(v) && !/^\*{2,}/.test(v);
    });
  }

  /** List gateways that are both enabled and fully keyed. */
  async configuredGateways() {
    const config = await ApiServiceManager.getConfig();
    const gateways = normalizeGateways(config.payments || {});
    return Object.values(gateways).filter(
      (g) => g.config.status !== 'inactive' && this._hasKeys(g.name, g.config)
    );
  }

  async requireGateway(preferred) {
    const available = await this.configuredGateways();
    if (available.length === 0) {
      throw new ApiError(
        503,
        'Payments are not configured. An administrator must add valid gateway credentials before paid actions are available.'
      );
    }
    if (preferred) {
      const match = available.find((g) => g.name === String(preferred).toLowerCase());
      if (match) return match;
      throw new ApiError(400, `Payment provider '${preferred}' is not configured`);
    }
    return available[0];
  }

  /**
   * Create a pending payment + provider checkout session.
   * @returns {{provider, reference, amount, currency, clientSecret?, checkoutUrl?}}
   */
  async createCheckout({ userId, amount, currency, kind, provider, metadata = {} }) {
    const amountNum = Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      throw new ApiError(400, 'A positive amount is required');
    }
    const gateway = await this.requireGateway(provider);
    const reference = `PMT-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const transaction = await TransactionRepository.create({
      userId,
      type: kind, // deposit | subscription | tier_upgrade
      category: kind === 'deposit' ? 'wallet' : 'purchase',
      amount: amountNum,
      currency: String(currency || 'USD').toUpperCase(),
      status: 'pending',
      paymentProvider: gateway.name,
      reference,
      description: `${kind} via ${gateway.name}`,
      metadata: { ...metadata, gateway: gateway.name },
    });

    try {
      const session = await this._providerCheckout(gateway, {
        amount: amountNum,
        currency: String(currency || 'USD').toUpperCase(),
        reference,
        userId,
        metadata,
      });
      return { provider: gateway.name, reference, transaction, ...session };
    } catch (err) {
      await TransactionRepository.update(transaction.id, { status: 'failed', failedAt: new Date() });
      logger.error(`[Payment] Checkout failed for ${reference}: ${err.message}`);
      if (err instanceof ApiError) throw err;
      throw new ApiError(502, 'Payment provider could not create a checkout session');
    }
  }

  async _providerCheckout(gateway, { amount, currency, reference, userId, metadata }) {
    if (gateway.name === 'stripe') {
      const body = new URLSearchParams({
        amount: String(Math.round(amount * 100)),
        currency: currency.toLowerCase(),
        'metadata[reference]': reference,
        'metadata[userId]': String(userId),
        ...Object.fromEntries(
          Object.entries(metadata || {}).map(([k, v]) => [`metadata[${k}]`, String(v)])
        ),
        'automatic_payment_methods[enabled]': 'true',
      });
      const res = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gateway.config.secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new ApiError(502, 'Payment provider rejected the checkout request');
      const json = await res.json();
      return { providerReference: json.id, clientSecret: json.client_secret, status: json.status };
    }

    // Other providers need their SDK/IPN integration. Fail closed and loud
    // rather than pretending a payment succeeded.
    throw new ApiError(501, `Checkout integration for '${gateway.name}' is not implemented yet`);
  }

  /**
   * Verify a completed payment before granting anything of value.
   * Only a signature-verified webhook can have set status=completed.
   */
  async verifyCompletedPayment({ userId, reference, expectedAmount, type }) {
    if (!reference) {
      throw new ApiError(402, 'A verified payment reference is required');
    }
    const tx = await TransactionRepository.findByReference(String(reference));
    if (!tx || tx.userId !== userId) {
      throw new ApiError(402, 'Payment reference is invalid for this account');
    }
    if (tx.status !== 'completed') {
      throw new ApiError(402, 'Payment has not been confirmed');
    }
    if (type && tx.type !== type) {
      throw new ApiError(402, 'Payment reference is for a different purchase type');
    }
    if (expectedAmount !== undefined && Number(tx.amount) + 0.00001 < Number(expectedAmount)) {
      throw new ApiError(402, 'Payment amount is insufficient');
    }
    return tx;
  }
}

module.exports = new PaymentService();
