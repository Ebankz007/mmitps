/**
 * authController — PostgreSQL edition.
 * Same response shapes as the Mongo controller. Login enrichment uses the pg
 * SubscriptionRepository; membershipTier/activeServices are top-level columns
 * in PG (extracted from preferences during the port), with preference fallback.
 */
const AuthService = require('../services/AuthService');
const TokenService = require('../services/TokenService');
const UserService = require('../services/UserService');
const SubscriptionRepository = require('../repositories/SubscriptionRepository');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const ApiResponse = require('../utils/ApiResponse');

exports.register = catchAsync(async (req, res) => {
  const { user, tokens } = await AuthService.register(req.body);
  const result = { user, token: tokens.access.token, refreshToken: tokens.refresh.token, tokens };
  const response = new ApiResponse(true, result, 'Registration successful');
  response.token = tokens.access.token;
  response.user = user;
  res.status(201).json(response);
});

exports.login = catchAsync(async (req, res) => {
  const { email, password } = req.body;
  const { user, tokens } = await AuthService.login(email, password);

  // Fetch active subscriptions (pg)
  const activeSubs = await SubscriptionRepository.findActiveByUser(user.id);

  // Enrich user response — membershipTier/activeServices are top-level in PG
  const userResponse = {
    ...user,
    membershipTier: user.membershipTier || user.preferences?.membershipTier || 'Basic',
    activeServices: user.activeServices || user.preferences?.activeServices || [],
    subscriptions: activeSubs.map((s) => ({
      id: s.id,
      type: s.type,
      serviceKey: s.serviceKey,
      status: s.status,
      plan: s.plan ? {
        name: s.plan.name,
        code: s.plan.code,
        type: s.plan.type,
        interval: s.plan.interval,
      } : null,
      currentPeriodEnd: s.currentPeriodEnd,
    })),
  };

  const result = { user: userResponse, token: tokens.access.token, refreshToken: tokens.refresh.token, tokens };
  const response = new ApiResponse(true, result, 'Login successful');
  response.token = tokens.access.token;
  response.user = userResponse;

  res.status(200).json(response);
});

exports.logout = catchAsync(async (req, res) => {
  // Accept the refresh token from the body and/or the access token from the
  // Authorization header, and revoke both so logout is real, not cosmetic.
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const tokens = [req.body?.refreshToken, req.body?.token, bearer].filter(Boolean);
  await Promise.all(tokens.map((t) => AuthService.logout(t)));
  res.status(200).json(new ApiResponse(true, null, 'Logged out successfully'));
});

exports.getMe = catchAsync(async (req, res) => {
  const user = await UserService.findById(req.user.id);
  res.status(200).json(new ApiResponse(true, user, 'User profile retrieved'));
});

exports.forgotPassword = catchAsync(async (req, res) => {
  await AuthService.forgotPassword(req.body.email);
  res.status(200).json(new ApiResponse(true, null, 'If the account exists, a reset link has been sent'));
});

exports.resetPassword = catchAsync(async (req, res) => {
  await AuthService.resetPassword(req.params.token, req.body.password);
  res.status(200).json(new ApiResponse(true, null, 'Password reset successful'));
});

exports.sendMagicLink = catchAsync(async (req, res) => {
  await AuthService.sendMagicLink(req.body.email);
  res.status(200).json(new ApiResponse(true, null, 'Magic link sent to your email'));
});

exports.verifyMagicLink = catchAsync(async (req, res) => {
  const { user, tokens } = await AuthService.verifyMagicLink(req.body.token);
  res.status(200).json(new ApiResponse(true, { user, token: tokens.access.token, tokens }, 'Magic link verified'));
});

exports.syncSocialUser = catchAsync(async (req, res) => {
  const { user, tokens } = await AuthService.syncSocialUser(req.body);
  res.status(200).json(new ApiResponse(true, { user, token: tokens.access.token, tokens }, 'Social user synced'));
});

exports.refreshSession = catchAsync(async (req, res) => {
  const tokens = await TokenService.generateAuthTokens(req.user);
  res.status(200).json(new ApiResponse(true, { tokens, token: tokens.access.token }, 'Session extended successfully'));
});

