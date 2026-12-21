'use strict';

const BaseManager = require('./BaseManager');

const idOf = entity => (typeof entity === 'object' && entity !== null ? (entity.id ?? entity.sku_id) : entity);

/**
 * Manages API methods for collectibles and the collectibles shop.
 * @extends {BaseManager}
 */
class CollectiblesManager extends BaseManager {
  /**
   * Lists collectible categories.
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  fetchCategories(options = {}) {
    return this.client.api['collectibles-categories'].get({ query: options });
  }

  /**
   * Lists collectible categories (v2).
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  fetchCategoriesV2(options = {}) {
    return this.client.api['collectibles-categories'].v2.get({ query: options });
  }

  /**
   * Fetches the collectibles shop.
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  fetchShop(options = {}) {
    return this.client.api['collectibles-shop'].get({ query: options });
  }

  /**
   * Searches collectibles.
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  search(options = {}) {
    return this.client.api.shop.search.get({ query: options });
  }

  /**
   * Fetches a collectible product.
   * @param {Snowflake|Object} sku The SKU
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  fetchProduct(sku, options = {}) {
    return this.client.api['collectibles-products'][idOf(sku)].get({ query: options });
  }

  /**
   * Fetches the current user's purchased collectibles.
   * @param {Object} [options={}] Query string parameters
   * @returns {Promise<Object>}
   */
  fetchPurchases(options = {}) {
    return this.client.api.users['@me']['collectibles-purchases'].get({ query: options });
  }

  /**
   * Checks whether a user can receive a collectible gift.
   * @param {Snowflake|Object} recipient The recipient user
   * @param {Snowflake|Object} sku The SKU
   * @returns {Promise<{valid: boolean}>}
   */
  fetchValidGiftRecipient(recipient, sku) {
    return this.client.api.users['@me']['valid-collectibles-gift-recipient'].get({
      query: { recipient_id: idOf(recipient), sku_id: idOf(sku) },
    });
  }

  /**
   * Checks gift eligibility for multiple SKUs.
   * @param {Snowflake|Object} recipient The recipient user
   * @param {Array<Snowflake|Object>} skus The SKUs
   * @returns {Promise<Object>}
   */
  fetchValidGiftRecipientsBatch(recipient, skus) {
    return this.client.api.users['@me']['valid-collectibles-gift-recipients-batch'].get({
      query: { recipient_id: idOf(recipient), sku_ids: skus.map(idOf) },
    });
  }

  /**
   * Fetches collectibles marketing info.
   * @param {Object} [options={}] Query string parameters (`platform`, `release`)
   * @returns {Promise<Object>}
   */
  fetchMarketing(options = {}) {
    return this.client.api.users['@me']['collectibles-marketing'].get({ query: options });
  }

  /**
   * Fetches a collectibles shop tab layout.
   * @param {string} tab The tab name
   * @returns {Promise<{layout_id: string}>}
   */
  fetchTabLayout(tab) {
    return this.client.api['collectibles-shop-tab-layouts'][tab].get();
  }
}

module.exports = CollectiblesManager;
