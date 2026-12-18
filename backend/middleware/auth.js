/**
 * Auth Middleware — PostgreSQL edition.
 * Verifies JWT via pg TokenService, loads user via pg UserService.
 */
const ApiError = require('../utils/ApiError');
const TokenService = require('../services/TokenService');
const UserService = require('../services/UserService');
const catchAsync = require('../utils/catchAsync');
const logger = require('../utils/logger');

const protect = catchAsync(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    logger.warn(`[AUTH-PG] No token provided for ${req.originalUrl}`);
    throw ApiError.unauthorized('Please authenticate');
  }

  try {
    const payload = await TokenService.verifyToken(token, 'access');

    const user = await UserService.findById(payload.sub);
    if (!user) {
      logger.warn(`[AUTH-PG] User not found for ID: ${payload.sub}`);
      throw ApiError.unauthorized('User belonging to this token no longer exists');
    }

    // A deactivated account must not be able to use an already-issued token.
    if (user.isActive === false) {
      logger.warn(`[AUTH-PG] Blocked deactivated user ${payload.sub} on ${req.originalUrl}`);
      throw ApiError.forbidden('Account is deactivated');
    }

    req.user = user;
    next();
  } catch (error) {
    logger.error(`[AUTH-PG ERROR] ${error.message} for ${req.originalUrl}`);
    throw error;
  }
});

// Role hierarchy: a higher role implicitly satisfies every lower role.
// The old exact-equality check made `super_admin` get 403 on every route that
// required `admin` — the exact opposite of what a hierarchy means.
const ROLE_RANK = {
  user: 1,
  support_agent: 2,
  support: 2,
  moderator: 3,
  admin: 4,
  super_admin: 5,
};

// Aliases so legacy `support` and current `support_agent` are interchangeable.
const ROLE_ALIASES = { support: 'support_agent' };

const normalizeRole = (role) => ROLE_ALIASES[role] || role;

/** Does `userRole` satisfy any of the required `roles`? */
const roleSatisfies = (userRole, roles) => {
  const actual = normalizeRole(userRole);
  const actualRank = ROLE_RANK[actual];
  return roles.some((required) => {
    const wanted = normalizeRole(required);
    if (actual === wanted) return true;
    const wantedRank = ROLE_RANK[wanted];
    return actualRank !== undefined && wantedRank !== undefined && actualRank > wantedRank;
  });
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roleSatisfies(req.user.role, roles)) {
      throw ApiError.forbidden('Not authorized to access this route');
    }
    next();
  };
};

module.exports = { protect, authorize, restrictTo: authorize, roleSatisfies };

