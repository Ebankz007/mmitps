/**
 * TokenPoolService — PostgreSQL edition.
 */
const TokenPoolRepository = require('../repositories/TokenPoolRepository');
const ApiError = require('../utils/ApiError');

class TokenPoolService {
  async createPool(data) {
    return TokenPoolRepository.create(data);
  }

  async getPool(id) {
    const pool = await TokenPoolRepository.findById(id);
    if (!pool) throw new ApiError(404, 'Token Pool not found');
    return pool;
  }

  async getActivePools() {
    return TokenPoolRepository.findActive();
  }

  async getPoolsByCategory(category) {
    return TokenPoolRepository.findByAssetType(category);
  }

  async updatePool(id, data) {
    await this.getPool(id);
    return TokenPoolRepository.update(id, data);
  }

  async deletePool(id) {
    const existing = await this.getPool(id);
    await TokenPoolRepository.delete(id);
    return existing;
  }
}

module.exports = new TokenPoolService();

