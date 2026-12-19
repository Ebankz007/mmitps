const express = require('express');
const router = express.Router();
const newsController = require('../controllers/newsController');
const { protect, authorize } = require('../middleware/auth');

// Public routes
router.get('/', newsController.getLatestNews);
router.get('/:slug', newsController.getArticle);

// Protected routes
router.use(protect);
router.post('/', authorize('admin', 'instructor'), newsController.createArticle);
router.put('/:id', authorize('admin', 'instructor'), newsController.updateArticle);
router.patch('/:id/publish', authorize('admin', 'instructor'), newsController.publishArticle);

module.exports = router;


