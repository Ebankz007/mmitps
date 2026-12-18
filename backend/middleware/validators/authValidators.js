/**
 * Auth route validators — express-validator rules for the auth surface.
 * First real use of express-validator in the codebase (was installed but unused).
 *
 * NOTE: deliberately NO normalizeEmail() — AuthService does exact-match lookups,
 * so transforming the address would break logins for already-registered users.
 */
const { body, param, validationResult } = require('express-validator');
const ApiError = require('../../utils/ApiError');

// The PG migration stored ids as zero-padded ObjectIds (e.g.
// 00000000-69a0-d782-311b-7f935be10e2b): 36-char hex-dash shape, but the
// version nibble (d) and variant (3) are not RFC-4122 legal, so validator's
// isUUID() rejects them — which rejected EVERY registration (tierId is always
// sent by the register form). Shape check accepts these ids and real UUIDs.
const ID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const apiError = new ApiError(400, 'Validation failed');
    apiError.details = errors.array().map((e) => ({ field: e.path, message: e.msg }));
    return next(apiError);
  }
  next();
};

const registerRules = [
  body('email').isEmail().withMessage('A valid email is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  body('firstName').optional().isString().trim().isLength({ max: 100 }).withMessage('firstName must be a string (max 100)'),
  body('lastName').optional().isString().trim().isLength({ max: 100 }).withMessage('lastName must be a string (max 100)'),
  body('phone').optional().isString().trim().isLength({ max: 30 }).withMessage('phone must be a string (max 30)'),
  body('country').optional().isString().trim().isLength({ max: 100 }),
  body('sponsorId').optional().matches(ID_SHAPE).withMessage('sponsorId must be a valid ID'),
  body('tierId').optional().matches(ID_SHAPE).withMessage('tierId must be a valid ID'),
  handleValidation,
];

const loginRules = [
  body('email').isEmail().withMessage('A valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidation,
];

const emailRules = [
  body('email').isEmail().withMessage('A valid email is required'),
  handleValidation,
];

const resetPasswordRules = [
  param('token').notEmpty().withMessage('Token is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  handleValidation,
];

const magicLinkVerifyRules = [
  body('token').notEmpty().withMessage('Token is required'),
  handleValidation,
];

// Social sync now requires the provider's own access token so the backend can
// independently confirm the identity instead of trusting a caller-supplied email.
const socialSyncRules = [
  body('email').isEmail().withMessage('A valid email is required'),
  body('provider').isIn(['google', 'github']).withMessage('provider must be google or github'),
  body('accessToken').isString().notEmpty().withMessage('Provider access token is required'),
  body('providerId').optional().isString().trim(),
  handleValidation,
];

module.exports = {
  registerRules,
  loginRules,
  emailRules,
  resetPasswordRules,
  magicLinkVerifyRules,
  socialSyncRules,
};