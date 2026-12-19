// backend/services/pg/NewsService.js — news articles on the PG stack
const NewsRepository = require('../repositories/NewsRepository');
const ApiError = require('../utils/ApiError');
const sanitizeHtmlContent = require('../utils/sanitizeHtml');

class NewsService {
  _slugify(title) {
    return String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
  }

  async createArticle(data, authorId) {
    const slug = this._slugify(data.title);
    const existing = await NewsRepository.findOne({ slug });
    // Sanitize HTML on write — article content renders via dangerouslySetInnerHTML
    if (data.content) data.content = sanitizeHtmlContent(data.content);
    return NewsRepository.create({
      ...data,
      slug: existing ? `${slug}-${Date.now()}` : slug,
      authorId,
      isPublished: false,
    });
  }

  async updateArticle(id, data) {
    const existing = await NewsRepository.findById(id);
    if (!existing) throw new ApiError(404, 'Article not found');
    const allowed = {};
    for (const key of ['title', 'content', 'summary', 'thumbnail', 'category', 'tags', 'isPublished']) {
      if (data[key] !== undefined) allowed[key] = data[key];
    }
    if (allowed.content) allowed.content = sanitizeHtmlContent(allowed.content);
    if (allowed.isPublished && !existing.publishedAt) allowed.publishedAt = new Date();
    const updated = await NewsRepository.update(id, allowed);
    if (!updated) throw new ApiError(404, 'Article not found');
    return updated;
  }

  async publishArticle(id) {
    const article = await NewsRepository.update(id, {
      isPublished: true,
      publishedAt: new Date(),
    });
    if (!article) throw new ApiError(404, 'Article not found');
    return article;
  }

  async getLatest(limit = 10) {
    return NewsRepository.findPublished({}, { limit, sort: '-publishedAt' });
  }

  async getBySlug(slug) {
    let article = await NewsRepository.findBySlug(slug);
    // Legacy/seeded articles may have a null slug; the frontend now links by
    // id in that case, so resolve UUID-shaped params by primary key too.
    if (!article && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(slug))) {
      article = await NewsRepository.findById(slug, { populate: 'author' });
    }
    if (!article || !article.isPublished) throw new ApiError(404, 'Article not found');
    return article;
  }
}

module.exports = new NewsService();

