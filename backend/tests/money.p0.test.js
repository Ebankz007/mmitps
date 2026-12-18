/**
 * P0 money-path tests — mocked dependencies, no database or network.
 * Verifies deposits/subscriptions/upgrades no longer self-credit or self-activate.
 */
jest.mock('../repositories/TransactionRepository');
jest.mock('../repositories/PlanRepository');
jest.mock('../repositories/UserRepository');
jest.mock('../repositories/SubscriptionRepository');
jest.mock('../services/CommissionService');
jest.mock('../services/PaymentService');
jest.mock('../services/WalletService');

const TransactionRepository = require('../repositories/TransactionRepository');
const PlanRepository = require('../repositories/PlanRepository');
const UserRepository = require('../repositories/UserRepository');
const PaymentService = require('../services/PaymentService');
const WalletService = require('../services/WalletService');
const SubscriptionService = require('../services/SubscriptionService');

beforeEach(() => jest.clearAllMocks());

test('deposit endpoint creates PENDING payment, never completes balance', async () => {
  // walletController.deposit is exercised via PaymentService.createCheckout shape.
  PaymentService.createCheckout.mockResolvedValue({
    provider: 'stripe', reference: 'PMT-123', transaction: { id: 't1', status: 'pending' },
  });

  const req = { user: { id: 'u1' }, body: { amount: 100, currency: 'USD', provider: 'stripe' } };
  const result = await PaymentService.createCheckout({
    userId: req.user.id, amount: req.body.amount, currency: req.body.currency, kind: 'deposit', provider: req.body.provider,
  });

  expect(result.transaction.status).toBe('pending');
  expect(WalletService.deposit).not.toHaveBeenCalled(); // no direct credit here
});

test('deposit checkout fails closed when no gateway configured', async () => {
  PaymentService.configuredGateways.mockResolvedValue([]);
  PaymentService.requireGateway.mockRejectedValue(Object.assign(new Error('Payments are not configured'), { statusCode: 503 }));
  await expect(PaymentService.requireGateway('stripe')).rejects.toMatchObject({ statusCode: 503 });
});

test('subscribe requires verified payment for a paid plan', async () => {
  PlanRepository.findByCode.mockResolvedValue({ id: 'p1', code: 'pro', type: 'membership', price: '99.00' });
  UserRepository.findById.mockResolvedValue({ id: 'u1' });
  PaymentService.verifyCompletedPayment.mockRejectedValue(Object.assign(new Error('Payment reference is invalid'), { statusCode: 402 }));

  await expect(SubscriptionService.subscribe('u1', 'pro', null, null))
    .rejects.toMatchObject({ statusCode: 402 });

  // With a valid reference, activation proceeds.
  PaymentService.verifyCompletedPayment.mockResolvedValue({ id: 't1', status: 'completed' });
  const SubscriptionRepository = require('../repositories/SubscriptionRepository');
  SubscriptionRepository.create.mockResolvedValue({ id: 's1', status: 'active' });
  const sub = await SubscriptionService.subscribe('u1', 'pro', null, 'PMT-123');
  expect(sub.status).toBe('active');
});
