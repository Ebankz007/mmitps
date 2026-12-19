/**
 * NotificationController — PostgreSQL edition.
 * User-scoped in-app notifications backed by NotificationRepository.
 */
const NotificationRepository = require('../repositories/NotificationRepository');
const catchAsync = require('../utils/catchAsync');
const ApiResponse = require('../utils/ApiResponse');
const ApiError = require('../utils/ApiError');

/** GET /api/v1/notifications — current user's notifications, newest first */
exports.getMyNotifications = catchAsync(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const notifications = await NotificationRepository.findByUser(req.user.id, { limit });
  res.status(200).json(new ApiResponse(true, notifications, 'Notifications retrieved'));
});

/** PATCH /api/v1/notifications/:id/read — mark one notification read */
exports.markRead = catchAsync(async (req, res) => {
  const existing = await NotificationRepository.findById(req.params.id);
  if (!existing || existing.userId !== req.user.id) {
    throw ApiError.notFound('Notification not found');
  }
  const updated = await NotificationRepository.markRead(existing.id);
  res.status(200).json(new ApiResponse(true, updated, 'Notification marked as read'));
});

/** PATCH /api/v1/notifications/read-all — mark all of the user's notifications read */
exports.markAllRead = catchAsync(async (req, res) => {
  const count = await NotificationRepository.markAllRead(req.user.id);
  res.status(200).json(new ApiResponse(true, { updated: count }, 'All notifications marked as read'));
});
