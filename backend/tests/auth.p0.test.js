/**
 * P0 auth/security tests — mocked dependencies, no database or network.
 * These run offline and verify the root-cause fixes land at the boundary.
 */
jest.mock('bcryptjs', () => ({
  hash: (p) => Promise.resolve('mocked-hash:' + p),
  compare: (p, h) => Promise.resolve(h === 'mocked-hash:' + p || h === '$2a$10$hash'),
}));
jest.mock('../repositories/UserRepository');
jest.mock('../services/TokenService');
jest.mock('../services/emailService');
jest.mock('../services/SocialAuthVerifier');
jest.mock('../services/PaymentService');

const UserRepository = require('../repositories/UserRepository');
const TokenService = require('../services/TokenService');
const EmailService = require('../services/emailService');
const SocialAuthVerifier = require('../services/SocialAuthVerifier');
const PaymentService = require('../services/PaymentService');
const AuthService = require('../services/AuthService');

beforeEach(() => jest.clearAllMocks());

const baseBody = {
  email: 'alice@example.com',
  password: 'Str0ngPass!',
  firstName: 'Alice',
  lastName: 'Engineer',
  tierId: '00000000-69a0-d782-311b-7f935be10e2b',
};

test('register rejects privilege escalation: role/isActive/emailVerified forced server-side', async () => {
  UserRepository.emailExists.mockResolvedValue(false);
  UserRepository.create.mockImplementation((payload) => Promise.resolve({ id: 'u1', ...payload, password: '<hashed>' }));
  TokenService.generateAuthTokens.mockResolvedValue({ access: { token: 'at' }, refresh: { token: 'rt' } });
  EmailService.sendWelcomeEmail.mockResolvedValue({});

  const captured = {};
  UserRepository.create.mockImplementation((p) => { captured.payload = p; return Promise.resolve({ id: 'u1', ...p, password: '<hashed>' }); });

  await AuthService.register({ ...baseBody, role: 'super_admin', isActive: false, emailVerified: true });

  expect(captured.payload.role).toBe('user');
  expect(captured.payload.isActive).toBe(true);
  expect(captured.payload.emailVerified).toBe(false);
  expect(captured.payload.preferences.tier).toBe(baseBody.tierId);
});

test('register only allows whitelisted fields', async () => {
  UserRepository.emailExists.mockResolvedValue(false);
  const captured = {};
  UserRepository.create.mockImplementation((p) => { captured.payload = p; return Promise.resolve({ id: 'u1', ...p }); });
  TokenService.generateAuthTokens.mockResolvedValue({ access: { token: 'at' }, refresh: { token: 'rt' } });
  EmailService.sendWelcomeEmail.mockResolvedValue({});

  await AuthService.register({ ...baseBody, sponsorId: 'sponsor', role: 'admin', foo: 'bar', password: 'Str0ngPass!' });

  expect(captured.payload.sponsorId).toBeUndefined(); // sponsorId handled separately, not in payload
  expect(captured.payload.foo).toBeUndefined();
  expect(captured.payload.role).toBe('user');
});

test('login rejects deactivated accounts', async () => {
  UserRepository.findByEmailWithPassword.mockResolvedValue({ id: 'u1', password: '$2a$10$hash', isActive: false });
  await expect(AuthService.login('alice@example.com', 'Str0ngPass!')).rejects.toMatchObject({ statusCode: 403 });
});

test('syncSocialUser rejects unauthenticated caller identity', async () => {
  SocialAuthVerifier.verify.mockRejectedValue(Object.assign(new Error('Provider email is not verified'), { statusCode: 401 }));
  await expect(AuthService.syncSocialUser({ email: 'victim@example.com', provider: 'google', accessToken: '' }))
    .rejects.toMatchObject({ statusCode: 401 });
});
